/**
 * Lightweight emergency intent detection from free text / voice transcripts.
 * Not a substitute for clinical triage — triggers the in-app SOS workflow only.
 */
const PHRASES = [
  /\bemergency\b/i,
  /\bsend\s+(an?\s+)?ambulance\b/i,
  /\bcall\s+(an?\s+)?ambulance\b/i,
  /\bneed\s+(an?\s+)?ambulance\b/i,
  /\bsos\b/i,
  /\bhelp\s+me\b.*\b(urgent|now|dying|can't breathe|cannot breathe|bleeding|unconscious|heart attack|stroke|choking)\b/i,
  /\b(can't breathe|cannot breathe|chest pain|severe pain|unconscious|bleeding badly)\b/i,
  /\bचिकित्सा\s*आपात\b/i,
  /\bआपातकाल\b/i,
  /\bतुरंत\s*मदद\b/i,
];

export function detectEmergencyTrigger(text: string): boolean {
  const t = (text || '').trim();
  if (t.length < 4) return false;
  return PHRASES.some((re) => re.test(t));
}
