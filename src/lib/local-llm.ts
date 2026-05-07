type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export interface LocalLlmOptions {
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
}

/**
 * Ordered model list for Ollama. First entry is tried first; on failure/timeout, next runs.
 *
 * Set `OLLAMA_MODELS=qwen2.5:3b,llama3.2:3b` (comma-separated, in priority order).
 * If unset, uses `OLLAMA_MODEL` then optional `OLLAMA_FALLBACK_MODELS` (no hardcoded defaults,
 * so missing models do not waste retries).
 */
export function getOllamaModelCandidates(): string[] {
  const resolvedModel = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
  return getModelCandidates(process.env.OLLAMA_MODELS?.trim() ? undefined : resolvedModel);
}

function getModelCandidates(explicitPrimary?: string): string[] {
  const fromChain = (process.env.OLLAMA_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  if (fromChain.length > 0) {
    return [...new Set(fromChain)];
  }

  const primary = (explicitPrimary || process.env.OLLAMA_MODEL || 'qwen2.5:3b').trim();
  const fallbacks = (process.env.OLLAMA_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return [...new Set([primary, ...fallbacks].filter(Boolean))];
}

async function callOllamaModel(params: {
  baseUrl: string;
  model: string;
  messages: ChatMessage[];
  timeoutMs: number;
}): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), params.timeoutMs);

  try {
    const res = await fetch(`${params.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        stream: false,
        options: { temperature: 0.35 },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Ollama request failed (${params.model}) with status ${res.status}: ${errText}`);
    }

    const data = await res.json();
    const text = data?.message?.content;
    if (!text || typeof text !== 'string') {
      throw new Error(`Ollama returned empty response (${params.model})`);
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateLocalLlmResponse(input: {
  systemPrompt: string;
  userPrompt: string;
  history: Array<{ role: string; content: string }>;
  options?: LocalLlmOptions;
}): Promise<string> {
  const baseUrl = (input.options?.baseUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const model = input.options?.model || process.env.OLLAMA_MODEL || 'qwen2.5:3b';
  const timeoutMs = input.options?.timeoutMs ?? 15_000;

  const messages: ChatMessage[] = [
    { role: 'system', content: input.systemPrompt },
    ...input.history.slice(-10).map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'assistant' | 'user',
      content: m.content,
    })),
    { role: 'user', content: input.userPrompt },
  ];

  const candidates = getModelCandidates(
    process.env.OLLAMA_MODELS?.trim() ? undefined : model
  );
  const errors: string[] = [];

  for (const candidate of candidates) {
    try {
      return await callOllamaModel({
        baseUrl,
        model: candidate,
        messages,
        timeoutMs,
      });
    } catch (err: any) {
      errors.push(err?.message || String(err));
    }
  }

  throw new Error(`All local models failed. Attempts:\n- ${errors.join('\n- ')}`);
}
