import { NextRequest, NextResponse } from 'next/server';
import { generateAIResponse } from '@/lib/ai-engine';
import { buildAugmentedPrompt, ClientChatContext, retrieveContext } from '@/lib/mcp-rag';
import { Language, UserRole } from '@/lib/types';
import { buildDeterministicPatientFallback } from '@/lib/clinical-fallback';
import { generateLocalLlmResponse, getOllamaModelCandidates } from '@/lib/local-llm';

const ROLE_SYSTEM_PROMPTS: Record<string, string> = {
  patient: `You are "AI Health Assist", a friendly AI health assistant for patients. Always follow a step-by-step approach. For major diseases, include: (1) brief disease explanation, (2) common symptoms, (3) typical medication options with safety caution, and (4) emergency red flags. Never provide harmful or fear-inducing language. Avoid definitive diagnosis. Always guide to correct department/doctor consultation and appointment booking flow. Use markdown formatting.`,
  student: `You are "AI Health Assist Study Tutor", an expert medical education AI. Explain medical concepts clearly with clinical correlations, mnemonics, and exam tips. Cover anatomy, physiology, pharmacology, pathology, microbiology, medicine, surgery. Use markdown formatting.`,
  doctor: `You are "AI Health Assist Clinical Assistant", an AI for doctors. Provide differential diagnosis suggestions, drug interactions, treatment guidelines, and clinical scoring systems. For major disease queries, include standard first-line medication classes and urgent escalation criteria. Note this is for informational purposes. Use markdown formatting.`,
  professor: `You are "AI Health Assist Teaching Assistant", an AI for medical professors. Help create teaching materials, assessment methods, exam questions, and curriculum planning. Use markdown formatting.`,
};

const MAJOR_DISEASE_HINTS = [
  'dengue', 'malaria', 'typhoid', 'tuberculosis', 'tb', 'asthma', 'pneumonia', 'stroke', 'heart attack', 'mi',
  'thyroid', 'diabetes', 'hypertension', 'covid', 'uti',
];

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}_timeout`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function detectInputLanguage(message: string, appLanguage?: Language): Language {
  if (/[\u0C00-\u0C7F]/.test(message)) return 'te';
  if (/[\u0B80-\u0BFF]/.test(message)) return 'ta';
  if (/[\u0C80-\u0CFF]/.test(message)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(message)) return 'ml';
  if (/[\u0900-\u097F]/.test(message)) return 'hi';
  return appLanguage || 'en';
}

const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  hi: 'Hindi',
  te: 'Telugu',
  ta: 'Tamil',
  kn: 'Kannada',
  ml: 'Malayalam',
};

function getLanguageInstruction(lang: Language): string {
  return `CRITICAL LANGUAGE RULE: Reply in ${LANGUAGE_NAMES[lang]} only. Match the user's language style and script. Do not switch to English unless the user explicitly asks.`;
}

function isMajorDiseaseQuery(message: string): boolean {
  const lower = message.toLowerCase();
  return MAJOR_DISEASE_HINTS.some((k) => lower.includes(k));
}

type LlmStep = 'local' | 'gemini' | 'builtin';

/**
 * Ordered provider fallback chain. Override with LLM_FALLBACK_CHAIN=local,gemini,builtin
 * If LLM_AUTO_FALLBACK=false with LLM_PROVIDER=local|gemini, only that provider runs (no chain).
 */
function parseFallbackChain(): LlmStep[] {
  const explicit = process.env.LLM_FALLBACK_CHAIN?.trim();
  if (explicit) {
    const allowed: LlmStep[] = [];
    for (const p of explicit.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
      if (p === 'local' || p === 'gemini' || p === 'builtin') allowed.push(p as LlmStep);
    }
    if (allowed.length > 0) return [...new Set(allowed)];
  }

  const provider = (process.env.LLM_PROVIDER || 'builtin').toLowerCase();
  const autoFb = process.env.LLM_AUTO_FALLBACK !== 'false';

  if (provider === 'auto') return ['local', 'gemini', 'builtin'];
  if (provider === 'local') return autoFb ? ['local', 'gemini', 'builtin'] : ['local'];
  if (provider === 'gemini') return autoFb ? ['gemini', 'builtin'] : ['gemini'];
  return ['builtin'];
}

function getGeminiModelCandidates(): string[] {
  const fromEnv = (process.env.GEMINI_MODELS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (fromEnv.length > 0) return [...new Set(fromEnv)];
  return ['gemini-2.0-flash'];
}

/** When Gemini returns 429 / zero quota, avoid burning ~10s per model on every chat turn. */
let geminiQuotaBackoffUntilMs = 0;

function parseGeminiRetryDelayMs(errorMessage: string): number | null {
  const m =
    /\bretry (?:again )?in ([\d.]+)\s*s(?:ec(?:onds?)?)?\b/i.exec(errorMessage) ||
    /\bretrydelay["']:\s*"(\d+)s"/i.exec(errorMessage);
  if (!m?.[1]) return null;
  const sec = Number.parseFloat(m[1]);
  if (!Number.isFinite(sec) || sec <= 0) return null;
  return Math.min(Math.ceil(sec * 1000), 300_000);
}

function isLikelyGeminiQuotaError(errorMessage: string): boolean {
  return (
    /429|too many requests|quota exceeded|RESOURCE_EXHAUSTED|\blimit:\s*0\b/i.test(errorMessage)
  );
}

/** Default timeouts: keep chat responsive when local Ollama is off or Gemini quota is exhausted. */
const DEFAULT_LOCAL_LLM_MS = 15_000;
const DEFAULT_LOCAL_LLM_TOTAL_CAP_MS = 25_000;
const DEFAULT_GEMINI_MS = 5_000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, userRole, history, appLanguage, appContext } = body as {
      message: string;
      userRole: UserRole;
      history?: Array<{ role: string; content: string }>;
      appLanguage?: Language;
      appContext?: ClientChatContext;
    };

    if (!message || !userRole) {
      return NextResponse.json({ success: false, error: 'Message and userRole are required' }, { status: 400 });
    }

    const safeHistory = (history || []).slice(-12);
    const effectiveLanguage = detectInputLanguage(message, appLanguage);
    const languageInstruction = getLanguageInstruction(effectiveLanguage);
    const rag = retrieveContext(message, userRole, safeHistory, appContext);
    const basePrompt = buildAugmentedPrompt({
      message,
      role: userRole,
      chunks: rag.chunks,
      mcpSummary: rag.mcpSummary,
    });
    const diseaseStructuredSuffix = isMajorDiseaseQuery(message)
      ? `\n\nOutput format for this response (strict):\n### Disease\n### Common Symptoms\n### Likely Medications\n### Do / Don't\n### Emergency Red Flags\n### Which Doctor / Department\n### Next Step In App\nInclude concise bullet points under each section, keep safety cautions explicit, and provide a step-by-step patient workflow.`
      : '';
    const userPrompt = `${basePrompt}\n\n${languageInstruction}${diseaseStructuredSuffix}`;
    const systemPrompt = `${ROLE_SYSTEM_PROMPTS[userRole] || ROLE_SYSTEM_PROMPTS.patient}\n\n${languageInstruction}`;

    /**
     * Auto-switching fallbacks (provider chain):
     * - LLM_FALLBACK_CHAIN=local,gemini,builtin  (explicit order; overrides provider-based defaults)
     * - LLM_PROVIDER=auto → local → gemini → builtin
     * - LLM_PROVIDER=local|gemini with LLM_AUTO_FALLBACK=true (default) → continues chain after failures
     * - Ollama: OLLAMA_MODELS=model1,model2 tries each in order (see local-llm)
     * - LOCAL_LLM_TIMEOUT_MS / LOCAL_LLM_MAX_TOTAL_MS bound total Ollama wait (defaults favor fast fallback)
     * - Gemini: GEMINI_MODELS tries in order; 429/zero-quota skips remaining models and activates short cooldown
     */
    const chain = parseFallbackChain();
    const localTimeoutMs =
      Number.parseInt(process.env.LOCAL_LLM_TIMEOUT_MS || '', 10) || DEFAULT_LOCAL_LLM_MS;
    const localTotalCapMs =
      Number.parseInt(process.env.LOCAL_LLM_MAX_TOTAL_MS || '', 10) || DEFAULT_LOCAL_LLM_TOTAL_CAP_MS;
    const geminiTimeoutMs =
      Number.parseInt(process.env.GEMINI_TIMEOUT_MS || '', 10) || DEFAULT_GEMINI_MS;
    const apiKey = process.env.GEMINI_API_KEY;
    const geminiKeyOk = Boolean(apiKey && !apiKey.startsWith('#') && !apiKey.includes('your_'));

    const retrievalMeta = rag.chunks.map((c) => ({
      source: c.source,
      title: c.title,
      score: c.score,
    }));

    for (const step of chain) {
      if (step === 'local') {
        try {
          const modelCount = Math.max(1, getOllamaModelCandidates().length);
          const perModelTimeoutMs = localTimeoutMs;
          const uncappedOuter = perModelTimeoutMs * modelCount;
          const outerTimeoutMs = Math.min(Math.max(perModelTimeoutMs, uncappedOuter), localTotalCapMs);

          const text = await withTimeout(
            generateLocalLlmResponse({
              systemPrompt,
              userPrompt,
              history: safeHistory,
              options: { timeoutMs: perModelTimeoutMs },
            }),
            outerTimeoutMs,
            'local_llm'
          );

          return NextResponse.json({
            success: true,
            data: {
              role: 'assistant',
              content: text,
              timestamp: new Date().toISOString(),
              source: 'local-ollama-rag-mcp',
              retrieval: retrievalMeta,
              language: effectiveLanguage,
            },
          });
        } catch (localError: unknown) {
          const msg = localError instanceof Error ? localError.message : String(localError);
          console.error('[ai-chat] Local LLM failed, switching fallback:', msg);
        }
        continue;
      }

      if (step === 'gemini') {
        if (!geminiKeyOk) {
          console.warn('[ai-chat] Skipping gemini (no GEMINI_API_KEY); next fallback');
          continue;
        }
        const nowTs = Date.now();
        if (nowTs < geminiQuotaBackoffUntilMs) {
          console.warn(
            `[ai-chat] Skipping Gemini (quota cooldown ~${Math.ceil((geminiQuotaBackoffUntilMs - nowTs) / 1000)}s)`
          );
          continue;
        }
        const geminiModels = getGeminiModelCandidates();
        let lastGeminiMsg = '';

        try {
          const { GoogleGenerativeAI } = await import('@google/generative-ai');
          const genAI = new GoogleGenerativeAI(apiKey!);
          const chatHistory = safeHistory.map((msg: { role: string; content: string }) => ({
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          }));

          for (const modelName of geminiModels) {
            try {
              const model = genAI.getGenerativeModel({
                model: modelName,
                systemInstruction: systemPrompt,
              });
              const chat = model.startChat({ history: chatHistory });
              const result = await withTimeout(chat.sendMessage(userPrompt), geminiTimeoutMs, 'gemini');
              const text = result.response.text();

              return NextResponse.json({
                success: true,
                data: {
                  role: 'assistant',
                  content: text,
                  timestamp: new Date().toISOString(),
                  source: 'gemini-rag-mcp',
                  model: modelName,
                  retrieval: retrievalMeta,
                  language: effectiveLanguage,
                },
              });
            } catch (e: unknown) {
              lastGeminiMsg = e instanceof Error ? e.message : String(e);
              console.error(`[ai-chat] Gemini ${modelName} failed, next model or fallback:`, lastGeminiMsg);
              if (isLikelyGeminiQuotaError(lastGeminiMsg)) {
                const fromApi = parseGeminiRetryDelayMs(lastGeminiMsg);
                const backoffMs =
                  typeof fromApi === 'number' && fromApi > 0
                    ? Math.max(fromApi + 750, 5_000)
                    : /\blimit:\s*0\b/i.test(lastGeminiMsg)
                      ? 120_000
                      : 60_000;
                geminiQuotaBackoffUntilMs = Date.now() + backoffMs;
                console.warn(
                  `[ai-chat] Gemini quota/rate-limit — backoff ${Math.round(backoffMs / 1000)}s (no further Gemini models)`
                );
                break;
              }
            }
          }

          const quotaHit = /quota|429|too many requests/i.test(lastGeminiMsg);
          if (quotaHit && userRole === 'patient') {
            return NextResponse.json({
              success: true,
              data: {
                role: 'assistant',
                content: `${buildDeterministicPatientFallback(message)}\n\n_${languageInstruction}_`,
                timestamp: new Date().toISOString(),
                source: 'deterministic-medical-fallback-quota',
                retrieval: retrievalMeta,
                language: effectiveLanguage,
              },
            });
          }
        } catch (geminiError: unknown) {
          const msg = geminiError instanceof Error ? geminiError.message : String(geminiError);
          console.error('[ai-chat] Gemini init failed, switching fallback:', msg);
        }
        continue;
      }

      if (step === 'builtin') {
        const response =
          userRole === 'patient'
            ? buildDeterministicPatientFallback(message)
            : generateAIResponse(message, userRole);
        const groundedNote = rag.chunks.slice(0, 2).map((c) => `- ${c.source}: ${c.title}`).join('\n');

        return NextResponse.json({
          success: true,
          data: {
            role: 'assistant',
            content: `${response}\n\n---\n**Grounded with context (RAG/MCP):**\n${groundedNote || '- generic role knowledge'}\n\n_${languageInstruction}_`,
            timestamp: new Date().toISOString(),
            source: 'built-in-rag-mcp',
            retrieval: retrievalMeta,
            language: effectiveLanguage,
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        role: 'assistant',
        content: "I apologize for the temporary issue. Please try again in a moment.",
        timestamp: new Date().toISOString(),
        source: 'fallback',
      },
    });
  } catch (error: any) {
    console.error('AI Chat Error:', error?.message || error);

    // Ultimate fallback
    return NextResponse.json({
      success: true,
      data: {
        role: 'assistant',
        content: "I apologize for the temporary issue. Please try again in a moment. In the meantime, you can explore other features of the platform.",
        timestamp: new Date().toISOString(),
        source: 'fallback',
      },
    });
  }
}
