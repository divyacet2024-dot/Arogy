'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { AuthForm } from '@/components/auth-form';
import { seedDemoUsers } from '@/lib/auth';

function ProfessorAuthContent() {
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode') === 'register' ? 'register' : 'login';

  useEffect(() => { seedDemoUsers(); }, []);

  return (
    <AuthForm
      mode={mode}
      role="professor"
      roleLabel="Professor"
      extraFields={mode === 'register' ? [
        { name: 'employeeId', label: 'Employee ID', type: 'text', placeholder: 'e.g., PROF001', required: true },
        { name: 'department', label: 'Department', type: 'text', placeholder: 'e.g., Anatomy', required: true,
          options: [
            { value: 'Anatomy', label: 'Anatomy' },
            { value: 'Physiology', label: 'Physiology' },
            { value: 'Biochemistry', label: 'Biochemistry' },
            { value: 'Pharmacology', label: 'Pharmacology' },
            { value: 'Pathology', label: 'Pathology' },
            { value: 'Microbiology', label: 'Microbiology' },
            { value: 'Medicine', label: 'Medicine' },
            { value: 'Surgery', label: 'Surgery' },
            { value: 'Forensic Medicine', label: 'Forensic Medicine' },
          ],
        },
      ] : []}
    />
  );
}

export default function ProfessorAuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ProfessorAuthContent />
    </Suspense>
  );
}

