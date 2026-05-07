'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ScrollText, Search, Filter } from 'lucide-react';
import { AdminShell } from '@/components/admin-shell';
import { getAdminAuditEvents, seedAdminSettings } from '@/lib/admin';
import { seedDemoUsers } from '@/lib/auth';
import { cn } from '@/lib/utils';

export default function AdminAuditPage() {
  const [mounted, setMounted] = useState(false);
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');

  useEffect(() => {
    setMounted(true);
    seedDemoUsers();
    seedAdminSettings();
  }, []);

  const events = useMemo(() => (mounted ? getAdminAuditEvents() : []), [mounted]);
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return events.filter((e) => {
      const matchAction = !action || e.action === action;
      const matchQ = !query
        || e.actorEmail.toLowerCase().includes(query)
        || e.actorName.toLowerCase().includes(query)
        || (e.targetLabel || '').toLowerCase().includes(query)
        || (e.targetId || '').toLowerCase().includes(query);
      return matchAction && matchQ;
    });
  }, [events, q, action]);

  const actions = Array.from(new Set(events.map((e) => e.action)));

  return (
    <AdminShell title="Audit Log" subtitle="Track administrative actions (demo)">
      <div className="space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="text-xl font-display font-bold">Admin Audit Trail</h2>
          <p className="text-sm text-muted-foreground mt-1">Useful for compliance, debugging, and accountability.</p>
        </motion.div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by admin / target..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-sm focus:ring-2 focus:ring-primary/30 outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted-foreground" />
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="px-4 py-2.5 rounded-xl border border-border bg-card text-sm outline-none"
            >
              <option value="">All actions</option>
              {actions.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left text-xs font-semibold px-5 py-3">When</th>
                  <th className="text-left text-xs font-semibold px-5 py-3">Action</th>
                  <th className="text-left text-xs font-semibold px-5 py-3">Actor</th>
                  <th className="text-left text-xs font-semibold px-5 py-3">Target</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition">
                    <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(e.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3">
                      <span className={cn(
                        'text-[10px] px-2 py-1 rounded-full font-semibold',
                        'bg-primary/10 text-primary'
                      )}>
                        {e.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm">
                      <p className="font-medium">{e.actorName}</p>
                      <p className="text-[10px] text-muted-foreground">{e.actorEmail}</p>
                    </td>
                    <td className="px-5 py-3 text-sm text-muted-foreground">
                      {e.targetLabel || e.targetId || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filtered.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <ScrollText className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No audit events yet.</p>
              <p className="text-xs mt-1">Approve/block/delete a user to generate entries.</p>
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}

