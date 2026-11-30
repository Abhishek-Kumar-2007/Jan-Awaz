import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, Building2, Link2, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { buildGoogleMapsLink } from '../utils/googleMaps';
import { CategoryBadge, SeverityBadge, StatusBadge } from '../components/CategoryBadge';
import { WorkProgressBar, ShareSolvedButton } from '../components/ComplaintProgressAndShare';
import AiAssistantWidget from '../components/AiAssistantWidget';

export default function TrackComplaintsPage() {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [updatesMap, setUpdatesMap] = useState({});

  useEffect(() => {
    apiFetch('/api/complaints/my')
      .then((d) => setComplaints(d.complaints || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggleDetails = async (c) => {
    const id = c.id;
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (!updatesMap[id]) {
      try {
        const res = await apiFetch(`/api/complaints/${id}/updates`);
        setUpdatesMap((prev) => ({ ...prev, [id]: res.updates || [] }));
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/40 bg-white/90 p-4 shadow-sm backdrop-blur-md">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Submitted Complaints</h1>
          <p className="text-sm text-slate-600">Track status updates and department progress</p>
        </div>
        <Link
          to="/report"
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-800"
        >
          <Plus className="h-4 w-4" />
          New Report
        </Link>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading complaints...
        </div>
      ) : complaints.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">You have not submitted any complaints yet.</p>
          <Link
            to="/report"
            className="inline-block rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950"
          >
            Report a problem
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => {
            const isExpanded = expandedId === c.id;
            const updates = updatesMap[c.id] || [];
            const effectiveStatus = c.original_status || c.status;
            const effectiveProgress = c.original_progress_percent ?? c.progress_percent ?? 0;
            return (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-400">#{c.id}</span>
                      <CategoryBadge category={c.category} />
                      <SeverityBadge severity={c.severity} />
                      <StatusBadge status={effectiveStatus} />
                      {c.duplicate_of && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                          <Link2 className="h-3 w-3" />
                          Linked to #{c.duplicate_of} ({c.original_reported_by_count} reporters)
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900">{c.description}</p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <a
                        href={buildGoogleMapsLink(c.latitude, c.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {c.area_name || 'City'} (Google Maps)
                      </a>
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {c.department_name || 'Pending Review'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(c.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {effectiveStatus === 'resolved' && <ShareSolvedButton complaint={c} />}
                    <button
                      type="button"
                      onClick={() => toggleDetails(c)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Timeline
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                <WorkProgressBar progress={effectiveProgress} status={effectiveStatus} />

                {isExpanded && (
                  <div className="mt-4 border-t border-slate-100 pt-3 space-y-3">
                    {c.photo_url && (
                      <img
                        src={c.photo_url}
                        alt="Submitted issue"
                        className="max-h-48 rounded-xl border border-slate-200 object-cover"
                      />
                    )}
                    <div className="space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-400">
                        Status Updates
                      </div>
                      {updates.length === 0 ? (
                        <p className="text-xs text-slate-500">No updates yet.</p>
                      ) : (
                        updates.map((u) => (
                          <div key={u.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                            <div className="flex items-center justify-between font-semibold text-slate-800">
                              <span className="uppercase">
                                {u.status.replace('_', ' ')}
                                {typeof u.progress_percent === 'number' ? ` · ${u.progress_percent}%` : ''}
                              </span>
                              <span className="text-slate-400">
                                {new Date(u.created_at).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-0.5 text-slate-600">{u.note}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AiAssistantWidget />
    </div>
  );
}
