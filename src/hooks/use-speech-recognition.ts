import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Narrow browser speech API surface — avoids relying on ambient `SpeechRecognition` lib types. */
type BrowserSpeechRecognitionResult = {
  isFinal: boolean;
  0?: { transcript?: string };
};

type BrowserSpeechRecognitionResultList = {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
};

type BrowserSpeechRecognitionEvent = {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
};

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  onend: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  onerror: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionEvent) => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export type SpeechRecognitionState = {
  isSupported: boolean;
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  error: string | null;
};

export function useSpeechRecognition(options?: {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
}) {
  const ctor = useMemo(() => getSpeechRecognitionCtor(), []);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const [state, setState] = useState<SpeechRecognitionState>({
    isSupported: Boolean(ctor),
    isListening: false,
    transcript: '',
    interimTranscript: '',
    error: null,
  });

  const lang = options?.lang || 'en-US';
  const continuous = options?.continuous ?? false;
  const interimResults = options?.interimResults ?? true;

  useEffect(() => {
    if (!ctor) return;

    const recognition = new ctor();
    recognition.lang = lang;
    recognition.continuous = continuous;
    recognition.interimResults = interimResults;

    recognition.onstart = () => {
      setState((s) => ({ ...s, isListening: true, error: null }));
    };
    recognition.onend = () => {
      setState((s) => ({ ...s, isListening: false, interimTranscript: '' }));
    };
    recognition.onerror = (event: any) => {
      const message = event?.error ? String(event.error) : 'speech_recognition_error';
      setState((s) => ({ ...s, error: message, isListening: false }));
    };
    recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let finalText = '';
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript || '';
        if (result.isFinal) finalText += text;
        else interimText += text;
      }
      setState((s) => ({
        ...s,
        transcript: (s.transcript + finalText).trim(),
        interimTranscript: interimText.trim(),
      }));
    };

    recognitionRef.current = recognition;
    return () => {
      try {
        recognition.onstart = null;
        recognition.onend = null;
        recognition.onerror = null;
        recognition.onresult = null;
        recognition.stop();
      } catch {}
      recognitionRef.current = null;
    };
  }, [ctor, lang, continuous, interimResults]);

  const start = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    setState((s) => ({ ...s, error: null, transcript: '', interimTranscript: '' }));
    try {
      rec.start();
    } catch (e: any) {
      setState((s) => ({ ...s, error: e?.message || 'failed_to_start' }));
    }
  }, []);

  const stop = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.stop();
    } catch {}
  }, []);

  const reset = useCallback(() => {
    setState((s) => ({ ...s, transcript: '', interimTranscript: '', error: null }));
  }, []);

  return { ...state, start, stop, reset };
}

