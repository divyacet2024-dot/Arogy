import { useCallback, useMemo, useState } from 'react';

export function useSpeechSynthesis() {
  const isSupported = useMemo(() => typeof window !== 'undefined' && 'speechSynthesis' in window, []);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [isSupported]);

  const speak = useCallback(
    (text: string, opts?: { lang?: string; rate?: number; pitch?: number; volume?: number }) => {
      if (!isSupported) return;
      const trimmed = (text || '').trim();
      if (!trimmed) return;

      try {
        setError(null);
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(trimmed);
        if (opts?.lang) utterance.lang = opts.lang;
        if (typeof opts?.rate === 'number') utterance.rate = opts.rate;
        if (typeof opts?.pitch === 'number') utterance.pitch = opts.pitch;
        if (typeof opts?.volume === 'number') utterance.volume = opts.volume;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => {
          setIsSpeaking(false);
          setError('speech_synthesis_error');
        };
        window.speechSynthesis.speak(utterance);
      } catch (e: any) {
        setIsSpeaking(false);
        setError(e?.message || 'speech_synthesis_error');
      }
    },
    [isSupported]
  );

  return { isSupported, isSpeaking, error, speak, cancel };
}

