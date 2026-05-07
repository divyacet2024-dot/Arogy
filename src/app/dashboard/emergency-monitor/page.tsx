'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Truck, ExternalLink, MapPin, Shield, Smartphone, ArrowLeft } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import type { EmergencyAmbulanceTrackingStep } from '@/lib/types';
import { getEmergencyIncidents } from '@/lib/store';

function stateTone(s: EmergencyAmbulanceTrackingStep['state']) {
  switch (s) {
    case 'complete':
      return 'bg-chart-4/15 text-chart-4 border-chart-4/40';
    case 'in_progress':
      return 'bg-chart-3/15 text-chart-3 border-chart-3/40';
    case 'skipped':
      return 'bg-muted text-muted-foreground border-border';
    default:
      return 'bg-muted/80 text-muted-foreground border-border';
  }
}

function smsTone(status: string) {
  switch (status) {
    case 'sent':
      return 'text-chart-4';
    case 'failed':
      return 'text-destructive';
    case 'skipped':
      return 'text-muted-foreground';
    default:
      return 'text-foreground';
  }
}

export default function EmergencyMonitorPage() {
  const [mounted, setMounted] = useState(false);
  const [incidents, setIncidents] = useState(getEmergencyIncidents());

  const refresh = useCallback(() => {
    setIncidents(getEmergencyIncidents());
  }, []);

  useEffect(() => {
    setMounted(true);
    refresh();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'aihealthassist_emergency_incidents' || e.key === null) refresh();
    };
    window.addEventListener('storage', onStorage);
    const onSameTab = () => refresh();
    window.addEventListener('aihealthassist-emergency-incidents-changed', onSameTab);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('aihealthassist-emergency-incidents-changed', onSameTab);
    };
  }, [refresh]);

  if (!mounted) return null;

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <Link
            href="/dashboard/emergency-contacts"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3"
          >
            <ArrowLeft className="w-4 h-4" /> SOS contacts
          </Link>
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-primary/10 text-primary">
              <Truck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-display font-bold">Emergency monitor</h1>
              <p className="text-muted-foreground mt-1 text-sm max-w-xl">
                This page summarizes SOS events from{' '}
                <Link href="/dashboard/chat" className="text-primary underline underline-offset-2">
                  AI Health Chat
                </Link>{' '}
                on this browser: approximate location links, caregiver SMS delivery status when Twilio is
                configured on the server, and a demo ambulance-tracking timeline you can swap for a fleet API later.
              </p>
            </div>
          </div>
        </motion.div>

        {incidents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/30 p-10 text-center text-muted-foreground text-sm">
            <Shield className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p>No incidents logged yet.</p>
            <p className="mt-2">
              Trigger SOS from chat (for example saying “emergency”) or{' '}
              <button type="button" onClick={() => refresh()} className="text-primary underline">
                refresh
              </button>{' '}
              after dispatch.
            </p>
          </div>
        ) : (
          <ul className="space-y-5">
            {incidents.map((inc) => (
              <motion.li
                key={inc.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-border bg-card p-4 md:p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Reference</p>
                    <p className="font-mono text-sm font-semibold">{inc.referenceId}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {inc.patientName}
                      {inc.patientId ? <span className="opacity-70"> · {inc.patientId}</span> : null}
                    </p>
                  </div>
                  <time className="text-xs text-muted-foreground whitespace-nowrap" dateTime={inc.createdAt}>
                    {new Date(inc.createdAt).toLocaleString()}
                  </time>
                </div>

                <p className="text-sm rounded-lg bg-muted/50 px-3 py-2 border border-border/80">
                  <span className="font-medium text-foreground">Message: </span>
                  <span className="text-muted-foreground">{inc.message}</span>
                </p>

                <div className="flex flex-wrap gap-3 items-center">
                  {inc.lat != null && inc.lng != null ? (
                    <span className="text-xs text-muted-foreground">
                      <MapPin className="w-3.5 h-3.5 inline mr-1" />
                      {inc.lat.toFixed(5)}, {inc.lng.toFixed(5)}
                      {typeof inc.accuracyM === 'number' ? (
                        <span className="opacity-70"> (±{Math.round(inc.accuracyM)} m)</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Location not captured</span>
                  )}
                  {inc.mapLink ? (
                    <a
                      href={inc.mapLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline"
                    >
                      Open map <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                  ) : null}
                  {inc.emergencyDial ? (
                    <span className="text-xs rounded-md border border-border px-2 py-1 bg-muted/40">
                      Emergency dial: <strong>{inc.emergencyDial}</strong>
                    </span>
                  ) : null}
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm font-medium mb-2">
                    <Smartphone className="w-4 h-4 text-muted-foreground" />
                    Caregiver SMS
                  </div>
                  {inc.caregiverSms.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No SMS rows recorded.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                      {inc.caregiverSms.map((row, idx) => (
                        <li key={`${inc.id}-sms-${idx}`} className="px-3 py-2 text-sm flex flex-wrap gap-x-4 gap-y-1">
                          <span className={smsTone(row.status)}>
                            <span className="font-medium">{row.name}</span>
                            {row.phone ? (
                              <>
                                {' '}
                                <span className="text-muted-foreground font-normal">· {row.phone}</span>
                              </>
                            ) : null}
                          </span>
                          <span className="text-xs uppercase tracking-wide">{row.status}</span>
                          {row.detail ? (
                            <span className="text-xs text-muted-foreground w-full truncate" title={row.detail}>
                              {row.detail}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm font-medium mb-2">
                    <Truck className="w-4 h-4 text-muted-foreground" />
                    Ambulance / dispatch timeline (demo)
                  </div>
                  <ol className="space-y-2">
                    {inc.ambulanceTracking.map((step, idx) => (
                      <li
                        key={`${inc.id}-${step.step}-${idx}`}
                        className={`flex gap-3 rounded-lg border px-3 py-2 text-sm ${stateTone(step.state)}`}
                      >
                        <span className="font-mono text-[10px] shrink-0 pt-1 opacity-70">{idx + 1}</span>
                        <div className="min-w-0">
                          <p className="font-medium">{step.label}</p>
                          {step.detail ? (
                            <p className="text-xs opacity-80 mt-0.5">{step.detail}</p>
                          ) : null}
                          {step.at ? (
                            <p className="text-[10px] opacity-70 mt-1">{new Date(step.at).toLocaleString()}</p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
