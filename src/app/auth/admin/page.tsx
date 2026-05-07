'use client';

import { Suspense, useEffect } from 'react';
import { AuthForm } from '@/components/auth-form';
import { seedDemoUsers } from '@/lib/auth';

function AdminAuthContent() {
  useEffect(() => { seedDemoUsers(); }, []);
  return <AuthForm mode="login" role="admin" roleLabel="Administrator" />;
}

export default function AdminAuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <AdminAuthContent />
    </Suspense>
  );
}

