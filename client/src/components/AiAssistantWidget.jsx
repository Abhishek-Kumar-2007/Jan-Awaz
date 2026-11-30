import React, { useState } from 'react';
import { Bot, Send, X, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { apiFetch } from '../utils/api';

export default function AiAssistantWidget({ onApplySuggestion = null }) {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);

  const ensureGreeting = () => {
    if (messages.length === 0) {
      setLoading(true);
      apiFetch('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ message: 'hello', language }),
      })
        .then((res) => {
          setMessages([{ role: 'assistant', text: res.reply }]);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  };

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) ensureGreeting();
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ message: text, language }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          suggestedDraft: res.suggestedDraft,
          suggestedCategory: res.suggestedCategory,
          suggestedSeverity: res.suggestedSeverity,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Could not reach AI Assistant right now. Please try again.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed right-4 bottom-4 z-50">
      {!open ? (
        <button
          type="button"
          onClick={handleToggle}
          className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-sky-800"
        >
          <Bot className="h-5 w-5 text-amber-400" />
          <span className="hidden sm:inline">{t.aiAssistantTitle}</span>
        </button>
      ) : (
        <div className="flex h-[26rem] w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96">
          <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span>{t.aiAssistantTitle}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3 text-sm">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-xl px-3 py-2 ${
                    m.role === 'user'
                      ? 'bg-sky-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
                {m.suggestedDraft && onApplySuggestion && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplySuggestion({
                        description: m.suggestedDraft,
                        category: m.suggestedCategory,
                        severity: m.suggestedSeverity,
                      })
                    }
                    className="mt-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Use Draft in Report Form
                  </button>
                )}
              </div>
            ))}
            {loading && <div className="text-xs text-slate-500">Thinking...</div>}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.aiPlaceholder}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-sky-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="rounded-lg bg-sky-700 p-2 text-white hover:bg-sky-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
