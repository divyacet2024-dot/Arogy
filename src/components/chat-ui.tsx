'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, Bot, User, Trash2, Sparkles, WifiOff, Mic, MicOff, Volume2, VolumeX, Siren } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ChatMessage, UserRole, ROLES, Language, EmergencyIncidentRecord } from '@/lib/types';
import { getChatHistory, saveChatHistory, clearChatHistory, getLang, getEmergencyContacts, appendEmergencyIncident } from '@/lib/store';
import { useSpeechRecognition, useSpeechSynthesis } from '@/hooks';
import { detectEmergencyTrigger } from '@/lib/emergency-detection';
import { getSession, getAllUsers } from '@/lib/auth';
import { sendEmergencyCaregiverBroadcast } from '@/lib/communication';

const PUBLIC_EMERGENCY = process.env.NEXT_PUBLIC_EMERGENCY_NUMBER ?? '112';

const ROLE_GREETINGS: Record<UserRole, string> = {
  patient: "Hello! I'm your **AI Health Assistant** powered by Google Gemini. I can help you with health questions, medicine information, understanding lab reports, and more. How can I help you today?",
  student: "Hi there! I'm your **AI Medical Tutor** powered by Google Gemini. Ask me about any medical topic — anatomy, physiology, pharmacology, pathology, or clinical subjects. I'll explain concepts clearly with clinical correlations. What would you like to learn?",
  doctor: "Good day, Doctor. I'm your **AI Clinical Assistant** powered by Google Gemini. I can help with differential diagnosis suggestions, drug interaction checks, treatment guidelines, and clinical decision support. How can I assist?",
  professor: "Welcome, Professor. I'm your **AI Teaching Assistant** powered by Google Gemini. I can help create teaching materials, suggest assessment methods, answer complex medical queries, and organize resources. What do you need?",
};

export function ChatUI({ role }: { role: UserRole }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [appLang, setAppLang] = useState<Language>('en');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
  const [pendingSosText, setPendingSosText] = useState('');
  const [sosSending, setSosSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const inputRefValue = useRef<string>('');

  const voiceLang = useMemo(() => {
    // Map app language to a speech locale. (Can be refined later.)
    switch (appLang) {
      case 'hi': return 'hi-IN';
      case 'ta': return 'ta-IN';
      case 'te': return 'te-IN';
      case 'kn': return 'kn-IN';
      case 'ml': return 'ml-IN';
      default: return 'en-US';
    }
  }, [appLang]);

  const speech = useSpeechRecognition({ lang: voiceLang, interimResults: true, continuous: false });
  const tts = useSpeechSynthesis();

  function safeReadArray<T = Record<string, unknown>>(key: string): T[] {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function buildChatContext() {
    const sessionRaw = localStorage.getItem('aihealthassist_session');
    const session = sessionRaw ? JSON.parse(sessionRaw) : null;

    const roleModules: Record<UserRole, string[]> = {
      patient: ['aihealthassist_appointments', 'aihealthassist_prescriptions', 'aihealthassist_health_logs'],
      student: ['aihealthassist_assignments', 'aihealthassist_messages', 'aihealthassist_uploaded_files'],
      doctor: ['aihealthassist_appointments', 'aihealthassist_prescriptions', 'aihealthassist_messages'],
      professor: ['aihealthassist_assignments', 'aihealthassist_queries', 'aihealthassist_materials', 'aihealthassist_schedule'],
    };

    const modules: Record<string, Array<Record<string, unknown>>> = {};
    for (const key of roleModules[role]) {
      modules[key] = safeReadArray(key).slice(0, 20);
    }

    const quickFacts = [
      `activeRole=${role}`,
      `savedMessages=${messages.length}`,
      `timestamp=${new Date().toISOString()}`,
    ];

    return {
      profile: {
        name: session?.name,
        email: session?.email,
        role: session?.role || role,
      },
      quickFacts,
      modules,
    };
  }

  useEffect(() => {
    setMounted(true);
    setAppLang(getLang());
    const history = getChatHistory(role);
    if (history.length === 0) {
      const greeting: ChatMessage = {
        id: 'greeting',
        role: 'assistant',
        content: ROLE_GREETINGS[role],
        timestamp: new Date().toISOString(),
      };
      setMessages([greeting]);
    } else {
      setMessages(history);
    }
  }, [role]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    inputRefValue.current = input;
  }, [input]);

  useEffect(() => {
    // Live-fill the input with interim/final transcript while listening.
    if (!voiceEnabled) return;
    if (!speech.isListening) return;
    const combined = [speech.transcript, speech.interimTranscript].filter(Boolean).join(' ').trim();
    if (combined) setInput(combined);
  }, [speech.transcript, speech.interimTranscript, speech.isListening, voiceEnabled]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  function sanitizeForSpeech(text: string) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/[#*_>\[\]\(\)]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function captureLocation(): Promise<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 18_000, maximumAge: 0 }
      );
    });
  }

  async function runSosDispatch(userSays: string): Promise<{ referenceId: string; mapLink?: string }> {
    const session = getSession();
    const patientPhone =
      session?.userId != null
        ? getAllUsers().find((u) => u.id === session.userId)?.phone?.trim()
        : undefined;
    const coords = await captureLocation();
    const mapLink =
      coords != null ? `https://www.google.com/maps?q=${coords.lat},${coords.lng}` : undefined;

    const contacts = getEmergencyContacts().filter((c) => c.phone.trim());

    let referenceId = `LOCAL-${Date.now().toString(36)}`;
    let resolvedMapLink: string | undefined | null = mapLink;
    let caregiverSmsPayload: EmergencyIncidentRecord['caregiverSms'] = [];
    let trackingPayload: EmergencyIncidentRecord['ambulanceTracking'] = [];
    let emergencyDial = PUBLIC_EMERGENCY;
    let loggedAt = new Date().toISOString();

    const buildOfflineIncident = (): EmergencyIncidentRecord => ({
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      referenceId,
      patientName: session?.name ?? 'Patient',
      patientId: session?.userId,
      message: userSays,
      lat: coords?.lat,
      lng: coords?.lng,
      accuracyM: coords?.accuracy,
      mapLink: resolvedMapLink ?? null,
      emergencyDial,
      createdAt: loggedAt,
      caregiverSms: [
        {
          name: '—',
          phone: '',
          status: 'skipped',
          detail: 'server_unreachable',
        },
      ],
      ambulanceTracking: [
        {
          step: 'dispatcher',
          label: 'Local device log only (API failed)',
          state: 'pending',
          at: loggedAt,
        },
        {
          step: 'caretaker_sms',
          label: 'Caregiver SMS',
          state: 'pending',
          detail: 'Retry when online; check Twilio env on server.',
        },
        {
          step: 'ambulance_unit',
          label: 'Ambulance fleet',
          state: 'pending',
        },
      ],
    });

    try {
      const res = await fetch('/api/emergency-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientName: session?.name ?? 'Patient',
          patientId: session?.userId ?? 'unknown',
          ...(patientPhone ? { patientPhone } : {}),
          message: userSays,
          lat: coords?.lat,
          lng: coords?.lng,
          accuracyM: coords?.accuracy,
          mapLink,
          caregiverCount: contacts.length,
          caregivers: contacts.map((c) => ({ name: c.name, phone: c.phone })),
        }),
      });
      const json = await res.json();
      if (json?.success && json?.data) {
        const d = json.data as {
          referenceId: string;
          mapLink?: string | null;
          ambulanceRequestLoggedAt?: string;
          emergencyDial?: string;
          caregiverSms?: EmergencyIncidentRecord['caregiverSms'];
          ambulanceTracking?: EmergencyIncidentRecord['ambulanceTracking'];
        };
        referenceId = d.referenceId;
        resolvedMapLink = d.mapLink ?? mapLink;
        loggedAt = d.ambulanceRequestLoggedAt ?? loggedAt;
        emergencyDial = d.emergencyDial ?? PUBLIC_EMERGENCY;
        caregiverSmsPayload = Array.isArray(d.caregiverSms) ? d.caregiverSms : [];
        trackingPayload = Array.isArray(d.ambulanceTracking) ? d.ambulanceTracking : [];
        appendEmergencyIncident({
          id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          referenceId,
          patientName: session?.name ?? 'Patient',
          patientId: session?.userId,
          message: userSays,
          lat: coords?.lat,
          lng: coords?.lng,
          accuracyM: coords?.accuracy,
          mapLink: resolvedMapLink ?? null,
          emergencyDial,
          createdAt: loggedAt,
          caregiverSms: caregiverSmsPayload,
          ambulanceTracking: trackingPayload,
        });
      } else {
        appendEmergencyIncident(buildOfflineIncident());
      }
    } catch {
      appendEmergencyIncident(buildOfflineIncident());
    }

    const dial = emergencyDial;
    const outboundMapLink = (resolvedMapLink ?? mapLink) || undefined;

    if (contacts.length > 0) {
      sendEmergencyCaregiverBroadcast({
        patientId: session?.userId ?? 'local-patient',
        patientName: session?.name ?? 'Patient',
        userMessage: userSays,
        referenceId,
        mapLink: outboundMapLink,
        lat: coords?.lat,
        lng: coords?.lng,
        caregivers: contacts.map((c) => ({
          id: c.id,
          name: c.name || 'Contact',
          phone: c.phone,
          email: c.email,
        })),
        emergencyNumber: dial,
      });
    }

    return { referenceId, mapLink: (resolvedMapLink ?? mapLink) || undefined };
  }

  async function sendText(text: string, opts?: { bypassEmergencyPrompt?: boolean }) {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    if (role === 'patient' && !opts?.bypassEmergencyPrompt && detectEmergencyTrigger(trimmed)) {
      setPendingSosText(trimmed);
      setEmergencyModalOpen(true);
      speech.reset();
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const newMessages = [...messagesRef.current, userMsg];
    setMessages(newMessages);
    setInput('');
    setIsTyping(true);

    try {
      // Call real Gemini AI API
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.content,
          userRole: role,
          appLanguage: appLang,
          appContext: buildChatContext(),
          history: newMessages.filter((m) => m.id !== 'greeting').slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const json = await res.json();

      if (json.success && json.data) {
        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: json.data.content,
          timestamp: json.data.timestamp || new Date().toISOString(),
        };
        const updated = [...newMessages, aiMsg];
        setMessages(updated);
        saveChatHistory(role, updated);
        if (json.data.fallback) setAiEnabled(false);
        else setAiEnabled(true);

        if (voiceEnabled && autoSpeak && tts.isSupported) {
          // Requires a user gesture in most browsers; if blocked, user can still click "Speak".
          tts.speak(sanitizeForSpeech(aiMsg.content), { lang: voiceLang, rate: 1 });
        }
      } else {
        throw new Error(json.error || 'Failed to get AI response');
      }
    } catch (error) {
      // Fallback message if API completely fails
      const fallbackMsg: ChatMessage = {
        id: `fallback-${Date.now()}`,
        role: 'assistant',
        content: "I'm having trouble connecting to the AI service right now. Please check your internet connection and try again. If the issue persists, ensure the Gemini API key is correctly configured in the `.env` file.",
        timestamp: new Date().toISOString(),
      };
      const updated = [...newMessages, fallbackMsg];
      setMessages(updated);
      saveChatHistory(role, updated);
      setAiEnabled(false);
    }

    setIsTyping(false);
  }

  async function handleSend() {
    return sendText(input);
  }

  async function handleConfirmSos() {
    if (!pendingSosText) return;
    setSosSending(true);
    try {
      await runSosDispatch(pendingSosText);
      const toSend = pendingSosText;
      setPendingSosText('');
      setEmergencyModalOpen(false);
      await sendText(toSend, { bypassEmergencyPrompt: true });
    } finally {
      setSosSending(false);
      speech.reset();
    }
  }

  function handleDismissSos() {
    setEmergencyModalOpen(false);
    setInput(pendingSosText);
    setPendingSosText('');
    speech.reset();
  }

  useEffect(() => {
    // When speech ends, auto-send the final transcript.
    if (!voiceEnabled) return;
    if (speech.isListening) return;
    if (!speech.transcript.trim()) return;
    // If user typed after voice, don't override.
    if (inputRefValue.current.trim() && inputRefValue.current.trim() !== speech.transcript.trim()) return;
    void sendText(speech.transcript);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.isListening]);

  function handleClear() {
    clearChatHistory(role);
    const greeting: ChatMessage = {
      id: 'greeting',
      role: 'assistant',
      content: ROLE_GREETINGS[role],
      timestamp: new Date().toISOString(),
    };
    setMessages([greeting]);
    setAiEnabled(true);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  if (!mounted) return null;

  function renderAssistantHtml(content: string): string {
    // Convert key clinical sections to card-style blocks.
    const sectionKeys = [
      'Disease',
      'Common Symptoms',
      'Likely Medications',
      "Do / Don't",
      'Emergency Red Flags',
      'Next Step In App',
    ];

    let html = content;
    for (const key of sectionKeys) {
      const rx = new RegExp(`###\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*([\\s\\S]*?)(?=\\n###\\s|$)`, 'g');
      html = html.replace(rx, (_match, body) => {
        const bodyHtml = String(body || '')
          .trim()
          .replace(/^- (.*$)/gm, '<li>$1</li>')
          .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul class="list-disc pl-4 space-y-1">$1</ul>')
          .replace(/<\/ul>\s*<ul class="list-disc pl-4 space-y-1">/g, '')
          .replace(/\n/g, '<br />');
        return `<div class="rounded-xl border border-border bg-background/70 p-3 mb-2"><p class="text-[11px] uppercase tracking-wide text-primary font-semibold mb-1">${key}</p><div class="text-sm">${bodyHtml}</div></div>`;
      });
    }

    return html
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/^### (.*$)/gm, '<h3>$1</h3>')
      .replace(/^- (.*$)/gm, '<li>$1</li>')
      .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
      .replace(/<\/ul>\s*<ul>/g, '')
      .replace(/^(\d+)\. (.*$)/gm, '<li>$2</li>')
      .replace(/`(.*?)`/g, '<code class="bg-background/50 px-1 py-0.5 rounded text-xs">$1</code>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br />');
  }

  const roleInfo = ROLES[role];
  const chatLabel = role === 'patient' ? 'AI Health Chat' : role === 'student' ? 'AI Study Tutor' : role === 'doctor' ? 'AI Clinical Assistant' : 'AI Teaching Assistant';

  return (
    <>
    <div className="flex flex-col h-[calc(100vh-8rem)] lg:h-[calc(100vh-4rem)] bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
        <div className="flex items-center gap-3">
          <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', roleInfo.bgColor)}>
            <Bot className={cn('w-4.5 h-4.5', roleInfo.color)} />
          </div>
          <div>
            <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
              {chatLabel}
              <Sparkles className="w-3.5 h-3.5 text-accent" />
            </h3>
            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
              {aiEnabled ? (
                <>Powered by Gemini + MCP + RAG</>
              ) : (
                <><WifiOff className="w-3 h-3" /> Reconnecting...</>
              )}
            </p>
          </div>
        </div>
        <button
          onClick={handleClear}
          className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition"
          title="Clear chat"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn('flex gap-3', msg.role === 'user' ? 'justify-end' : 'justify-start')}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-primary" />
                </div>
              )}
              <div className="flex flex-col gap-1 max-w-[80%]">
                {msg.role === 'assistant' && voiceEnabled && tts.isSupported && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (tts.isSpeaking) tts.cancel();
                        else tts.speak(sanitizeForSpeech(msg.content), { lang: voiceLang, rate: 1 });
                      }}
                      className="text-[10px] px-2 py-1 rounded-lg border border-border bg-background/70 hover:bg-muted transition text-muted-foreground hover:text-foreground"
                      title={tts.isSpeaking ? 'Stop voice' : 'Speak this reply'}
                    >
                      {tts.isSpeaking ? 'Stop' : 'Speak'}
                    </button>
                  </div>
                )}
                <div
                  className={cn(
                    'rounded-2xl px-4 py-3 text-sm leading-relaxed',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground rounded-br-sm'
                      : 'bg-muted rounded-bl-sm'
                  )}
                >
                  <div
                    className="whitespace-pre-wrap break-words prose prose-sm dark:prose-invert max-w-none [&>p]:mb-2 [&>ul]:mb-2 [&>ol]:mb-2 [&>h3]:font-semibold [&>h3]:mb-1"
                    dangerouslySetInnerHTML={{
                      __html: renderAssistantHtml(msg.content)
                    }}
                  />
                </div>
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-secondary-foreground" />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Typing indicator */}
        {isTyping && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Bot className="w-4 h-4 text-primary" />
            </div>
            <div className="bg-muted rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            <span className="text-[10px] text-muted-foreground">AI is retrieving context and thinking...</span>
          </motion.div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 border-t border-border bg-muted/20">
        {role === 'patient' && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[11px] text-muted-foreground">
            <Siren className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
            <p>
              Words like &quot;emergency&quot;, &quot;SOS&quot;, or &quot;send ambulance&quot; open the SOS wizard: we log your case, optionally share GPS, notify caregivers saved under{' '}
              <Link href="/dashboard/emergency-contacts" className="text-primary font-medium underline underline-offset-2">
                SOS &amp; contacts
              </Link>
              , then continue the AI conversation. Always call{' '}
              <a href={`tel:${PUBLIC_EMERGENCY}`} className="text-primary font-medium">
                emergency ({PUBLIC_EMERGENCY})
              </a>{' '}
              for life-threatening crises.
            </p>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!voiceEnabled) return;
              if (speech.isListening) speech.stop();
              else speech.start();
            }}
            disabled={!voiceEnabled || isTyping || !speech.isSupported}
            aria-label={speech.isListening ? 'Stop voice input' : 'Start voice input'}
            title={
              !speech.isSupported
                ? 'Voice input not supported in this browser'
                : speech.isListening
                  ? 'Stop voice input'
                  : 'Start voice input'
            }
            className={cn(
              'p-3 rounded-xl border border-border bg-background hover:bg-muted transition disabled:opacity-40',
              speech.isListening && 'border-primary/50 bg-primary/5'
            )}
          >
            {speech.isListening ? <MicOff className="w-4.5 h-4.5 text-primary" /> : <Mic className="w-4.5 h-4.5" />}
          </button>

          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask your ${chatLabel.toLowerCase()}...`}
            className="flex-1 px-4 py-3 rounded-xl border border-border bg-background text-sm placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
            disabled={isTyping}
          />

          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            aria-label={voiceEnabled ? 'Disable voice features' : 'Enable voice features'}
            title={voiceEnabled ? 'Disable voice features' : 'Enable voice features'}
            className="p-3 rounded-xl border border-border bg-background hover:bg-muted transition"
          >
            {voiceEnabled ? <Volume2 className="w-4.5 h-4.5" /> : <VolumeX className="w-4.5 h-4.5 text-muted-foreground" />}
          </button>

          {voiceEnabled && tts.isSupported && (
            <button
              type="button"
              onClick={() => setAutoSpeak((v) => !v)}
              aria-label={autoSpeak ? 'Disable auto speak' : 'Enable auto speak'}
              title={autoSpeak ? 'Auto speak: on' : 'Auto speak: off'}
              className={cn(
                'px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted transition text-xs',
                autoSpeak && 'border-primary/40 bg-primary/5'
              )}
            >
              Auto
            </button>
          )}

          <button
            onClick={handleSend}
            disabled={!input.trim() || isTyping}
            aria-label="Send message"
            title="Send message"
            className="p-3 rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition disabled:opacity-40"
          >
            <Send className="w-4.5 h-4.5" />
          </button>
        </div>
        {voiceEnabled && (speech.error || tts.error) && (
          <p className="text-[10px] text-destructive mt-2 text-center">
            {speech.error ? `Voice input error: ${speech.error}` : `Voice output error: ${tts.error}`}
          </p>
        )}
        <p className="text-[10px] text-muted-foreground mt-2 text-center">
          AI responses are for informational purposes only. Always consult a healthcare professional.
        </p>
      </div>
    </div>

      <AnimatePresence>
        {emergencyModalOpen && (
          <motion.div
            key="emergency-shell"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-title"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-xl bg-destructive/15 text-destructive">
                  <Siren className="w-6 h-6" />
                </div>
                <div>
                  <h2 id="emergency-title" className="font-display font-semibold text-base">
                    Emergency detected
                  </h2>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Send SOS log + location (optional) + caregiver messages?
                  </p>
                </div>
              </div>
              <p className="text-sm rounded-lg bg-muted/50 p-3 border border-border mb-4 max-h-28 overflow-y-auto">
                “{pendingSosText}”
              </p>
              <p className="text-[11px] text-muted-foreground mb-4">
                We will record an ambulance-eligible incident on the server (demo), capture GPS if allowed, notify{' '}
                {getEmergencyContacts().filter((c) => c.phone.trim()).length} configured contact(s), then resume the assistant.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-end">
                <button
                  type="button"
                  onClick={handleDismissSos}
                  disabled={sosSending}
                  className="px-4 py-2.5 rounded-xl border border-border text-sm hover:bg-muted transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => window.open(`tel:${PUBLIC_EMERGENCY}`, '_self')}
                  className="px-4 py-2.5 rounded-xl border border-destructive/40 text-destructive text-sm hover:bg-destructive/10"
                >
                  Call {PUBLIC_EMERGENCY}
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmSos()}
                  disabled={sosSending}
                  className="px-4 py-2.5 rounded-xl bg-destructive text-destructive-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {sosSending ? 'Sending SOS…' : 'Send SOS & continue'}
                </button>
              </div>
              <Link
                href="/dashboard/emergency-contacts"
                className="block text-center text-[11px] text-primary underline mt-3"
              >
                Manage emergency contacts
              </Link>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
