import React from 'react';
import {
  Construction,
  Trash2,
  Droplets,
  Zap,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const CATEGORY_STYLES = {
  road: {
    bg: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    hex: '#f59e0b',
    Icon: Construction,
  },
  garbage: {
    bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    hex: '#10b981',
    Icon: Trash2,
  },
  water: {
    bg: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    hex: '#0ea5e9',
    Icon: Droplets,
  },
  electricity: {
    bg: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    dot: 'bg-yellow-500',
    hex: '#eab308',
    Icon: Zap,
  },
  sanitation: {
    bg: 'bg-purple-50 text-purple-800 border-purple-200',
    dot: 'bg-purple-500',
    hex: '#a855f7',
    Icon: Sparkles,
  },
  other: {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
    hex: '#64748b',
    Icon: AlertCircle,
  },
};

export function CategoryBadge({ category }) {
  const { t } = useLanguage();
  const style = CATEGORY_STYLES[category] || CATEGORY_STYLES.other;
  const Icon = style.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.bg}`}>
      <Icon className="h-3.5 w-3.5" />
      {t.categories[category] || category}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const styles = {
    critical: 'bg-rose-100 text-rose-800 border-rose-300',
    high: 'bg-orange-100 text-orange-800 border-orange-300',
    medium: 'bg-blue-100 text-blue-800 border-blue-200',
    low: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${styles[severity] || styles.medium}`}>
      {severity}
    </span>
  );
}

export function StatusBadge({ status }) {
  const { t } = useLanguage();
  const styles = {
    submitted: 'bg-blue-50 text-blue-700 border-blue-200',
    flagged_review: 'bg-amber-100 text-amber-900 border-amber-300',
    in_progress: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    resolved: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    rejected: 'bg-rose-100 text-rose-800 border-rose-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status] || styles.submitted}`}>
      {t.statuses[status] || status}
    </span>
  );
}
