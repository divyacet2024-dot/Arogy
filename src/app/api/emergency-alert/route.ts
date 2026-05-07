import { NextRequest, NextResponse } from 'next/server';
import type { EmergencyAmbulanceTrackingStep } from '@/lib/types';

type CaregiverIn = { name?: string; phone?: string };

function normalizeToE164(phoneRaw: string, defaultCc: string): string | null {
  const trimmed = (phoneRaw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('+')) return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && defaultCc) return `+${defaultCc}${digits}`;
  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return null;
}

async function twilioSendSms(toE164: string, body: string): Promise<{ ok: boolean; sid?: string; error?: string }> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!sid || !token || !from) {
    return { ok: false, error: 'twilio_not_configured' };
  }
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const trimmedBody = body.length > 1500 ? body.slice(0, 1497) + '…' : body;

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: new URLSearchParams({
        To: toE164,
        From: from,
        Body: trimmedBody,
      }).toString(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: (data?.message || data?.error_message || data?.more_info || String(res.status)) };
    }
    return { ok: true, sid: data?.sid };
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Logs SOS, optionally sends SMS via Twilio, returns tracking payload for dashboards.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      patientName,
      patientId,
      patientPhone,
      message,
      lat,
      lng,
      accuracyM,
      mapLink,
      caregiverCount,
      caregivers,
    } = body as {
      patientName?: string;
      patientId?: string;
      patientPhone?: string;
      message?: string;
      lat?: number;
      lng?: number;
      accuracyM?: number;
      mapLink?: string;
      caregiverCount?: number;
      caregivers?: CaregiverIn[];
    };

    const referenceId = `EMS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6)}`;
    const emergencyDial = process.env.EMERGENCY_DISPATCH_NUMBER || '112';
    const googleMapsUrl =
      typeof lat === 'number' && typeof lng === 'number'
        ? `https://www.google.com/maps?q=${lat},${lng}`
        : typeof mapLink === 'string'
          ? mapLink
          : null;

    const defaultCc = (process.env.TWILIO_DEFAULT_COUNTRY_CODE || '91').replace(/\D/g, '') || '91';

    console.warn('[emergency-alert]', referenceId, {
      patientName,
      patientId,
      patientPhone,
      message,
      lat,
      lng,
      accuracyM,
      mapLink: googleMapsUrl || mapLink,
      caregiverCount,
      emergencyDial,
    });

    const list = Array.isArray(caregivers) ? caregivers : [];
    const smsBodyBase = `[${referenceId}] SOS from ${patientName || 'Patient'}. Msg: "${(message || '').slice(0, 120)}..." ${
      googleMapsUrl || mapLink || 'Share location unavailable.'
    } Dial ${patientPhone ? patientPhone + ' then ' : ''}emergency (${emergencyDial}).`;

    const caregiverSmsResults: Array<{
      name: string;
      phone: string;
      normalizedTo?: string;
      status: string;
      detail?: string;
    }> = [];

    for (const cg of list) {
      const name = (cg?.name || 'Caregiver').trim();
      const rawPhone = (cg?.phone || '').trim();
      if (!rawPhone) {
        caregiverSmsResults.push({ name, phone: rawPhone, status: 'skipped', detail: 'no_phone' });
        continue;
      }
      const to = normalizeToE164(rawPhone, defaultCc);
      if (!to) {
        caregiverSmsResults.push({
          name,
          phone: rawPhone,
          status: 'skipped',
          detail: 'invalid_phone',
        });
        continue;
      }
      const r = await twilioSendSms(to, smsBodyBase);
      caregiverSmsResults.push({
        name,
        phone: rawPhone,
        normalizedTo: to,
        status: r.ok ? 'sent' : 'failed',
        detail: r.ok ? r.sid : r.error,
      });
    }

    const twilioConfigured = Boolean(
      process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
    );
    const sentCount = caregiverSmsResults.filter((r) => r.status === 'sent').length;

    if (caregiverSmsResults.length === 0 && (caregiverCount || 0) > 0) {
      caregiverSmsResults.push({
        name: '(system)',
        phone: '',
        status: 'skipped',
        detail: twilioConfigured ? 'no_valid_caregiver_phones_payload' : 'caregiver_list_missing_in_request',
      });
    }

    const nowIso = new Date().toISOString();

    const ambulanceTracking: EmergencyAmbulanceTrackingStep[] = [
      {
        step: 'dispatcher',
        label: 'Incident logged — EMS / dispatch integration point',
        state: 'complete',
        at: nowIso,
        detail: 'Webhook: set AMBULANCE_WEBHOOK_URL to integrate with ambulance CAD.',
      },
      {
        step: 'caretaker_sms',
        label:
          caregiverSmsResults.length === 0
            ? 'Caregiver SMS — no recipients'
            : `Caregiver SMS — ${sentCount}/${caregiverSmsResults.length} delivered`,
        state:
          caregiverSmsResults.length === 0
            ? 'skipped'
            : sentCount > 0
              ? 'complete'
              : twilioConfigured
                ? 'pending'
                : 'skipped',
        at: nowIso,
        detail: twilioConfigured
          ? undefined
          : 'Set TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER (+ optional TWILIO_DEFAULT_COUNTRY_CODE=91).',
      },
      {
        step: 'ambulance_unit',
        label: 'Live ambulance ETA / fleet map',
        state: 'in_progress',
        at: nowIso,
        detail: 'Connect partner GPS/telematics; this row is demo monitoring only.',
      },
    ];

    return NextResponse.json({
      success: true,
      data: {
        referenceId,
        ambulanceRequestLoggedAt: nowIso,
        emergencyDial,
        mapLink: googleMapsUrl || mapLink || null,
        caregiverSms: caregiverSmsResults,
        ambulanceTracking,
        twilioConfigured,
        ambulanceDispatchNote:
          'SMS sent when Twilio is configured; ambulance row is simulated until fleet API is connected.',
      },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'invalid_body';
    return NextResponse.json({ success: false, error: msg }, { status: 400 });
  }
}
