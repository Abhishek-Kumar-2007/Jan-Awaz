import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Link2,
  Send,
  LogIn,
} from 'lucide-react';
import CameraCapture from '../components/CameraCapture';
import LocationPicker from '../components/LocationPicker';
import VoiceInputButton from '../components/VoiceInputButton';
import AiAssistantWidget from '../components/AiAssistantWidget';
import { CategoryBadge, SeverityBadge } from '../components/CategoryBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { apiFetch } from '../utils/api';

const CATEGORIES = ['road', 'garbage', 'water', 'electricity', 'sanitation', 'other'];
const SEVERITIES = ['low', 'medium', 'high', 'critical'];

export default function ReportPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [searchParams] = useSearchParams();

  const [detectedAreaName, setDetectedAreaName] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [severity, setSeverity] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (latitude === null || longitude === null) return;
    apiFetch(`/api/areas/locate?lat=${latitude}&lng=${longitude}`)
      .then((d) => {
        setDetectedAreaName(d.area?.name || '');
      })
      .catch(() => {});
  }, [latitude, longitude]);

  const runAnalysis = async (descText = description) => {
    if (!descText.trim()) return;
    setAnalyzing(true);
    try {
      if (user) {
        const res = await apiFetch('/api/complaints/analyze', {
          method: 'POST',
          body: JSON.stringify({
            description: descText,
            language,
            latitude,
            longitude,
            photoName: photoFile?.name || '',
          }),
        });
        setAnalysis(res);
        if (!category) setCategory(res.classification.category);
        if (!severity) setSeverity(res.classification.severity);
      } else {
        const cls = await apiFetch('/api/ai/classify', {
          method: 'POST',
          body: JSON.stringify({
            description: descText,
            language,
            photoName: photoFile?.name || '',
          }),
        });
        setAnalysis({ classification: cls });
        if (!category) setCategory(cls.category);
        if (!severity) setSeverity(cls.severity);
      }
    } catch {
      // ignore preview errors
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (description.trim().length < 8) return undefined;
    const timer = setTimeout(() => {
      runAnalysis(description);
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [description, latitude, longitude, language]);

  const handleVoiceTranscript = (transcript) => {
    const next = description ? `${description.trim()} ${transcript}` : transcript;
    setDescription(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!user || user.role !== 'user') {
      setError('Please sign in with a Citizen account to submit a complaint.');
      return;
    }
    if (!description.trim()) {
      setError('Please describe the problem by text or voice.');
      return;
    }
    if (latitude === null || longitude === null) {
      setError('Please allow GPS auto-detection or select your location on the map.');
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('description', description.trim());
      form.append('original_language', language);
      form.append('latitude', String(latitude));
      form.append('longitude', String(longitude));
      if (category) form.append('category', category);
      if (severity) form.append('severity', severity);
      if (photoFile) form.append('photo', photoFile);

      const res = await apiFetch('/api/complaints', {
        method: 'POST',
        body: form,
      });
      setSubmitResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitResult) {
    const { outcome, complaint, originalComplaint, duplicateSignals, spam } = submitResult;
    return (
      <div className="mx-auto max-w-2xl py-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          {outcome === 'duplicate_linked' ? (
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-sky-100 p-2.5 text-sky-800">
                <Link2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  Linked to Existing Nearby Complaint #{originalComplaint?.id}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Duplicate detection matched an open issue{' '}
                  <strong>{duplicateSignals?.distanceMeters}m away</strong>. Your report increased its{' '}
                  <strong>Reported By</strong> count to{' '}
                  <strong>{originalComplaint?.reported_by_count}</strong> so crews prioritize it faster.
                </p>
              </div>
            </div>
          ) : outcome === 'flagged_for_review' ? (
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-800">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  Sent to Admin Review Queue (#{complaint.id})
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Our verification check flagged this submission (spam score {spam.spamScore}) for manual officer review rather than rejecting it automatically:
                </p>
                <ul className="mt-2 list-disc pl-5 text-xs text-amber-900">
                  {spam.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-800">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  Complaint #{complaint.id} Submitted & Auto-Routed!
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Assigned to <strong>{complaint.department_name}</strong> in{' '}
                  <strong>{complaint.area_name || 'your area'}</strong>.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
            <CategoryBadge category={complaint.category} />
            <SeverityBadge severity={complaint.severity} />
            <span className="text-xs text-slate-600">
              Saved English translation: <em>"{complaint.translated_text}"</em>
            </span>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/my-reports"
              className="rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-800"
            >
              Track My Complaints
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmitResult(null);
                setDescription('');
                setPhotoFile(null);
                setAnalysis(null);
                setCategory('');
                setSeverity('');
              }}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Report Another Issue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/40 bg-white/90 p-4 shadow-sm backdrop-blur-md">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t.reportHeading}</h1>
          <p className="text-sm text-slate-600">
            Takes under 1 minute · Photo, GPS, and voice/text in your language
          </p>
        </div>
      </div>

      {(!user || user.role !== 'user') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>
            {user?.role === 'admin'
              ? 'You are signed in as an Admin. Switch to a Citizen account to submit citizen complaints.'
              : 'Sign in with a Citizen account to submit and track complaints.'}
          </span>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <LogIn className="h-3.5 w-3.5" />
            Citizen Sign In
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <CameraCapture photoFile={photoFile} onPhotoChange={setPhotoFile} />

        <LocationPicker
          latitude={latitude}
          longitude={longitude}
          detectedAreaName={analysis?.detectedArea?.name || detectedAreaName}
          onChange={(lat, lng) => {
            setLatitude(lat);
            setLongitude(lng);
          }}
        />

        {/* Description + Voice */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="issue-desc" className="text-sm font-semibold text-slate-800">
              {t.descLabel}
            </label>
            <VoiceInputButton
              compact
              autoStart={searchParams.get('voice') === '1'}
              onTranscript={handleVoiceTranscript}
            />
          </div>

          <textarea
            id="issue-desc"
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.descPlaceholder}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-sky-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => runAnalysis(description)}
              disabled={analyzing || !description.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyzing ? 'Analyzing...' : t.analyzeBtn}
            </button>

            {analysis?.classification && (
              <span className="text-xs text-slate-500">
                AI confidence: <strong>{Math.round(analysis.classification.confidence * 100)}%</strong>
              </span>
            )}
          </div>

          {analysis?.duplicatePreview?.isDuplicate && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
              <strong>Nearby open issue detected (#{analysis.duplicatePreview.duplicateOfId}):</strong>{' '}
              {analysis.duplicatePreview.signals?.distanceMeters}m away. Submitting will link your report and boost its priority!
            </div>
          )}

          {analysis?.classification?.translatedText && language !== 'en' && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <strong>English Translation for Admins:</strong> {analysis.classification.translatedText}
            </div>
          )}
        </div>

        {/* Category & Severity Confirmation */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-800">
              {t.categoryLabel}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                    category === cat
                      ? 'border-sky-700 bg-sky-50 ring-2 ring-sky-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <CategoryBadge category={cat} />
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {t.severityLabel}
              </label>
              <select
                value={severity || 'medium'}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-sky-600 focus:outline-none"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            {analysis?.suggestedDepartment && (
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <div className="font-semibold text-slate-500">Auto-Routed Department</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {analysis.suggestedDepartment.name}
                </div>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-700 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-sky-800 disabled:opacity-60"
        >
          <Send className="h-5 w-5" />
          {submitting ? 'Submitting...' : t.submitBtn}
        </button>
      </form>

      <AiAssistantWidget
        onApplySuggestion={({ description: draft, category: cat, severity: sev }) => {
          if (draft) setDescription(draft);
          if (cat) setCategory(cat);
          if (sev) setSeverity(sev);
        }}
      />
    </div>
  );
}
