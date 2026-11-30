import React, { useState } from 'react';
import { Share2, Check, Copy, Mail, MessageCircle, CheckCircle2 } from 'lucide-react';

function getProgressStage(percent, status) {
  if (status === 'rejected') return { label: 'Rejected', color: 'bg-rose-500' };
  if (status === 'flagged_review') return { label: 'Under Review', color: 'bg-amber-500' };
  if (percent >= 100 || status === 'resolved') return { label: 'Solved (100%)', color: 'bg-emerald-500' };
  if (percent >= 75) return { label: 'Final Inspection', color: 'bg-sky-600' };
  if (percent >= 40) return { label: 'Work Underway', color: 'bg-indigo-600' };
  if (percent > 0) return { label: 'Crew Assigned / Started', color: 'bg-sky-500' };
  return { label: 'Queued', color: 'bg-slate-400' };
}

export function WorkProgressBar({ progress = 0, status = 'submitted', compact = false }) {
  const pct =
    status === 'resolved'
      ? 100
      : Math.max(0, Math.min(100, Number(progress || 0)));
  const stage = getProgressStage(pct, status);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="text-slate-600">
          Work Progress: <strong className="text-slate-900">{stage.label}</strong>
        </span>
        <span className="font-extrabold text-slate-900">{pct}%</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${stage.color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {!compact && (
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>0% Queued</span>
          <span>25% Inspected</span>
          <span>50% Working</span>
          <span>75% Finishing</span>
          <span>100% Solved</span>
        </div>
      )}
    </div>
  );
}

export function ShareSolvedButton({ complaint }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareText = [
    `Civic Issue #${complaint.id} Solved on JanAwaz!`,
    `Category: ${String(complaint.category || '').toUpperCase()}`,
    `Area: ${complaint.area_name || 'Local Area'}`,
    `Department: ${complaint.department_name || 'Municipal Department'}`,
    `Status: 100% Resolved (${complaint.translated_text || complaint.description})`,
  ].join('\n');

  const handleNativeOrToggle = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `JanAwaz Issue #${complaint.id} Solved!`,
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fall through to inline share options if dismissed or unsupported
      }
    }
    setOpen((v) => !v);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={handleNativeOrToggle}
        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
      >
        <Share2 className="h-3.5 w-3.5" />
        Share Solved
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-emerald-200 bg-white p-3 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Share Solved Achievement
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-slate-600"
            >
              Close
            </button>
          </div>

          <p className="rounded-lg bg-slate-50 p-2 text-[11px] whitespace-pre-line text-slate-700">
            {shareText}
          </p>

          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-slate-800 hover:bg-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-50 px-2 py-1.5 text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent(`JanAwaz Issue #${complaint.id} Solved!`)}&body=${encodeURIComponent(shareText)}`}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-50 px-2 py-1.5 text-sky-800 hover:bg-sky-100"
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
