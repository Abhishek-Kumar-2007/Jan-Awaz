import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Mic,
  Sparkles,
  Trophy,
  ClipboardList,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Bot,
  Languages,
  CheckCircle2,
  Clock,
  Layers,
  MailCheck,
  ExternalLink,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { CATEGORY_STYLES, CategoryBadge, StatusBadge } from '../components/CategoryBadge';
import { WorkProgressBar, ShareSolvedButton } from '../components/ComplaintProgressAndShare';
import { apiFetch } from '../utils/api';
import { buildGoogleMapsLink } from '../utils/googleMaps';

const CATEGORY_HINTS = {
  road: 'Potholes, footpaths, manholes',
  garbage: 'Overflowing bins, waste piles',
  water: 'Pipe leaks, waterlogging, supply',
  electricity: 'Streetlights, exposed wires',
  sanitation: 'Blocked drains, public toilets',
  other: 'Parks, trees, civic hazards',
};

export default function HomePage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [leaders, setLeaders] = useState([]);
  const [myComplaints, setMyComplaints] = useState([]);

  useEffect(() => {
    apiFetch('/api/leaderboard')
      .then((d) => setLeaders(d.leaderboard || []))
      .catch(() => {});

    if (user?.role === 'user') {
      apiFetch('/api/complaints/my')
        .then((d) => setMyComplaints(d.complaints || []))
        .catch(() => {});
    }
  }, [user]);

  const totalSolved = leaders.reduce((sum, a) => sum + (a.solved_count || 0), 0);
  const myResolved = myComplaints.filter(
    (c) => (c.original_status || c.status) === 'resolved'
  ).length;
  const myOpen = myComplaints.filter((c) => {
    const st = c.original_status || c.status;
    return st === 'submitted' || st === 'in_progress' || st === 'flagged_review';
  }).length;

  const quickActions = [
    {
      to: '/report',
      label: 'Photo Report',
      sub: 'Open camera & snap',
      Icon: Camera,
      color: 'bg-amber-100 text-amber-800 group-hover:bg-amber-200',
    },
    {
      to: '/report?voice=1',
      label: t.voiceBtn,
      sub: 'Speak in your language',
      Icon: Mic,
      color: 'bg-sky-100 text-sky-800 group-hover:bg-sky-200',
    },
    {
      to: '/report',
      label: 'Google Maps Pin',
      sub: 'Auto GPS or pick spot',
      Icon: MapPin,
      color: 'bg-rose-100 text-rose-700 group-hover:bg-rose-200',
    },
    {
      to: '/my-reports',
      label: t.navTrack,
      sub: 'Live status timeline',
      Icon: ClipboardList,
      color: 'bg-indigo-100 text-indigo-800 group-hover:bg-indigo-200',
    },
    {
      to: '/leaderboard',
      label: t.navLeaderboard,
      sub: 'Top solving wards',
      Icon: Trophy,
      color: 'bg-emerald-100 text-emerald-800 group-hover:bg-emerald-200',
    },
    {
      to: '/report',
      label: 'AI Auto-Route',
      sub: 'Smart department match',
      Icon: Bot,
      color: 'bg-purple-100 text-purple-800 group-hover:bg-purple-200',
    },
  ];

  return (
    <div className="space-y-10 pb-14 text-white">
      {/* Section 1: Hero & Personal Impact Summary */}
      <section className="py-4 sm:py-6">
        <div className="grid items-center gap-8 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/35 px-3 py-1 text-xs font-semibold text-amber-300 backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Powered · Google Maps · Multilingual PWA
              </span>
              {user && (
                <span className="rounded-full bg-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-100 backdrop-blur-sm">
                  Welcome, {user.name}
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)] sm:text-5xl">
              {t.heroTitle}
            </h1>
            <p className="max-w-2xl text-base text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] sm:text-lg">
              {t.heroSubtitle}
            </p>

            {/* Primary Icon Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/report"
                className="inline-flex items-center gap-3 rounded-2xl bg-amber-400 px-7 py-4 text-lg font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.99]"
              >
                <Camera className="h-6 w-6" />
                {t.bigReportBtn}
                <ArrowRight className="h-5 w-5" />
              </Link>

              <Link
                to="/report?voice=1"
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-950/45 px-5 py-4 text-sm font-bold text-amber-200 backdrop-blur-sm transition hover:bg-slate-950/65"
              >
                <Mic className="h-5 w-5" />
                {t.voiceBtn}
              </Link>

              <Link
                to="/my-reports"
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-950/45 px-5 py-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-slate-950/65"
              >
                <ClipboardList className="h-4 w-4" />
                {t.trackBtn}
              </Link>
            </div>
          </div>

          {/* Right Live Stat Pills */}
          <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-1">
            <div className="rounded-2xl bg-slate-950/40 p-4 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-sky-200">
                <span>Your Open</span>
                <Clock className="h-4 w-4 text-amber-300" />
              </div>
              <div className="mt-1 text-2xl font-extrabold">{myOpen}</div>
            </div>
            <div className="rounded-2xl bg-slate-950/40 p-4 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-sky-200">
                <span>Your Solved</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              </div>
              <div className="mt-1 text-2xl font-extrabold">{myResolved}</div>
            </div>
            <div className="rounded-2xl bg-slate-950/40 p-4 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-sky-200">
                <span>City Solved</span>
                <Trophy className="h-4 w-4 text-amber-300" />
              </div>
              <div className="mt-1 text-2xl font-extrabold">{totalSolved}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Quick Action Icon Buttons */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
            Quick Actions
          </h2>
          <span className="text-xs font-medium text-white/85 drop-shadow">Tap any tool to get started</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {quickActions.map((item) => {
            const Icon = item.Icon;
            return (
              <Link
                key={item.label}
                to={item.to}
                className="group flex flex-col items-start gap-2.5 rounded-2xl bg-slate-950/40 p-4 text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-slate-950/60"
              >
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${item.color}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-white">{item.label}</div>
                  <div className="text-[11px] text-white/75">{item.sub}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Section 3: Report by Category */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
            Report by Category
          </h2>
          <Link to="/report" className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 drop-shadow hover:underline">
            Open Full Form <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Object.entries(CATEGORY_STYLES).map(([cat, style]) => {
            const Icon = style.Icon;
            return (
              <Link
                key={cat}
                to={`/report?category=${cat}`}
                className="group flex flex-col justify-between gap-2 rounded-2xl bg-slate-950/40 p-4 text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-slate-950/60"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
                    style={{ backgroundColor: style.hex }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <ArrowRight className="h-4 w-4 text-white/70 transition group-hover:translate-x-0.5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-white">{t.categories[cat]}</div>
                  <div className="text-[11px] text-white/75">{CATEGORY_HINTS[cat]}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Section 4: My Recent Reports */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
            <ClipboardList className="h-5 w-5 text-amber-300" />
            My Recent Complaints
          </h2>
          <Link
            to="/my-reports"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-950/45 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-slate-950/65"
          >
            View All ({myComplaints.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {myComplaints.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-950/40 p-5 backdrop-blur-sm">
            <div className="space-y-1">
              <div className="text-sm font-bold text-white">No complaints submitted yet</div>
              <p className="text-xs text-white/80">
                Spot a pothole, broken streetlight, garbage pile, or water leak? Report it in under 1 minute.
              </p>
            </div>
            <Link
              to="/report"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              <Camera className="h-4 w-4" />
              {t.bigReportBtn}
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {myComplaints.slice(0, 3).map((c) => {
              const effectiveStatus = c.original_status || c.status;
              const effectiveProgress = c.original_progress_percent ?? c.progress_percent ?? 0;
              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between space-y-2.5 rounded-2xl bg-slate-950/45 p-4 text-white backdrop-blur-sm"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <CategoryBadge category={c.category} />
                      <StatusBadge status={effectiveStatus} />
                    </div>
                    <p className="line-clamp-2 text-xs font-medium text-white/90">{c.description}</p>
                    <div className="rounded-lg bg-white/90 p-2 text-slate-900">
                      <WorkProgressBar progress={effectiveProgress} status={effectiveStatus} compact />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 text-[11px] text-white/75">
                    <span>#{c.id} · {c.area_name || 'City'}</span>
                    <div className="flex items-center gap-2">
                      {effectiveStatus === 'resolved' && <ShareSolvedButton complaint={c} />}
                      <a
                        href={buildGoogleMapsLink(c.latitude, c.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline"
                      >
                        Map <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 5: How JanAwaz Works */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
          How It Works
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-950/40 p-5 backdrop-blur-sm">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/30 text-sky-200">
              <Camera className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-white">{t.step1Title}</h3>
            <p className="mt-1 text-sm text-white/80">{t.step1Desc}</p>
          </div>
          <div className="rounded-2xl bg-slate-950/40 p-5 backdrop-blur-sm">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/30 text-amber-200">
              <Mic className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-white">{t.step2Title}</h3>
            <p className="mt-1 text-sm text-white/80">{t.step2Desc}</p>
          </div>
          <div className="rounded-2xl bg-slate-950/40 p-5 backdrop-blur-sm">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/30 text-emerald-200">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-white">{t.step3Title}</h3>
            <p className="mt-1 text-sm text-white/80">{t.step3Desc}</p>
          </div>
        </div>
      </section>

      {/* Section 6: Area Leaderboard & Citizen Protections */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
              <Trophy className="h-5 w-5 text-amber-400" />
              Area Leaderboard ({totalSolved} Solved)
            </h3>
            <Link
              to="/leaderboard"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-950/45 px-2.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-sm hover:bg-slate-950/65"
            >
              Full Rankings <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-2">
            {leaders.length === 0 ? (
              <div className="rounded-2xl bg-slate-950/40 p-4 text-center text-xs text-white/80 backdrop-blur-sm">
                No area rankings yet — rankings appear once complaints are reported and solved.
              </div>
            ) : (
              leaders.slice(0, 4).map((item) => (
                <div
                  key={item.area_name}
                  className="flex items-center justify-between rounded-xl bg-slate-950/40 px-3.5 py-2.5 text-sm backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/25 text-xs font-bold text-amber-200">
                      #{item.rank}
                    </span>
                    <span className="font-semibold text-white">{item.area_name}</span>
                  </div>
                  <span className="font-bold text-emerald-300">{item.solved_count} solved</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/45 px-3 py-1 text-xs font-bold text-emerald-200 backdrop-blur-sm">
            <ShieldCheck className="h-4 w-4" />
            Smart Civic Guarantees
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-2xl bg-slate-950/40 p-3 backdrop-blur-sm">
              <Languages className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <div className="text-xs">
                <div className="font-bold text-white">5 Languages + Voice</div>
                <div className="text-white/80">Auto-translated for department officers.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl bg-slate-950/40 p-3 backdrop-blur-sm">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="text-xs">
                <div className="font-bold text-white">Duplicate Grouping</div>
                <div className="text-white/80">Nearby reports boost issue priority.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl bg-slate-950/40 p-3 backdrop-blur-sm">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <div className="text-xs">
                <div className="font-bold text-white">Email &amp; In-App Alerts</div>
                <div className="text-white/80">Get notified on every status update.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl bg-slate-950/40 p-3 backdrop-blur-sm">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-purple-300" />
              <div className="text-xs">
                <div className="font-bold text-white">Privacy Protected</div>
                <div className="text-white/80">Leaderboards never show personal info.</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
