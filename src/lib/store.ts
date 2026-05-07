import {
  UserRole,
  Language,
  ChatMessage,
  Appointment,
  LabReport,
  EmergencyContact,
  EmergencyIncidentRecord,
} from './types';

const ROLE_KEY = 'aihealthassist_role';
const LANG_KEY = 'aihealthassist_lang';
const CHAT_KEY = 'aihealthassist_chat';
const APPOINTMENTS_KEY = 'aihealthassist_appointments';
const TOKEN_KEY = 'aihealthassist_token';
const EMERGENCY_CONTACTS_KEY = 'aihealthassist_emergency_contacts';
const EMERGENCY_INCIDENTS_KEY = 'aihealthassist_emergency_incidents';

// Role
export function getRole(): UserRole | null {
  if (typeof window === 'undefined') return null;
  return (localStorage.getItem(ROLE_KEY) as UserRole) || null;
}
export function setRole(role: UserRole): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ROLE_KEY, role);
}
export function clearRole(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ROLE_KEY);
}

// Language
export function getLang(): Language {
  if (typeof window === 'undefined') return 'en';
  return (localStorage.getItem(LANG_KEY) as Language) || 'en';
}
export function setLang(lang: Language): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LANG_KEY, lang);
}

// Chat
export function getChatHistory(role: UserRole): ChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${CHAT_KEY}_${role}`);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
export function saveChatHistory(role: UserRole, messages: ChatMessage[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(`${CHAT_KEY}_${role}`, JSON.stringify(messages));
}
export function clearChatHistory(role: UserRole): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(`${CHAT_KEY}_${role}`);
}

// Appointments
export function getAppointments(): Appointment[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(APPOINTMENTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
export function saveAppointments(appts: Appointment[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(appts));
}

// Emergency contacts (ICE) — caregiver / family for SOS workflow
export function getEmergencyContacts(): EmergencyContact[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EMERGENCY_CONTACTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setEmergencyContacts(contacts: EmergencyContact[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(EMERGENCY_CONTACTS_KEY, JSON.stringify(contacts));
}

// SOS incident log — patient device (shows on Emergency Monitor dashboard)
export function getEmergencyIncidents(): EmergencyIncidentRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EMERGENCY_INCIDENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendEmergencyIncident(incident: EmergencyIncidentRecord): void {
  if (typeof window === 'undefined') return;
  const prev = getEmergencyIncidents();
  localStorage.setItem(EMERGENCY_INCIDENTS_KEY, JSON.stringify([incident, ...prev]));
  window.dispatchEvent(new Event('aihealthassist-emergency-incidents-changed'));
}

/** Optional: clinician demo – clear not implemented; use sparingly */

// Token Counter
export function getNextToken(): number {
  if (typeof window === 'undefined') return 1;
  const current = parseInt(localStorage.getItem(TOKEN_KEY) || '0', 10);
  const next = current + 1;
  localStorage.setItem(TOKEN_KEY, next.toString());
  return next;
}
