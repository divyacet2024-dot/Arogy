import { UserRole } from './types';
import { MEDICINES, STUDENT_QUERIES, STUDY_NOTES, PATIENTS, MOCK_APPOINTMENTS, LAB_REPORTS, DOCTORS, DEPARTMENTS } from './mock-data';
import type { ClientChatContext } from './mcp-rag';
import type { RagDoc } from './rag-index';

export interface McpConnectorResult {
  source: string;
  summary: string;
  docs: RagDoc[];
}

function safeSlice<T>(arr: T[], n: number): T[] {
  return Array.isArray(arr) ? arr.slice(0, n) : [];
}

export function collectMcpContext(role: UserRole, appContext?: ClientChatContext): McpConnectorResult[] {
  const profile = appContext?.profile;

  const profileConnector: McpConnectorResult = {
    source: 'mcp.profile',
    summary: `${profile?.name || 'unknown'} (${profile?.role || role})`,
    docs: [
      {
        id: 'profile-1',
        source: 'mcp.profile',
        title: 'Current user profile',
        content: `name=${profile?.name || 'unknown'} email=${profile?.email || 'unknown'} role=${profile?.role || role}`,
      },
    ],
  };

  const localModules = Object.entries(appContext?.modules || {}).flatMap(([k, rows], idx) =>
    safeSlice(rows, 20).map((row, i) => ({
      id: `local-${idx}-${i}`,
      source: `mcp.local.${k}`,
      title: `${k} row`,
      content: Object.entries(row).map(([rk, rv]) => `${rk}:${String(rv)}`).join(' | '),
    })),
  );
  const localConnector: McpConnectorResult = {
    source: 'mcp.local-store',
    summary: `local_modules=${Object.keys(appContext?.modules || {}).join(',') || 'none'}`,
    docs: localModules,
  };

  const platformDocs: RagDoc[] = [];
  if (role === 'patient' || role === 'doctor') {
    safeSlice(MEDICINES, 25).forEach((m) => {
      platformDocs.push({
        id: `medicine-${m.id}`,
        source: 'mcp.platform.medicines',
        title: m.name,
        content: `${m.genericName} | ${m.category} | usage=${m.usage} | dosage=${m.dosage} | warnings=${m.warnings.join(', ')}`,
      });
    });
    safeSlice(MOCK_APPOINTMENTS, 20).forEach((a) => {
      platformDocs.push({
        id: `appt-${a.id}`,
        source: 'mcp.platform.appointments',
        title: `${a.patientName} with ${a.doctorName}`,
        content: `department=${a.department} date=${a.date} time=${a.time} status=${a.status}`,
      });
    });
    safeSlice(LAB_REPORTS, 30).forEach((r) => {
      platformDocs.push({
        id: `lab-${r.id}`,
        source: 'mcp.platform.lab_reports',
        title: `${r.testName} (${r.status})`,
        content: `patient=${r.patientName} date=${r.date} results=${r.results.map((x) => `${x.parameter}:${x.value}:${x.status}`).join(', ')}`,
      });
    });
    safeSlice(DOCTORS, 30).forEach((d, idx) => {
      platformDocs.push({
        id: `doctor-${idx}`,
        source: 'mcp.platform.doctors',
        title: d.name,
        content: `department=${d.department} available=${d.available.join(', ')}`,
      });
    });
    safeSlice(DEPARTMENTS, 30).forEach((dep, idx) => {
      platformDocs.push({
        id: `dep-${idx}`,
        source: 'mcp.platform.departments',
        title: dep,
        content: `department=${dep}`,
      });
    });
  }
  if (role === 'student' || role === 'professor') {
    safeSlice(STUDY_NOTES, 30).forEach((n) => {
      platformDocs.push({
        id: `note-${n.id}`,
        source: 'mcp.platform.study_notes',
        title: n.title,
        content: `subject=${n.subject} year=${n.year} type=${n.type} description=${n.description}`,
      });
    });
    safeSlice(STUDENT_QUERIES, 25).forEach((q) => {
      platformDocs.push({
        id: `query-${q.id}`,
        source: 'mcp.platform.student_queries',
        title: `${q.subject} query`,
        content: `student=${q.studentName} status=${q.status} question=${q.question} answer=${q.answer || ''}`,
      });
    });
  }
  if (role === 'doctor') {
    safeSlice(PATIENTS, 25).forEach((p) => {
      platformDocs.push({
        id: `patient-${p.id}`,
        source: 'mcp.platform.patients',
        title: p.name,
        content: `age=${p.age} gender=${p.gender} condition=${p.condition} nextAppointment=${p.nextAppointment} status=${p.status}`,
      });
    });
  }

  const platformConnector: McpConnectorResult = {
    source: 'mcp.platform',
    summary: `platform_docs=${platformDocs.length}`,
    docs: platformDocs,
  };

  return [profileConnector, localConnector, platformConnector];
}

