export type AdminAuditAction =
  | 'USER_APPROVED'
  | 'USER_BLOCKED'
  | 'USER_UNBLOCKED'
  | 'USER_DELETED'
  | 'SETTINGS_UPDATED';

export interface AdminAuditEvent {
  id: string;
  action: AdminAuditAction;
  actorId: string;
  actorEmail: string;
  actorName: string;
  targetId?: string;
  targetLabel?: string;
  meta?: Record<string, string>;
  createdAt: string;
}

export interface AdminSettings {
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  requireApprovalForDoctors: boolean;
  requireApprovalForProfessors: boolean;
}

const AUDIT_KEY = 'aihealthassist_admin_audit';
const SETTINGS_KEY = 'aihealthassist_admin_settings';
const SETTINGS_VERSION_KEY = 'aihealthassist_admin_settings_v';

function getStore<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
}
function setStore<T>(key: string, data: T[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}

const DEFAULT_SETTINGS: AdminSettings = {
  maintenanceMode: false,
  allowNewRegistrations: true,
  requireApprovalForDoctors: true,
  requireApprovalForProfessors: true,
};

export function getAdminSettings(): AdminSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function seedAdminSettings(): void {
  if (typeof window === 'undefined') return;
  if (localStorage.getItem(SETTINGS_VERSION_KEY) === '1') return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
  localStorage.setItem(SETTINGS_VERSION_KEY, '1');
}

export function updateAdminSettings(next: Partial<AdminSettings>): AdminSettings {
  const current = getAdminSettings();
  const updated: AdminSettings = { ...current, ...next };
  if (typeof window !== 'undefined') {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function addAdminAuditEvent(e: Omit<AdminAuditEvent, 'id' | 'createdAt'>): AdminAuditEvent {
  const events = getStore<AdminAuditEvent>(AUDIT_KEY);
  const newEvent: AdminAuditEvent = {
    ...e,
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  events.unshift(newEvent);
  setStore(AUDIT_KEY, events);
  return newEvent;
}

export function getAdminAuditEvents(): AdminAuditEvent[] {
  return getStore<AdminAuditEvent>(AUDIT_KEY).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

