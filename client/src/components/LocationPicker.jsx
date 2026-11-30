import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, LocateFixed, ExternalLink } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  getGoogleMapsApiKey,
  loadGoogleMapsApi,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsLink,
} from '../utils/googleMaps';

export default function LocationPicker({
  latitude,
  longitude,
  detectedAreaName,
  onChange,
}) {
  const { t } = useLanguage();
  const hasGoogleKey = Boolean(getGoogleMapsApiKey());
  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    !Number.isNaN(latitude) &&
    !Number.isNaN(longitude);

  const [mapMode, setMapMode] = useState('google'); // 'google' | 'pin'
  const [locating, setLocating] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');

  const googleContainerRef = useRef(null);
  const googleMapRef = useRef(null);
  const googleMarkerRef = useRef(null);

  const leafletElRef = useRef(null);
  const leafletMapRef = useRef(null);
  const leafletMarkerRef = useRef(null);

  useEffect(() => {
    if (hasCoords) {
      setManualLat(String(latitude));
      setManualLng(String(longitude));
    }
  }, [hasCoords, latitude, longitude]);

  // Interactive Google Maps JS SDK when VITE_GOOGLE_MAPS_API_KEY is configured and coords exist
  useEffect(() => {
    if (!hasGoogleKey || !hasCoords || !googleContainerRef.current || googleMapRef.current) {
      return undefined;
    }
    let cancelled = false;

    loadGoogleMapsApi()
      .then((google) => {
        if (cancelled || !google || !googleContainerRef.current) return;
        const map = new google.maps.Map(googleContainerRef.current, {
          center: { lat: latitude, lng: longitude },
          zoom: 15,
          mapTypeControl: true,
          streetViewControl: false,
        });
        const marker = new google.maps.Marker({
          position: { lat: latitude, lng: longitude },
          map,
          draggable: true,
        });

        map.addListener('click', (e) => {
          onChange(Number(e.latLng.lat().toFixed(6)), Number(e.latLng.lng().toFixed(6)));
        });
        marker.addListener('dragend', (e) => {
          onChange(Number(e.latLng.lat().toFixed(6)), Number(e.latLng.lng().toFixed(6)));
        });

        googleMapRef.current = map;
        googleMarkerRef.current = marker;
      })
      .catch(() => {
        setGpsStatus('Could not load Google Maps JS API; showing Google Maps Embed.');
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasGoogleKey, hasCoords]);

  useEffect(() => {
    if (hasCoords && googleMapRef.current && googleMarkerRef.current) {
      const pos = { lat: latitude, lng: longitude };
      googleMarkerRef.current.setPosition(pos);
      googleMapRef.current.panTo(pos);
    }
  }, [hasCoords, latitude, longitude]);

  // Tap-to-Pin Leaflet mode (only when user switches to 'pin' without API key)
  useEffect(() => {
    if (hasGoogleKey || mapMode !== 'pin' || !leafletElRef.current || leafletMapRef.current) {
      return undefined;
    }

    const startLat = hasCoords ? latitude : 20.5937;
    const startLng = hasCoords ? longitude : 78.9629;
    const map = L.map(leafletElRef.current, {
      center: [startLat, startLng],
      zoom: hasCoords ? 15 : 4,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (hasCoords) {
      const marker = L.circleMarker([latitude, longitude], {
        radius: 9,
        fillColor: '#0284c7',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 0.95,
      }).addTo(map);
      leafletMarkerRef.current = marker;
    }

    map.on('click', (e) => {
      onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng().toFixed(6)));
    });

    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      leafletMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasGoogleKey, mapMode]);

  useEffect(() => {
    if (!leafletMapRef.current || !hasCoords) return;
    if (leafletMarkerRef.current) {
      leafletMarkerRef.current.setLatLng([latitude, longitude]);
    } else {
      leafletMarkerRef.current = L.circleMarker([latitude, longitude], {
        radius: 9,
        fillColor: '#0284c7',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 0.95,
      }).addTo(leafletMapRef.current);
    }
    leafletMapRef.current.setView([latitude, longitude], 15, { animate: true });
  }, [hasCoords, latitude, longitude]);

  const detectGps = (isAuto = false) => {
    setGpsStatus(isAuto ? 'Auto-detecting your live GPS location...' : '');
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation unavailable; use Tap Pin or enter coordinates manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
        setAutoDetected(true);
        setGpsStatus('Location auto-detected via GPS on Google Maps.');
        setLocating(false);
      },
      () => {
        setAutoDetected(false);
        setGpsStatus(
          'Allow browser location access or tap "Detect GPS Location" / use Tap Pin to pick your spot.'
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  useEffect(() => {
    detectGps(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyManualCoords = () => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      setAutoDetected(false);
      onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      setGpsStatus('Coordinates updated on Google Maps.');
    } else {
      setGpsStatus('Enter valid latitude (-90..90) and longitude (-180..180).');
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <MapPin className="h-4 w-4 text-rose-600" />
          <span>Location (Google Maps)</span>
          {autoDetected && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              Auto-Detected
            </span>
          )}
          {detectedAreaName && (
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
              {detectedAreaName}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasGoogleKey && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMapMode('google')}
                className={`rounded-md px-2.5 py-1 transition ${
                  mapMode === 'google' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Google Maps
              </button>
              <button
                type="button"
                onClick={() => setMapMode('pin')}
                className={`rounded-md px-2.5 py-1 transition ${
                  mapMode === 'pin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Tap Pin
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => detectGps(false)}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {locating ? 'Locating...' : t.gpsDetect}
          </button>
        </div>
      </div>

      {!hasCoords && mapMode === 'google' ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-xs text-slate-600 space-y-2">
          <LocateFixed className={`h-6 w-6 text-sky-700 ${locating ? 'animate-pulse' : ''}`} />
          <div className="font-semibold text-slate-800">
            {locating ? 'Auto-detecting your live location...' : 'No location selected yet'}
          </div>
          <p>
            Allow location access to auto-detect on Google Maps, or switch to <strong>Tap Pin</strong> / enter coordinates below.
          </p>
        </div>
      ) : hasGoogleKey ? (
        <div
          ref={googleContainerRef}
          className="h-56 w-full overflow-hidden rounded-lg border border-slate-200"
        />
      ) : mapMode === 'google' ? (
        <iframe
          title="Google Maps Location"
          src={buildGoogleMapsEmbedUrl(latitude, longitude, 16)}
          className="h-56 w-full rounded-lg border border-slate-200"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div
          ref={leafletElRef}
          className="h-56 w-full overflow-hidden rounded-lg border border-slate-200"
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          {hasCoords ? (
            <>
              <span>
                GPS: <strong>{latitude.toFixed(5)}, {longitude.toFixed(5)}</strong>
              </span>
              <a
                href={buildGoogleMapsLink(latitude, longitude)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
              >
                Open in Google Maps
                <ExternalLink className="h-3 w-3" />
              </a>
            </>
          ) : (
            <span>Waiting for GPS coordinates...</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={manualLat}
            onChange={(e) => setManualLat(e.target.value)}
            placeholder="Lat"
            aria-label="Latitude"
            className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
          />
          <input
            type="text"
            value={manualLng}
            onChange={(e) => setManualLng(e.target.value)}
            placeholder="Lng"
            aria-label="Longitude"
            className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={applyManualCoords}
            className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Set
          </button>
        </div>
      </div>

      {gpsStatus && <p className="text-xs text-sky-700">{gpsStatus}</p>}
    </div>
  );
}
