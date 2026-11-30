import React, { useEffect, useState } from 'react';
import { Trophy, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useLanguage } from '../context/LanguageContext';

export default function LeaderboardPage() {
  const { t } = useLanguage();
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/leaderboard')
      .then((d) => setLeaderboard(d.leaderboard || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const maxSolved = Math.max(1, ...leaderboard.map((a) => a.solved_count || 0));

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-12">
      <div className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 p-6 text-slate-950 shadow-sm">
        <div className="flex items-center gap-3">
          <Trophy className="h-8 w-8" />
          <div>
            <h1 className="text-2xl font-extrabold">{t.leaderboardTitle}</h1>
            <p className="text-sm font-medium text-slate-900/80">
              Encouraging faster civic resolution across neighborhoods
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
        <span>{t.leaderboardPrivacy}</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading leaderboard...</div>
        ) : leaderboard.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No area rankings yet — rankings will appear once complaints are reported and solved.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {leaderboard.map((row) => {
              const pct = Math.round(((row.solved_count || 0) / maxSolved) * 100);
              const badgeColor =
                row.rank === 1
                  ? 'bg-amber-400 text-slate-950'
                  : row.rank === 2
                  ? 'bg-slate-300 text-slate-900'
                  : row.rank === 3
                  ? 'bg-orange-300 text-slate-950'
                  : 'bg-slate-100 text-slate-700';
              return (
                <div key={row.area_name} className="flex items-center gap-4 px-5 py-4">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${badgeColor}`}
                  >
                    #{row.rank}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-bold text-slate-900">{row.area_name}</span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        {row.solved_count} {t.solved}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
