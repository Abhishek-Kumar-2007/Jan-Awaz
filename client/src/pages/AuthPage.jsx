import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { User, Shield, AlertCircle } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const [portal, setPortal] = useState(searchParams.get('portal') === 'admin' ? 'admin' : 'user');
  const [mode, setMode] = useState('login'); // 'login' | 'register' (citizen only)
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { user, loginSession } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin' : '/', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      let endpoint = '/api/auth/login';
      let payload = { email, password };

      if (portal === 'user' && mode === 'register') {
        endpoint = '/api/auth/register';
        payload = { name, email, phone, password, language };
      } else if (portal === 'admin') {
        endpoint = '/api/auth/admin/login';
      }

      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      loginSession(data.token, data.user);
      navigate(data.user.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const isCitizenRegister = portal === 'user' && mode === 'register';

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="mb-5 flex flex-col items-center text-center">
        <img
          src="/icons/logo.png?v=3"
          alt="JanAwaz logo"
          className="mb-2 h-24 w-24 object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
        />
        <div className="text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
          JanAwaz
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl backdrop-blur-md">
        {/* Portal Switcher */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => {
              setPortal('user');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-3 text-sm font-bold transition ${
              portal === 'user'
                ? 'border-b-2 border-sky-700 bg-white text-sky-800'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-4 w-4" />
            Citizen Portal
          </button>
          <button
            type="button"
            onClick={() => {
              setPortal('admin');
              setMode('login');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-3 text-sm font-bold transition ${
              portal === 'admin'
                ? 'border-b-2 border-amber-600 bg-white text-amber-800'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="h-4 w-4" />
            Admin Portal
          </button>
        </div>

        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-lg font-extrabold text-slate-900">
              {portal === 'admin'
                ? 'Government Admin Login'
                : isCitizenRegister
                ? 'Create Citizen Account'
                : 'Citizen Sign In'}
            </h1>
            {portal === 'user' && (
              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === 'login' ? 'register' : 'login'));
                  setError('');
                }}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                {mode === 'login' ? 'Create account' : 'Have an account? Sign in'}
              </button>
            )}
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {isCitizenRegister && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {portal === 'admin' ? 'Admin Email' : 'Email Address'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={portal === 'admin' ? 'rahulkr191975@gmail.com' : 'you@example.com'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none"
              />
            </div>

            {isCitizenRegister && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phone (Optional, for SMS updates)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91-98XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full rounded-xl py-2.5 text-sm font-bold text-white transition disabled:opacity-60 ${
                portal === 'admin'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-sky-700 hover:bg-sky-800'
              }`}
            >
              {submitting
                ? 'Please wait...'
                : isCitizenRegister
                ? 'Register & Continue'
                : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
