'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Siren, Plus, Trash2, Phone, Mail, Users, Shield } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { EmergencyContact } from '@/lib/types';
import { getEmergencyContacts, setEmergencyContacts } from '@/lib/store';

export default function EmergencyContactsPage() {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setContacts(getEmergencyContacts());
  }, []);

  function persist(next: EmergencyContact[]) {
    setContacts(next);
    setEmergencyContacts(next);
  }

  function addContact() {
    persist([
      ...contacts,
      {
        id: `ice-${Date.now()}`,
        name: '',
        phone: '',
        relationship: '',
        email: '',
      },
    ]);
  }

  function update(id: string, patch: Partial<EmergencyContact>) {
    persist(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  function remove(id: string) {
    persist(contacts.filter((c) => c.id !== id));
  }

  if (!mounted) return null;

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-2xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-destructive/15 text-destructive">
              <Siren className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-display font-bold">SOS & emergency contacts</h1>
              <p className="text-muted-foreground mt-1 text-sm">
                Add caregivers or family who should be alerted when you use emergency phrases in{' '}
                <Link href="/dashboard/chat" className="text-primary underline underline-offset-2">
                  AI Health Chat
                </Link>{' '}
                (for example “emergency” or “send ambulance”). They appear as outbound items under{' '}
                <strong>Messages → Sent</strong>. Real SMS runs from the server when Twilio credentials are set; see{' '}
                <Link href="/dashboard/emergency-monitor" className="text-primary underline underline-offset-2">
                  Emergency monitor
                </Link>{' '}
                for location, SMS status, and a demo ambulance timeline.
              </p>
            </div>
          </div>
        </motion.div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Users className="w-4 h-4" />
              Caregivers / ICE list
            </div>
            <button
              type="button"
              onClick={addContact}
              className="flex items-center gap-1 text-xs px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" /> Add contact
            </button>
          </div>

          {contacts.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center border border-dashed rounded-lg">
              No contacts yet. Add at least one trusted person with a phone number.
            </p>
          ) : (
            <ul className="space-y-4">
              {contacts.map((c) => (
                <li key={c.id} className="rounded-lg border border-border p-3 space-y-2 bg-muted/20">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => remove(c.id)}
                      className="p-1.5 rounded-md hover:bg-destructive/15 text-muted-foreground hover:text-destructive"
                      aria-label="Remove contact"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
                    placeholder="Name"
                    value={c.name}
                    onChange={(e) => update(c.id, { name: e.target.value })}
                  />
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
                    placeholder="Relationship (e.g. spouse, parent)"
                    value={c.relationship || ''}
                    onChange={(e) => update(c.id, { relationship: e.target.value })}
                  />
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <input
                      className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm"
                      placeholder="Phone"
                      value={c.phone}
                      onChange={(e) => update(c.id, { phone: e.target.value })}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <input
                      className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm"
                      placeholder="Email (optional)"
                      value={c.email || ''}
                      onChange={(e) => update(c.id, { email: e.target.value })}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm flex gap-3">
          <Shield className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-2 text-muted-foreground">
            <p className="text-foreground font-medium">Disclaimer</p>
            <p>
              This does not replace calling emergency services. For life-threatening situations, dial your local number
              (for example <strong>112</strong>) immediately.
            </p>
            <p>Location is only captured if your browser shows a permission prompt and you allow access.</p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
