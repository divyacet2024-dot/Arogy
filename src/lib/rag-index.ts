export interface RagDoc {
  id: string;
  source: string;
  title: string;
  content: string;
}

export interface RagHit extends RagDoc {
  score: number;
}

type Vector = Map<string, number>;

function normalize(text: string): string {
  return text.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ');
}

function tokenize(text: string): string[] {
  const words = normalize(text).split(/\s+/).filter((t) => t.length > 1);
  const expanded: string[] = [];
  for (const w of words) {
    expanded.push(w);
    // For local-language words, add character trigrams for better retrieval recall.
    if (/[^\u0000-\u007F]/.test(w) && w.length >= 3) {
      for (let i = 0; i <= w.length - 3; i++) {
        expanded.push(w.slice(i, i + 3));
      }
    }
  }
  return expanded;
}

function toVector(text: string): Vector {
  const v: Vector = new Map();
  const tokens = tokenize(text);
  for (const t of tokens) v.set(t, (v.get(t) || 0) + 1);
  // log(1+tf) scaling
  for (const [k, tf] of v.entries()) v.set(k, Math.log1p(tf));
  return v;
}

function magnitude(v: Vector): number {
  let sum = 0;
  for (const val of v.values()) sum += val * val;
  return Math.sqrt(sum);
}

function cosine(a: Vector, b: Vector): number {
  let dot = 0;
  for (const [k, av] of a.entries()) {
    const bv = b.get(k);
    if (typeof bv === 'number') dot += av * bv;
  }
  const denom = magnitude(a) * magnitude(b);
  if (!denom) return 0;
  return dot / denom;
}

export function searchRag(query: string, docs: RagDoc[], topK = 8): RagHit[] {
  const qVec = toVector(query);
  const hits: RagHit[] = docs
    .map((d) => {
      const score = cosine(qVec, toVector(`${d.title} ${d.content}`));
      return { ...d, score };
    })
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
  return hits;
}

