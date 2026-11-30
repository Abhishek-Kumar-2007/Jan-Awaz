import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, Flame, MapPin } from 'lucide-react';
import {
  getGoogleMapsApiKey,
  loadGoogleMapsApi,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsLink,
} from '../utils/googleMaps';

export default function HeatmapView({ points = [], focusedLocation = null }) {
  const hasGoogleKey = Boolean(getGoogleMapsApiKey());
  const [selectedPoint, setSelectedPoint] = useState(null);

  const googleElRef = useRef(null);
  const googleMapInstanceRef = useRef(null);
  const leafletElRef = useRef(null);
  const leafletMapRef = useRef(null);
  const leafletLayerRef = useRef(null);

  const sortedHotspots = useMemo(
    () => [...points].sort((a, b) => Number(b.intensity || 0) - Number(a.intensity || 0)),
    [points]
  );

  const activePoint =
    selectedPoint ||
    focusedLocation ||
    sortedHotspots[0] ||
    null;

  // Reset selected point when parent clicks a different area
  useEffect(() => {
    if (focusedLocation) {
      setSelectedPoint(null);
    }
  }, [focusedLocation]);

  // Interactive Google Maps JS SDK + HeatmapLayer when VITE_GOOGLE_MAPS_API_KEY is set
  useEffect(() => {
    if (!hasGoogleKey || !googleElRef.current) return undefined;
    let cancelled = false;

    loadGoogleMapsApi()
      .then((google) => {
        if (cancelled || !google || !googleElRef.current || !activePoint) return;
        const center = { lat: activePoint.latitude, lng: activePoint.longitude };

        const map = new google.maps.Map(googleElRef.current, {
          center,
          zoom: 13,
          mapTypeControl: true,
        });
        googleMapInstanceRef.current = map;

        if (points.length > 0 && google.maps.visualization?.HeatmapLayer) {
          const heatData = points.map((p) => ({
            location: new google.maps.LatLng(p.latitude, p.longitude),
            weight: Number(p.intensity || 0.5) * 4,
          }));
          new google.maps.visualization.HeatmapLayer({
            data: heatData,
            map,
            radius: 36,
          });
        }

        const bounds = new google.maps.LatLngBounds();
        const info = new google.maps.InfoWindow();
        for (const p of points) {
          const intensity = Number(p.intensity || 0.5);
          const color =
            intensity >= 0.8 ? '#dc2626' : intensity >= 0.55 ? '#ea580c' : '#eab308';
          const pos = { lat: p.latitude, lng: p.longitude };
          bounds.extend(pos);

          new google.maps.Circle({
            map,
            center: pos,
            radius: 260 + intensity * 380,
            strokeWeight: 0,
            fillColor: color,
            fillOpacity: 0.22,
          });

          const marker = new google.maps.Marker({
            position: pos,
            map,
            title: `#${p.id} ${p.category}`,
          });
          marker.addListener('click', () => {
            setSelectedPoint(p);
            info.setContent(
              `<div style="font-size:12px;line-height:1.4">
                <strong>#${p.id} · ${String(p.category).toUpperCase()}</strong><br/>
                Area: ${p.area_name || 'City'}<br/>
                Severity: ${p.severity} · Status: ${p.status}<br/>
                Reporters: ${p.reported_by_count}
              </div>`
            );
            info.open(map, marker);
          });
        }
        if (points.length > 1 && !focusedLocation) {
          map.fitBounds(bounds);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      googleMapInstanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasGoogleKey, points]);

  useEffect(() => {
    if (googleMapInstanceRef.current && activePoint) {
      googleMapInstanceRef.current.panTo({ lat: activePoint.latitude, lng: activePoint.longitude });
      googleMapInstanceRef.current.setZoom(15);
    }
  }, [activePoint]);

  // Connected Density Heatmap (when no JS API key is configured, synced live with Google Maps)
  useEffect(() => {
    if (hasGoogleKey || !activePoint || !leafletElRef.current || leafletMapRef.current) {
      return undefined;
    }
    const map = L.map(leafletElRef.current, {
      center: [activePoint.latitude, activePoint.longitude],
      zoom: 12,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    leafletLayerRef.current = group;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      leafletLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasGoogleKey]);

  useEffect(() => {
    if (!leafletLayerRef.current || !leafletMapRef.current) return;
    leafletLayerRef.current.clearLayers();
    if (points.length === 0) return;

    const bounds = [];
    for (const p of points) {
      const intensity = Number(p.intensity || 0.5);
      const color =
        intensity >= 0.8 ? '#dc2626' : intensity >= 0.55 ? '#ea580c' : '#eab308';

      L.circle([p.latitude, p.longitude], {
        radius: 320 + intensity * 450,
        stroke: false,
        fillColor: color,
        fillOpacity: 0.22 + intensity * 0.22,
      }).addTo(leafletLayerRef.current);

      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: 6 + intensity * 4,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });

      marker.on('click', () => setSelectedPoint(p));
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.4">
          <strong>#${p.id} · ${String(p.category).toUpperCase()}</strong><br/>
          Area: ${p.area_name || 'City'}<br/>
          Severity: ${p.severity} · Status: ${p.status}<br/>
          Reporters: ${p.reported_by_count}
        </div>`
      );
      marker.addTo(leafletLayerRef.current);
      bounds.push([p.latitude, p.longitude]);
    }

    if (bounds.length > 0 && !selectedPoint && !focusedLocation) {
      leafletMapRef.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 13 });
    }
  }, [points, selectedPoint, focusedLocation]);

  useEffect(() => {
    if (leafletMapRef.current && activePoint && (selectedPoint || focusedLocation)) {
      leafletMapRef.current.setView([activePoint.latitude, activePoint.longitude], 15, {
        animate: true,
      });
    }
  }, [activePoint, selectedPoint, focusedLocation]);

  if (!activePoint) {
    return (
      <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-xs text-slate-500">
        <MapPin className="mb-2 h-6 w-6 text-slate-400" />
        <div className="font-semibold text-slate-700">No complaint locations yet</div>
        <p className="mt-1">
          Hotspots will appear on Google Maps and the Heatmap once citizens submit reports.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {hasGoogleKey ? (
        <div ref={googleElRef} className="h-80 w-full overflow-hidden rounded-xl border border-slate-200" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Intensity Density Map (click a hotspot)
            </div>
            <div ref={leafletElRef} className="h-72 w-full overflow-hidden rounded-xl border border-slate-200" />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-rose-600" />
                Google Maps ({activePoint.area_name || 'City'})
              </span>
              <a
                href={buildGoogleMapsLink(activePoint.latitude, activePoint.longitude)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-sky-700 normal-case hover:underline"
              >
                Open Full Map
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <iframe
              title="Connected Google Maps Hotspot View"
              src={buildGoogleMapsEmbedUrl(activePoint.latitude, activePoint.longitude, 16)}
              className="h-72 w-full rounded-xl border border-slate-200"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      )}

      {/* Synced Hotspot Quick Selector */}
      {sortedHotspots.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Flame className="h-3.5 w-3.5 text-rose-600" />
            Top Hotspots (click to focus Google Maps & Heatmap)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sortedHotspots.slice(0, 8).map((p) => {
              const isSelected = activePoint?.id === p.id;
              const badgeColor =
                p.intensity >= 0.8
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : p.intensity >= 0.55
                  ? 'border-orange-300 bg-orange-50 text-orange-800'
                  : 'border-amber-300 bg-amber-50 text-amber-800';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPoint(p)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${badgeColor} ${
                    isSelected ? 'ring-2 ring-sky-600' : 'hover:opacity-90'
                  }`}
                >
                  #{p.id} · {p.area_name || 'City'} · {p.category} ({Math.round(p.intensity * 100)}%)
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-red-600" /> Critical Hotspot
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-orange-600" /> High Density
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-yellow-500" /> Moderate / Resolved
          </span>
        </div>
        {hasGoogleKey && (
          <a
            href={buildGoogleMapsLink(activePoint.latitude, activePoint.longitude)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
          >
            Open in Google Maps
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}
