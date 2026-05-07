'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { FileSearch, FolderOpen, MessageSquare, ClipboardList, Trash2 } from 'lucide-react';
import { AdminShell } from '@/components/admin-shell';
import { seedDemoUsers } from '@/lib/auth';
import { seedCommunicationData, getMessages, getAssignments, getUploadedFiles, deleteUploadedFile } from '@/lib/communication';
import { cn } from '@/lib/utils';

type Tab = 'files' | 'messages' | 'assignments';

export default function AdminContentPage() {
  const [mounted, setMounted] = useState(false);
  const [tab, setTab] = useState<Tab>('files');
  const [q, setQ] = useState('');

  useEffect(() => {
    setMounted(true);
    seedDemoUsers();
    seedCommunicationData();
  }, []);

  const data = useMemo(() => {
    if (!mounted) return { files: [], messages: [], assignments: [] };
    return {
      files: getUploadedFiles(),
      messages: getMessages(),
      assignments: getAssignments(),
    };
  }, [mounted]);

  const query = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (tab === 'files') {
      return data.files.filter((f) =>
        !query
        || f.name.toLowerCase().includes(query)
        || f.category.toLowerCase().includes(query)
        || f.uploadedBy.toLowerCase().includes(query)
      );
    }
    if (tab === 'messages') {
      return data.messages.filter((m) =>
        !query
        || m.subject.toLowerCase().includes(query)
        || m.content.toLowerCase().includes(query)
        || m.fromName.toLowerCase().includes(query)
        || m.toName.toLowerCase().includes(query)
      );
    }
    return data.assignments.filter((a) =>
      !query
      || a.title.toLowerCase().includes(query)
      || a.subject.toLowerCase().includes(query)
      || a.professorName.toLowerCase().includes(query)
    );
  }, [data, query, tab]);

  function handleDeleteFile(id: string) {
    if (!confirm('Delete this file? (demo)')) return;
    deleteUploadedFile(id);
    // force refresh via state toggle
    setMounted(false);
    setTimeout(() => setMounted(true), 0);
  }

  return (
    <AdminShell title="Content" subtitle="Moderation view across uploads, messages and assignments (demo)">
      <div className="space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="text-xl font-display font-bold">Content Moderation</h2>
          <p className="text-sm text-muted-foreground mt-1">A realistic admin feature: review what users publish and share.</p>
        </motion.div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex gap-1 bg-muted rounded-xl p-1">
            <TabButton active={tab === 'files'} onClick={() => setTab('files')} icon={FolderOpen} label="Files" />
            <TabButton active={tab === 'messages'} onClick={() => setTab('messages')} icon={MessageSquare} label="Messages" />
            <TabButton active={tab === 'assignments'} onClick={() => setTab('assignments')} icon={ClipboardList} label="Assignments" />
          </div>
          <div className="relative flex-1">
            <FileSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${tab}...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-sm focus:ring-2 focus:ring-primary/30 outline-none"
            />
          </div>
        </div>

        {tab === 'files' && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(filtered as any[]).map((f) => (
              <div key={f.id} className="bg-card border border-border rounded-2xl p-5">
                <p className="font-semibold text-sm truncate">{f.name}</p>
                <p className="text-[10px] text-muted-foreground mt-1">Category: {f.category} · by {f.uploadedBy} ({f.uploadedByRole})</p>
                {f.description && <p className="text-xs text-muted-foreground mt-2 line-clamp-3">{f.description}</p>}
                <div className="mt-4 flex items-center justify-end">
                  <button
                    onClick={() => handleDeleteFile(f.id)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10 transition"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'messages' && (
          <div className="space-y-3">
            {(filtered as any[]).map((m) => (
              <div key={m.id} className="bg-card border border-border rounded-2xl p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-sm truncate">{m.subject}</p>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{m.type}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">From {m.fromName} ({m.fromRole}) → {m.toName} ({m.toRole})</p>
                <p className="text-sm text-muted-foreground mt-2 line-clamp-3">{m.content}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'assignments' && (
          <div className="space-y-3">
            {(filtered as any[]).map((a) => (
              <div key={a.id} className="bg-card border border-border rounded-2xl p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-sm truncate">{a.title}</p>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{a.subject}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">By {a.professorName} · Due {a.dueDate} · Submissions {a.submissions.length}</p>
                <p className="text-sm text-muted-foreground mt-2 line-clamp-3">{a.description}</p>
              </div>
            ))}
          </div>
        )}

        {(filtered as any[]).length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <FileSearch className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-lg font-display font-medium">No results</p>
            <p className="text-sm mt-1">Try a different keyword or switch tabs.</p>
          </div>
        )}
      </div>
    </AdminShell>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition',
        active ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
      )}
    >
      <Icon className="w-4 h-4" /> {label}
    </button>
  );
}

