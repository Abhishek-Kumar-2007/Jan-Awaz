import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ListFilter,
  AlertOctagon,
  History,
  RefreshCw,
  Sparkles,
  Check,
  X,
  Building2,
  Gauge,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { buildGoogleMapsLink } from '../utils/googleMaps';
import HeatmapView from '../components/HeatmapView';
import { WorkProgressBar, ShareSolvedButton } from '../components/ComplaintProgressAndShare';
import {
  CategoryBadge,
  SeverityBadge,
  StatusBadge,
  CATEGORY_STYLES,
} from '../components/CategoryBadge';

export default function AdminDashboardPage() {
  const [tab, setTab] = useState('analytics'); // analytics | complaints | flagged | logs
  const [analytics, setAnalytics] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [areas, setAreas] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshingPreds, setRefreshingPreds] = useState(false);
  const [focusedLocation, setFocusedLocation] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');

  // Action modal / inline note & progress state
  const [noteById, setNoteById] = useState({});
  const [progressById, setProgressById] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [anRes, compRes, deptRes, areaRes, logRes] = await Promise.all([
        apiFetch('/api/admin/analytics'),
        apiFetch('/api/admin/complaints'),
        apiFetch('/api/departments'),
        apiFetch('/api/areas'),
        apiFetch('/api/admin/logs'),
      ]);
      setAnalytics(anRes);
      setComplaints(compRes.complaints || []);
      setDepartments(deptRes.departments || []);
      setAreas(areaRes.areas || []);
      setLogs(logRes.logs || []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshFilteredComplaints = async (overrides = {}) => {
    const s = overrides.status ?? statusFilter;
    const c = overrides.category ?? categoryFilter;
    const a = overrides.areaId ?? areaFilter;
    const sev = overrides.severity ?? severityFilter;
    const qs = new URLSearchParams({
      status: s,
      category: c,
      areaId: a,
      severity: sev,
    }).toString();
    const res = await apiFetch(`/api/admin/complaints?${qs}`);
    setComplaints(res.complaints || []);
  };

  const handleStatusUpdate = async (id, status) => {
    setBusyId(id);
    try {
      await apiFetch(`/api/admin/complaints/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: noteById[id] || '' }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignDept = async (id, deptId) => {
    setBusyId(id);
    try {
      await apiFetch(`/api/admin/complaints/${id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ department_id: Number(deptId), note: noteById[id] || '' }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleProgressUpdate = async (id, pctValue) => {
    setBusyId(id);
    try {
      await apiFetch(`/api/admin/complaints/${id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({
          progress_percent: Number(pctValue),
          note: noteById[id] || '',
        }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshPredictions = async () => {
    setRefreshingPreds(true);
    try {
      await apiFetch('/api/admin/predictions/refresh', { method: 'POST' });
      const anRes = await apiFetch('/api/admin/analytics');
      setAnalytics(anRes);
    } finally {
      setRefreshingPreds(false);
    }
  };

  if (loading && !analytics) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading Government Priority Dashboard...
      </div>
    );
  }

  const summary = analytics?.summary || {};
  const flaggedList = complaints.filter((c) => c.status === 'flagged_review');
  const maxAreaTotal = Math.max(1, ...(analytics?.areaBreakdown || []).map((a) => a.total || 0));

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/40 bg-white/90 p-4 shadow-sm backdrop-blur-md">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Government Priority & Admin Portal
          </h1>
          <p className="text-sm text-slate-600">
            Analytics, spatial heatmap, AI predictions, complaint routing, and spam review
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('analytics')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === 'analytics' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Priority Analytics
          </button>
          <button
            type="button"
            onClick={() => setTab('complaints')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === 'complaints' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ListFilter className="h-3.5 w-3.5" />
            All Complaints
          </button>
          <button
            type="button"
            onClick={() => setTab('progress')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === 'progress' ? 'bg-indigo-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" />
            Complaint Progress
          </button>
          <button
            type="button"
            onClick={() => setTab('flagged')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === 'flagged' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <AlertOctagon className="h-3.5 w-3.5" />
            Flagged Queue
            {flaggedList.length > 0 && (
              <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] text-white">
                {flaggedList.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === 'logs' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Audit Logs
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Total Tickets</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {summary.total_complaints || 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-blue-600">Submitted</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-700">
            {summary.submitted_count || 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-indigo-600">In Progress</div>
          <div className="mt-1 text-2xl font-extrabold text-indigo-700">
            {summary.in_progress_count || 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-emerald-600">Resolved</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            {summary.resolved_count || 0}
          </div>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-1">
          <div className="text-xs font-semibold text-slate-500">Avg Resolution</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {summary.avg_resolution_hours ?? '—'}h
          </div>
        </div>
      </div>

      {tab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Connected Google Maps & Density Heatmap */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Civic Issue Density Heatmap &amp; Google Maps
                </h2>
                {focusedLocation && (
                  <button
                    type="button"
                    onClick={() => setFocusedLocation(null)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Focused: {focusedLocation.area_name} (Reset)
                  </button>
                )}
              </div>
              <HeatmapView
                points={analytics.heatmapPoints || []}
                focusedLocation={focusedLocation}
              />
            </div>

            {/* Area-wise Count & Category Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Area-Wise Complaint Count & Category Breakdown
                </h2>
                <span className="text-xs text-slate-500">Click any area to focus Google Maps &amp; Heatmap</span>
              </div>
              <div className="space-y-3">
                {analytics.areaBreakdown.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    No area breakdown yet — areas appear automatically as complaints are submitted.
                  </div>
                ) : (
                  analytics.areaBreakdown.map((area) => {
                  const pct = Math.round((area.total / maxAreaTotal) * 100);
                  const isFocused = focusedLocation?.area_name === area.area_name;
                  return (
                    <button
                      key={area.area_id}
                      type="button"
                      onClick={() =>
                        setFocusedLocation({
                          latitude: area.center_lat,
                          longitude: area.center_lng,
                          area_name: area.area_name,
                        })
                      }
                      className={`w-full space-y-1 rounded-xl p-2 text-left transition ${
                        isFocused ? 'bg-sky-50 ring-1 ring-sky-300' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-800">{area.area_name}</span>
                        <span className="text-slate-600">
                          {area.open} open · {area.resolved} solved ({area.total} total)
                        </span>
                      </div>
                      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                        {Object.entries(area.by_category).map(([cat, count]) => {
                          if (!count) return null;
                          const segPct = (count / Math.max(1, area.total)) * pct;
                          return (
                            <div
                              key={cat}
                              title={`${cat}: ${count}`}
                              style={{
                                width: `${segPct}%`,
                                backgroundColor: CATEGORY_STYLES[cat]?.hex || '#64748b',
                              }}
                            />
                          );
                        })}
                      </div>
                    </button>
                  );
                })
                )}
              </div>

              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                {Object.entries(CATEGORY_STYLES).map(([cat, st]) => (
                  <span key={cat} className="inline-flex items-center gap-1 capitalize">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: st.hex }} />
                    {cat}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Resolution Times & Category Trends */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                Average Resolution Time by Area & Department
              </h2>
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    By Area
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {analytics.areaResolutionTimes.length === 0 ? (
                      <div className="col-span-full rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                        No area resolution metrics yet.
                      </div>
                    ) : (
                      analytics.areaResolutionTimes.map((a) => (
                        <div key={a.area_id} className="rounded-xl bg-slate-50 p-2.5 text-xs">
                          <div className="font-bold text-slate-800">{a.area_name}</div>
                          <div className="text-slate-600">
                            {a.avg_hours != null ? `${a.avg_hours} hrs` : 'No data'} ({a.resolved_count})
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    By Department
                  </div>
                  <div className="space-y-1.5">
                    {analytics.departmentResolutionTimes.map((d) => (
                      <div
                        key={d.department_id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-slate-800">{d.department_name}</span>
                        <span className="text-slate-600">
                          {d.active_count} active · {d.resolved_count} solved ·{' '}
                          <strong>{d.avg_hours != null ? `${d.avg_hours}h avg` : '—'}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* AI Predictions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  AI Risk & Demand Predictions
                </h2>
                <button
                  type="button"
                  onClick={handleRefreshPredictions}
                  disabled={refreshingPreds}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshingPreds ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              <div className="space-y-2.5">
                {analytics.predictions.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    No AI predictions yet — forecasts will appear once citizen complaints are submitted.
                  </div>
                ) : (
                  analytics.predictions.map((p) => (
                    <div
                      key={`${p.area_id}-${p.category}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{p.area_name}</span>
                          <CategoryBadge category={p.category} />
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                            p.predicted_level === 'high'
                              ? 'bg-rose-100 text-rose-800'
                              : p.predicted_level === 'elevated'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {p.predicted_level} risk · {Math.round(p.confidence * 100)}%
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">{p.reason}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'complaints' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                refreshFilteredComplaints({ status: e.target.value });
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="flagged_review">Flagged Review</option>
              <option value="rejected">Rejected</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                refreshFilteredComplaints({ category: e.target.value });
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Categories</option>
              <option value="road">Road</option>
              <option value="garbage">Garbage</option>
              <option value="water">Water</option>
              <option value="electricity">Electricity</option>
              <option value="sanitation">Sanitation</option>
              <option value="other">Other</option>
            </select>

            <select
              value={areaFilter}
              onChange={(e) => {
                setAreaFilter(e.target.value);
                refreshFilteredComplaints({ areaId: e.target.value });
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Areas</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value);
                refreshFilteredComplaints({ severity: e.target.value });
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="space-y-3">
            {complaints.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No complaints submitted yet.
              </div>
            ) : (
              complaints.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-400">#{c.id}</span>
                      <CategoryBadge category={c.category} />
                      <SeverityBadge severity={c.severity} />
                      <StatusBadge status={c.status} />
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {c.area_name || 'City'}
                      </span>
                      {c.reported_by_count > 1 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                          {c.reported_by_count} citizens reported
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{c.translated_text}</p>
                    {c.original_language !== 'en' && (
                      <p className="text-xs text-slate-500">
                        Original ({c.original_language.toUpperCase()}): {c.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>
                        Reporter: {c.reporter_name} · {new Date(c.created_at).toLocaleString()}
                      </span>
                      <a
                        href={buildGoogleMapsLink(c.latitude, c.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-sky-700 hover:underline"
                      >
                        View on Google Maps
                      </a>
                    </div>
                  </div>

                  {c.photo_url && (
                    <img
                      src={c.photo_url}
                      alt={`Complaint #${c.id}`}
                      className="h-20 w-28 rounded-xl border border-slate-200 object-cover"
                    />
                  )}
                </div>

                <WorkProgressBar progress={c.progress_percent} status={c.status} compact />

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <div className="inline-flex items-center gap-1.5 text-xs">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <select
                      aria-label={`Assign department for #${c.id}`}
                      value={c.department_id || ''}
                      disabled={busyId === c.id}
                      onChange={(e) => handleAssignDept(c.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-semibold"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    placeholder="Add status note..."
                    value={noteById[c.id] || ''}
                    onChange={(e) =>
                      setNoteById((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleStatusUpdate(c.id, 'in_progress')}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleStatusUpdate(c.id, 'resolved')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleStatusUpdate(c.id, 'rejected')}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      Reject Spam
                    </button>
                    {c.status === 'resolved' && <ShareSolvedButton complaint={c} />}
                  </div>
                </div>
              </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'progress' && (
        <div className="space-y-3">
          {complaints.filter((c) => c.status !== 'rejected').length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No active or solved complaints to track progress yet.
            </div>
          ) : (
            complaints
              .filter((c) => c.status !== 'rejected')
              .map((c) => {
                const draftPct = progressById[c.id] ?? c.progress_percent ?? 0;
                return (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-400">#{c.id}</span>
                        <CategoryBadge category={c.category} />
                        <StatusBadge status={c.status} />
                        <span className="text-xs font-semibold text-slate-600">
                          {c.area_name || 'Local Area'} · {c.department_name || 'Pending'}
                        </span>
                      </div>
                      {c.status === 'resolved' && <ShareSolvedButton complaint={c} />}
                    </div>

                    <p className="text-sm font-semibold text-slate-900">{c.translated_text}</p>

                    <WorkProgressBar progress={draftPct} status={c.status} />

                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={`Progress slider for #${c.id}`}
                        value={draftPct}
                        onChange={(e) =>
                          setProgressById((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                        }
                        className="w-36 accent-indigo-600"
                      />
                      <span className="w-10 text-xs font-extrabold text-slate-800">{draftPct}%</span>

                      {[25, 50, 75, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleProgressUpdate(c.id, preset)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                            preset === 100
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {preset === 100 ? '100% Solved' : `${preset}%`}
                        </button>
                      ))}

                      <input
                        type="text"
                        placeholder="Work progress note..."
                        value={noteById[c.id] || ''}
                        onChange={(e) =>
                          setNoteById((prev) => ({ ...prev, [c.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[150px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      />

                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleProgressUpdate(c.id, draftPct)}
                        className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Save Progress
                      </button>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {tab === 'flagged' && (
        <div className="space-y-3">
          {flaggedList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No flagged complaints in the review queue right now.
            </div>
          ) : (
            flaggedList.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-amber-300 bg-amber-50/50 p-4 shadow-xs space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">#{c.id}</span>
                    <CategoryBadge category={c.category} />
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                      Spam Score: {c.spam_score}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">{c.area_name}</span>
                </div>

                <p className="text-sm font-medium text-slate-900">{c.description}</p>
                <ul className="list-disc pl-5 text-xs text-amber-900">
                  {(c.spam_reasons || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => handleStatusUpdate(c.id, 'submitted')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve as Valid
                  </button>
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => handleStatusUpdate(c.id, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Confirm Spam & Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'logs' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">No admin actions logged yet.</div>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{l.action}</span>{' '}
                    <span className="text-slate-600">
                      ({l.target_type} #{l.target_id || '—'})
                    </span>{' '}
                    by <span className="font-semibold text-sky-800">{l.admin_email}</span>
                    <div className="text-slate-500">{l.details}</div>
                  </div>
                  <div className="text-slate-400">{new Date(l.created_at).toLocaleString()}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
