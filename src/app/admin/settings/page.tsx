'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Settings, Save } from 'lucide-react';
import { AdminShell } from '@/components/admin-shell';
import { addAdminAuditEvent, getAdminSettings, seedAdminSettings, updateAdminSettings } from '@/lib/admin';
import { getSession, seedDemoUsers } from '@/lib/auth';
import { cn } from '@/lib/utils';

export default function AdminSettingsPage() {
  const [mounted, setMounted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState(() => getAdminSettings());

  useEffect(() => {
    setMounted(true);
    seedDemoUsers();
    seedAdminSettings();
    setSettings(getAdminSettings());
  }, []);

  const session = useMemo(() => (mounted ? getSession() : null), [mounted]);

  async function save() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 500));
    const updated = updateAdminSettings(settings);
    setSettings(updated);
    if (session && session.role === 'admin') {
      addAdminAuditEvent({
        action: 'SETTINGS_UPDATED',
        actorId: session.userId,
        actorEmail: session.email,
        actorName: session.name,
        meta: {
          maintenanceMode: String(updated.maintenanceMode),
          allowNewRegistrations: String(updated.allowNewRegistrations),
        },
      });
    }
    setSaving(false);
  }

  return (
    <AdminShell title="Settings" subtitle="Feature flags & operational controls (demo)">
      <div className="space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="text-xl font-display font-bold">System Settings</h2>
          <p className="text-sm text-muted-foreground mt-1">In real deployments these would live server-side.</p>
        </motion.div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <ToggleRow
            title="Maintenance mode"
            desc="Simulate planned downtime. (UI-only for now.)"
            checked={settings.maintenanceMode}
            onChange={(v) => setSettings((s) => ({ ...s, maintenanceMode: v }))}
          />
          <ToggleRow
            title="Allow new registrations"
            desc="Turn off to stop signups during high load or abuse."
            checked={settings.allowNewRegistrations}
            onChange={(v) => setSettings((s) => ({ ...s, allowNewRegistrations: v }))}
          />
          <ToggleRow
            title="Require approval for Doctors"
            desc="If enabled, newly registered doctors remain pending."
            checked={settings.requireApprovalForDoctors}
            onChange={(v) => setSettings((s) => ({ ...s, requireApprovalForDoctors: v }))}
          />
          <ToggleRow
            title="Require approval for Professors"
            desc="If enabled, newly registered professors remain pending."
            checked={settings.requireApprovalForProfessors}
            onChange={(v) => setSettings((s) => ({ ...s, requireApprovalForProfessors: v }))}
          />
        </div>

        <button
          onClick={save}
          disabled={saving}
          className={cn(
            'flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md transition',
            'bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-60'
          )}
        >
          {saving ? <Settings className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save changes
        </button>
      </div>
    </AdminShell>
  );
}

function ToggleRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="font-semibold text-sm">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={cn(
          'shrink-0 w-12 h-7 rounded-full border transition relative',
          checked ? 'bg-primary border-primary' : 'bg-muted border-border'
        )}
        aria-pressed={checked}
      >
        <span
          className={cn(
            'absolute top-0.5 w-6 h-6 rounded-full bg-background shadow-sm transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0.5'
          )}
        />
      </button>
    </div>
  );
}

