import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function VoiceInputButton({ onTranscript, autoStart = false, compact = false }) {
  const { langMeta } = useLanguage();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);

  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListening(false);
  };

  const startListening = () => {
    setError('');
    if (!SpeechRecognition) {
      setError('Speech-to-text requires Chrome/Edge/Safari with microphone permission.');
      return;
    }
    try {
      const rec = new SpeechRecognition();
      rec.lang = langMeta.speechLocale;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => setListening(true);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript && onTranscript) {
          onTranscript(transcript);
        }
      };
      rec.onerror = (event) => {
        setError(
          event.error === 'not-allowed'
            ? 'Microphone permission denied.'
            : `Voice recognition error (${event.error}).`
        );
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setError('Could not start microphone.');
      setListening(false);
    }
  };

  useEffect(() => {
    if (autoStart && SpeechRecognition) {
      startListening();
    }
    return () => stopListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={listening ? stopListening : startListening}
        className={`inline-flex items-center gap-2 rounded-lg font-medium transition ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'
        } ${
          listening
            ? 'bg-rose-600 text-white shadow-sm animate-pulse'
            : 'bg-sky-600 text-white hover:bg-sky-700'
        }`}
      >
        {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        <span>{listening ? `Listening (${langMeta.label})...` : `Speak (${langMeta.label})`}</span>
      </button>
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </div>
  );
}
