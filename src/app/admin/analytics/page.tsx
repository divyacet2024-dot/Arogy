'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { BarChart3, Users, FileText, MessageSquare, ClipboardList, TrendingUp } from 'lucide-react';
import { AdminShell } from '@/components/admin-shell';
import { getAdminStats, seedDemoUsers } from '@/lib/auth';
import { seedCommunicationData, getMessages, getAssignments, getUploadedFiles } from '@/lib/communication';
import { cn } from '@/lib/utils';

export default function AdminAnalyticsPage() {
  const [mounted, setMounted] = useState(false);
  const [stats, setStats] = useState<ReturnType<typeof getAdminStats> | null>(null);

  useEffect(() => {
    setMounted(true);
    seedDemoUsers();
    seedCommunicationData();
    setStats(getAdminStats());
  }, []);

  const comm = useMemo(() => {
    if (!mounted) return { messages: 0, unread: 0, assignments: 0, submissions: 0, files: 0 };
    const msgs = getMessages();
    const unread = msgs.filter((m) => !m.read).length;
    const asgn = getAssignments();
    const submissions = asgn.reduce((s, a) => s + a.submissions.length, 0);
    const files = getUploadedFiles();
    return { messages: msgs.length, unread, assignments: asgn.length, submissions, files: files.length };
  }, [mounted]);

  return (
    <AdminShell title="Analytics" subtitle="High-level product health (demo data)">
      <div className="space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="text-xl font-display font-bold">Platform Overview</h2>
          <p className="text-sm text-muted-foreground mt-1">Quick metrics an admin would monitor daily.</p>
        </motion.div>

        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <StatCard icon={Users} label="Users" value={(stats?.total ?? 0).toString()} tone="primary" />
          <StatCard icon={MessageSquare} label="Messages" value={comm.messages.toString()} tone="chart" />
          <StatCard icon={TrendingUp} label="Unread" value={comm.unread.toString()} tone="warn" />
          <StatCard icon={ClipboardList} label="Assignments" value={comm.assignments.toString()} tone="chart" />
          <StatCard icon={FileText} label="Submissions" value={comm.submissions.toString()} tone="chart" />
          <StatCard icon={BarChart3} label="Files" value={comm.files.toString()} tone="chart" />
        </div>

        {stats && (
          <div className="grid lg:grid-cols-2 gap-3">
            <div className="bg-card border border-border rounded-2xl p-5">
              <h3 className="font-display font-semibold mb-3">Users by Role</h3>
              <div className="space-y-2">
                {Object.entries(stats.byRole).map(([role, count]) => (
                  <div key={role} className="flex items-center justify-between text-sm">
                    <span className="capitalize text-muted-foreground">{role}</span>
                    <span className="font-semibold">{count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-card border border-border rounded-2xl p-5">
              <h3 className="font-display font-semibold mb-3">Users by Status</h3>
              <div className="space-y-2">
                {Object.entries(stats.byStatus).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <span className="capitalize text-muted-foreground">{status}</span>
                    <span className="font-semibold">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

function StatCard({ icon: Icon, label, value, tone }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; tone: 'primary' | 'chart' | 'warn' }) {
  const style =
    tone === 'primary'
      ? 'bg-primary/10 border-primary/20 text-primary'
      : tone === 'warn'
        ? 'bg-chart-5/10 border-chart-5/20 text-chart-5'
        : 'bg-chart-3/10 border-chart-3/20 text-chart-3';

  return (
    <div className={cn('bg-card border border-border rounded-2xl p-4', style)}>
      <Icon className="w-5 h-5 mb-2" />
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold font-display">{value}</p>
    </div>
  );
}

