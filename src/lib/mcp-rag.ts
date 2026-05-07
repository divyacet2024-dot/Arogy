import { UserRole } from './types';
import { collectMcpContext } from './mcp-connectors';
import { RagDoc, searchRag } from './rag-index';

export interface ClientChatContext {
  profile?: { name?: string; role?: string; email?: string };
  quickFacts?: string[];
  modules?: Record<string, Array<Record<string, unknown>>>;
}

export interface RagChunk {
  id: string;
  source: string;
  title: string;
  content: string;
  score: number;
}

const ROLE_GUIDE: Record<UserRole, string[]> = {
  patient: [
    'Provide symptom triage guidance and clear red flags.',
    'Keep language simple and empathetic.',
    'Suggest exact in-app actions: appointments, reports, medicine section.',
  ],
  student: [
    'Teach in exam-oriented format: definition, mechanism, clinical correlation.',
    'Use quick mnemonics and likely viva questions when helpful.',
    'Reference resources available in app modules.',
  ],
  doctor: [
    'Give differential-focused and guideline-aware responses.',
    'Include cautions and decision support framing.',
    'Be concise and structured for clinical workflow.',
  ],
  professor: [
    'Focus on teaching design, assessment quality, and curriculum planning.',
    'Provide practical templates for classes and evaluations.',
    'Reference assignments/materials/schedule context if available.',
  ],
};

export function retrieveContext(
  message: string,
  role: UserRole,
  history: Array<{ role: string; content: string }> = [],
  appContext?: ClientChatContext,
): { chunks: RagChunk[]; mcpSummary: string } {
  const seedDocs: RagDoc[] = [
    {
      id: `role-${role}`,
      source: 'role-playbook',
      title: `${role} response playbook`,
      content: ROLE_GUIDE[role].join(' '),
    },
  ];

  const historyDoc: RagDoc = {
    id: 'conversation-recent',
    source: 'conversation',
    title: 'Recent conversation',
    content: history.slice(-6).map((m) => `${m.role}: ${m.content}`).join('\n'),
  };

  const quickFactsDoc: RagDoc = {
    id: 'client-facts',
    source: 'client-context',
    title: 'Client quick facts',
    content: (appContext?.quickFacts || []).join(' | '),
  };

  const mcpContexts = collectMcpContext(role, appContext);
  const docs: RagDoc[] = [
    ...seedDocs,
    historyDoc,
    quickFactsDoc,
    ...mcpContexts.flatMap((c) => c.docs),
  ];
  const ranked = searchRag(message, docs, 8);

  const mcpSummary = [
    `profile=${appContext?.profile?.name || 'unknown'}:${appContext?.profile?.role || role}`,
    `connectors=${mcpContexts.map((c) => c.source).join(',') || 'none'}`,
    `facts=${(appContext?.quickFacts || []).length}`,
    ...mcpContexts.map((c) => c.summary),
  ].join(' | ');

  return { chunks: ranked, mcpSummary };
}

export function buildAugmentedPrompt(input: {
  message: string;
  role: UserRole;
  chunks: RagChunk[];
  mcpSummary: string;
}): string {
  const refs = input.chunks
    .map((c, idx) => `[${idx + 1}] ${c.source} :: ${c.title}\n${c.content}`)
    .join('\n\n');

  return [
    `User role: ${input.role}`,
    `MCP context summary: ${input.mcpSummary}`,
    `RAG retrieved context:\n${refs || 'No retrieved context.'}`,
    'Instructions:',
    '- Respond naturally like a real assistant in a production app.',
    '- Ground claims in retrieved context when available.',
    '- If unsure, ask one clarifying question instead of hallucinating.',
    '- End with practical next step(s) in the app when relevant.',
    `User question: ${input.message}`,
  ].join('\n\n');
}

