'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ClipboardList, Plus, Upload, CheckCircle2, Clock, Star, X, Send } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { cn } from '@/lib/utils';
import { getRole } from '@/lib/store';
import { getSession } from '@/lib/auth';
import {
  seedCommunicationData,
  getAssignments,
  addAssignment,
  submitAssignment,
  gradeAssignment,
  Assignment,
} from '@/lib/communication';
import { STUDY_NOTES } from '@/lib/mock-data';
import type { UserRole } from '@/lib/types';

const SUBJECTS = Array.from(new Set(STUDY_NOTES.map((n) => n.subject))).concat([
  'Anatomy', 'Physiology', 'Biochemistry', 'Pharmacology', 'Pathology', 'Microbiology', 'Medicine', 'Surgery',
]).filter((v, i, a) => a.indexOf(v) === i);

export default function AssignmentsPage() {
  const [mounted, setMounted] = useState(false);
  const [role, setRoleState] = useState<UserRole | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  // Create assignment (professor)
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxMarks, setMaxMarks] = useState(20);
  const [description, setDescription] = useState('');

  // Grade modal
  const [grading, setGrading] = useState<{ assignmentId: string; studentId: string; studentName: string } | null>(null);
  const [grade, setGrade] = useState<number>(0);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setMounted(true);
    seedCommunicationData();
    setRoleState(getRole());
    setAssignments(getAssignments());
  }, []);

  function refresh() {
    setAssignments(getAssignments());
  }

  const session = useMemo(() => (mounted ? getSession() : null), [mounted]);

  const myStudentId = session?.role === 'student' ? session.userId : null;
  const myStudentName = session?.role === 'student' ? session.name : null;

  const isProfessor = role === 'professor';
  const isStudent = role === 'student';

  const stats = useMemo(() => {
    const total = assignments.length;
    const pending = assignments.filter((a) => new Date(a.dueDate) >= new Date()).length;
    const overdue = assignments.filter((a) => new Date(a.dueDate) < new Date()).length;
    return { total, pending, overdue };
  }, [assignments]);

  function handleCreate() {
    if (!title.trim() || !subject || !dueDate || !description.trim()) return;
    const profName = session?.name || 'Professor';
    const profId = session?.userId || 'prof-unknown';
    addAssignment({
      title: title.trim(),
      subject,
      description: description.trim(),
      dueDate,
      professorName: profName,
      professorId: profId,
      maxMarks: Number.isFinite(maxMarks) ? maxMarks : 20,
      attachments: [],
    });
    setTitle('');
    setSubject('');
    setDueDate('');
    setMaxMarks(20);
    setDescription('');
    setShowCreate(false);
    refresh();
  }

  function hasSubmitted(a: Assignment): boolean {
    if (!myStudentId) return false;
    return a.submissions.some((s) => s.studentId === myStudentId);
  }

  function getMySubmission(a: Assignment) {
    if (!myStudentId) return null;
    return a.submissions.find((s) => s.studentId === myStudentId) ?? null;
  }

  function handleSubmit(a: Assignment) {
    if (!myStudentId || !myStudentName) return;
    if (hasSubmitted(a)) return;
    submitAssignment(a.id, myStudentId, myStudentName);
    refresh();
  }

  function openGrade(assignmentId: string, studentId: string, studentName: string, currentGrade?: number, currentFeedback?: string) {
    setGrading({ assignmentId, studentId, studentName });
    setGrade(currentGrade ?? 0);
    setFeedback(currentFeedback ?? '');
  }

  function saveGrade() {
    if (!grading) return;
    gradeAssignment(grading.assignmentId, grading.studentId, Math.max(0, grade), feedback.trim());
    setGrading(null);
    setGrade(0);
    setFeedback('');
    refresh();
  }

  if (!mounted || !role) return null;

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-display font-bold">Assignments</h1>
            <p className="text-muted-foreground mt-1">
              {isProfessor ? 'Create, track submissions, and grade student work.' : 'View assignments and submit on time.'}
            </p>
          </div>
          {isProfessor && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition shadow-md"
            >
              <Plus className="w-4 h-4" /> Create
            </button>
          )}
        </motion.div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center mb-2">
              <ClipboardList className="w-4.5 h-4.5 text-primary" />
            </div>
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="text-2xl font-bold font-display">{stats.total}</p>
          </div>
          <div className="bg-chart-3/10 border border-chart-3/20 rounded-2xl p-4">
            <Clock className="w-5 h-5 text-chart-3 mb-1" />
            <p className="text-xs text-muted-foreground">Active</p>
            <p className="text-2xl font-bold font-display text-chart-3">{stats.pending}</p>
          </div>
          <div className="bg-destructive/5 border border-destructive/20 rounded-2xl p-4">
            <X className="w-5 h-5 text-destructive mb-1" />
            <p className="text-xs text-muted-foreground">Past due</p>
            <p className="text-2xl font-bold font-display text-destructive">{stats.overdue}</p>
          </div>
        </div>

        {/* List */}
        <div className="space-y-3">
          {assignments.map((a, i) => {
            const mySub = isStudent ? getMySubmission(a) : null;
            const submitted = !!mySub;
            const graded = submitted && typeof mySub?.grade === 'number';
            const due = new Date(a.dueDate);
            const isOverdue = due < new Date();
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.03, 0.2) }}
                className="bg-card border border-border rounded-2xl p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="font-semibold text-sm truncate">{a.title}</h3>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">{a.subject}</span>
                      <span className={cn(
                        'text-[10px] px-2 py-0.5 rounded-full font-medium',
                        isOverdue ? 'bg-destructive/10 text-destructive' : 'bg-chart-3/10 text-chart-3'
                      )}>
                        Due {a.dueDate}
                      </span>
                      <span className="text-[10px] text-muted-foreground">· Max {a.maxMarks}</span>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{a.description}</p>
                    <p className="text-[10px] text-muted-foreground mt-2">Posted by {a.professorName}</p>
                  </div>

                  {isStudent && (
                    <div className="shrink-0 flex flex-col items-end gap-2">
                      {graded ? (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-chart-3">
                          <Star className="w-4 h-4" /> {mySub!.grade}/{a.maxMarks}
                        </div>
                      ) : submitted ? (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-chart-3">
                          <CheckCircle2 className="w-4 h-4" /> Submitted
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-chart-5">
                          <Clock className="w-4 h-4" /> Not submitted
                        </div>
                      )}
                      <button
                        onClick={() => handleSubmit(a)}
                        disabled={!isStudent || submitted}
                        className={cn(
                          'flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition shadow-sm',
                          submitted ? 'bg-muted text-muted-foreground' : 'bg-primary text-primary-foreground hover:opacity-90'
                        )}
                        title={submitted ? 'Already submitted' : 'Submit (demo)'}
                      >
                        <Upload className="w-3.5 h-3.5" /> Submit
                      </button>
                    </div>
                  )}
                </div>

                {/* Professor: submissions */}
                {isProfessor && (
                  <div className="mt-4 border-t border-border pt-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-semibold text-muted-foreground">Submissions</p>
                      <p className="text-[10px] text-muted-foreground">{a.submissions.length} received</p>
                    </div>
                    {a.submissions.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No submissions yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {a.submissions.map((s) => (
                          <div key={`${a.id}-${s.studentId}`} className="flex items-center justify-between gap-3 bg-muted/30 border border-border rounded-xl p-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{s.studentName}</p>
                              <p className="text-[10px] text-muted-foreground">Submitted {new Date(s.submittedAt).toLocaleString()}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {typeof s.grade === 'number' ? (
                                <span className="text-xs font-semibold text-chart-3">{s.grade}/{a.maxMarks}</span>
                              ) : (
                                <span className="text-xs font-semibold text-chart-5">Pending</span>
                              )}
                              <button
                                onClick={() => openGrade(a.id, s.studentId, s.studentName, s.grade, s.feedback)}
                                className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition text-xs font-semibold"
                              >
                                Grade
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Student: feedback */}
                {isStudent && submitted && (mySub?.feedback || typeof mySub?.grade === 'number') && (
                  <div className="mt-4 border-t border-border pt-4">
                    <p className="text-xs font-semibold text-muted-foreground mb-2">Feedback</p>
                    <div className="bg-chart-3/5 border border-chart-3/20 rounded-xl p-4">
                      {typeof mySub!.grade === 'number' && (
                        <p className="text-sm font-semibold text-chart-3 mb-1">Score: {mySub!.grade}/{a.maxMarks}</p>
                      )}
                      <p className="text-sm text-muted-foreground">{mySub!.feedback || 'No feedback yet.'}</p>
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {assignments.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            <ClipboardList className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-lg font-display font-medium">No assignments yet</p>
            <p className="text-sm mt-1">{isProfessor ? 'Create your first assignment for students.' : 'Check back later for new assignments.'}</p>
          </div>
        )}

        {/* Create modal */}
        <AnimatePresence>
          {showCreate && isProfessor && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowCreate(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 10 }}
                className="bg-card border border-border rounded-2xl p-6 max-w-xl w-full shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h2 className="font-display font-bold text-lg">Create Assignment</h2>
                    <p className="text-xs text-muted-foreground">This is stored locally (demo), like the rest of the app.</p>
                  </div>
                  <button onClick={() => setShowCreate(false)} className="p-2 rounded-lg hover:bg-muted"><X className="w-4 h-4" /></button>
                </div>

                <div className="space-y-3">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title *"
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select value={subject} onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="">Select subject *</option>
                      {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input type="number" min={1} value={maxMarks} onChange={(e) => setMaxMarks(parseInt(e.target.value || '0', 10))}
                      placeholder="Max marks"
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                    <div className="bg-muted/50 border border-border rounded-xl p-3 text-xs text-muted-foreground">
                      Students will see this under <span className="font-semibold">Assignments</span> and get a notification.
                    </div>
                  </div>
                  <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description *"
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm resize-none outline-none focus:ring-2 focus:ring-primary/30"
                    rows={4}
                  />
                  <button
                    onClick={handleCreate}
                    disabled={!title.trim() || !subject || !dueDate || !description.trim()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" /> Publish Assignment
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Grade modal */}
        <AnimatePresence>
          {grading && isProfessor && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setGrading(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: 10 }}
                className="bg-card border border-border rounded-2xl p-6 max-w-lg w-full shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h2 className="font-display font-bold text-lg">Grade Submission</h2>
                    <p className="text-xs text-muted-foreground">{grading.studentName}</p>
                  </div>
                  <button onClick={() => setGrading(null)} className="p-2 rounded-lg hover:bg-muted"><X className="w-4 h-4" /></button>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Grade</label>
                      <input type="number" min={0} value={grade} onChange={(e) => setGrade(parseInt(e.target.value || '0', 10))}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                    </div>
                    <div className="bg-muted/50 border border-border rounded-xl p-3 text-xs text-muted-foreground flex items-center gap-2">
                      <Star className="w-4 h-4 text-chart-3" />
                      Tip: add specific feedback—this feels “real world”.
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Feedback</label>
                    <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={4}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm resize-none outline-none focus:ring-2 focus:ring-primary/30"
                      placeholder="Write feedback (strengths, improvements, next steps)..." />
                  </div>
                  <button
                    onClick={saveGrade}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:opacity-90 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Save Grade
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}

