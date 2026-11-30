import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Mic,
  Globe,
  Bell,
  Shield,
  LogOut,
  LogIn,
  Menu,
  X,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiFetch } from '../utils/api';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { language, setLanguage, languages, t } = useLanguage();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [emails, setEmails] = useState([]);
  const [showEmails, setShowEmails] = useState(false);

  useEffect(() => {
    if (user?.role === 'user') {
      apiFetch('/api/complaints/notifications')
        .then((res) => setNotifications(res.notifications || []))
        .catch(() => {});
    } else {
      setNotifications([]);
    }
    if (user) {
      apiFetch('/api/auth/emails')
        .then((res) => setEmails(res.emails || []))
        .catch(() => {});
    } else {
      setEmails([]);
    }
  }, [user]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = async (id) => {
    try {
      await apiFetch(`/api/complaints/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    } catch {
      // ignore
    }
  };

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive ? 'bg-white/20 text-white' : 'text-white/85 hover:bg-white/15 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-slate-950/35 text-white backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Link
            to={user?.role === 'admin' ? '/admin' : '/'}
            className="flex items-center gap-2 font-bold text-white"
          >
            <img
              src="/icons/logo.png?v=3"
              alt="JanAwaz logo"
              className="h-10 w-10 shrink-0 object-contain drop-shadow"
            />
            <div className="leading-tight">
              <div className="text-base font-extrabold tracking-tight">{t.brand}</div>
            </div>
          </Link>

          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {user?.role !== 'admin' && (
              <>
                <NavLink to="/" className={navLinkClass}>
                  {t.navHome}
                </NavLink>
                <NavLink to="/report" className={navLinkClass}>
                  {t.navReport}
                </NavLink>
              </>
            )}
            {user?.role === 'user' && (
              <NavLink to="/my-reports" className={navLinkClass}>
                {t.navTrack}
              </NavLink>
            )}
            <NavLink to="/leaderboard" className={navLinkClass}>
              {t.navLeaderboard}
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navLinkClass}>
                <span className="inline-flex items-center gap-1">
                  <Shield className="h-3.5 w-3.5 text-amber-600" />
                  {t.navAdmin}
                </span>
              </NavLink>
            )}
          </nav>
        </div>

        {/* Always-visible Language Switcher & Citizen Microphone Button */}
        <div className="flex items-center gap-2">
          {user?.role !== 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/report?voice=1')}
              title={t.voiceBtn}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-amber-400"
            >
              <Mic className="h-4 w-4" />
              <span className="hidden sm:inline">{t.voiceBtn}</span>
            </button>
          )}

          <div className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1">
            <Globe className="h-3.5 w-3.5 text-white/80" />
            <select
              aria-label="Language switcher"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-none"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code} className="bg-slate-900 text-white">
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {user && (
            <div className="relative">
              <button
                type="button"
                aria-label="Sent Email Messages"
                title={`Email updates sent to ${user.email}`}
                onClick={() => {
                  const next = !showEmails;
                  setShowEmails(next);
                  setShowNotifs(false);
                  if (next) {
                    apiFetch('/api/auth/emails')
                      .then((res) => setEmails(res.emails || []))
                      .catch(() => {});
                  }
                }}
                className="relative rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
              >
                <Mail className="h-4 w-4" />
              </button>
              {showEmails && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-xs font-bold text-slate-700">
                    <span>Emails to {user.email}</span>
                    <button
                      type="button"
                      onClick={() => setShowEmails(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto">
                    {emails.length === 0 ? (
                      <p className="px-2 py-3 text-xs text-slate-500">No email messages yet.</p>
                    ) : (
                      emails.map((em) => (
                        <div key={em.id} className="rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
                          <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                            <span className="truncate">{em.subject}</span>
                            <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                              {em.delivery_mode === 'smtp' ? 'Gmail Sent' : 'Logged'}
                            </span>
                          </div>
                          <div className="mt-1 whitespace-pre-line text-[11px] text-slate-600">
                            {em.body_text}
                          </div>
                          <div className="mt-1 text-[10px] text-slate-400">
                            {new Date(em.created_at).toLocaleString()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {user?.role === 'user' && (
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setShowNotifs((v) => !v)}
                className="relative rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-xs font-bold text-slate-700">
                    <span>Notifications</span>
                    <button
                      type="button"
                      onClick={() => setShowNotifs(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-2 py-3 text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => markRead(n.id)}
                          className={`w-full rounded-lg p-2 text-left text-xs transition ${
                            n.is_read ? 'bg-slate-50 text-slate-600' : 'bg-sky-50 font-medium text-sky-900'
                          }`}
                        >
                          <div>{n.message}</div>
                          <div className="mt-1 text-[10px] text-slate-400">
                            {new Date(n.created_at).toLocaleString()}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white">
                {user.name} {user.role === 'admin' ? '(Admin)' : ''}
                {user.google_email_verified && (
                  <span className="rounded-full bg-emerald-500/80 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    Google
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.navLogout}
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="hidden items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 sm:inline-flex"
            >
              <LogIn className="h-3.5 w-3.5" />
              {t.navLogin}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg p-1.5 text-white hover:bg-white/15 md:hidden"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="bg-slate-950/80 px-4 py-3 backdrop-blur-md md:hidden">
          <div className="flex flex-col gap-1.5">
            {user?.role !== 'admin' && (
              <>
                <NavLink to="/" onClick={() => setMobileOpen(false)} className={navLinkClass}>
                  {t.navHome}
                </NavLink>
                <NavLink to="/report" onClick={() => setMobileOpen(false)} className={navLinkClass}>
                  {t.navReport}
                </NavLink>
              </>
            )}
            {user?.role === 'user' && (
              <NavLink to="/my-reports" onClick={() => setMobileOpen(false)} className={navLinkClass}>
                {t.navTrack}
              </NavLink>
            )}
            <NavLink to="/leaderboard" onClick={() => setMobileOpen(false)} className={navLinkClass}>
              {t.navLeaderboard}
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={navLinkClass}>
                {t.navAdmin}
              </NavLink>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                  navigate('/');
                }}
                className="mt-1 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm font-semibold text-rose-700"
              >
                {t.navLogout} ({user.name})
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="mt-1 rounded-lg bg-slate-900 px-3 py-2 text-center text-sm font-semibold text-white"
              >
                {t.navLogin}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
