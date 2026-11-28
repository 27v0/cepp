import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowUpRight, Compass, Loader2, LocateFixed, WifiOff } from 'lucide-react';
import type { FieldPack, Landmark } from '../types/cepp';

interface MapTabProps {
  pack: FieldPack;
  effectiveOnline: boolean;
  onAskAboutLandmark: (landmark: Landmark) => void;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compassBearing(lat1: number, lon1: number, lat2: number, lon2: number): string {
  const y = Math.sin(((lon2 - lon1) * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(((lon2 - lon1) * Math.PI) / 180);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export function MapTab({ pack, effectiveOnline, onAskAboutLandmark }: MapTabProps) {
  const [selectedId, setSelectedId] = useState<string>(pack.landmarks[0]?.id ?? '');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);

  const validLandmarks = useMemo(
    () => pack.landmarks.filter((l) => l.coordinates && (l.coordinates.lat !== 0 || l.coordinates.lng !== 0)),
    [pack.landmarks]
  );

  useEffect(() => {
    setSelectedId(validLandmarks[0]?.id ?? pack.landmarks[0]?.id ?? '');
  }, [pack.id, validLandmarks, pack.landmarks]);

  const selected =
    pack.landmarks.find((l) => l.id === selectedId) ?? validLandmarks[0] ?? pack.landmarks[0];

  const locateMe = () => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(next);
        setLocating(false);
        if (mapRef.current) {
          mapRef.current.flyTo([next.lat, next.lng], 12, { duration: 0.8 });
        }
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Initialize / update Leaflet map when online
  useEffect(() => {
    if (!effectiveOnline || !mapContainerRef.current || validLandmarks.length === 0) return;

    if (!mapRef.current) {
      const center = validLandmarks[0].coordinates;
      const map = L.map(mapContainerRef.current, {
        center: [center.lat, center.lng],
        zoom: 11,
        zoomControl: false,
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        maxZoom: 18,
      }).addTo(map);

      L.control.zoom({ position: 'topright' }).addTo(map);
      mapRef.current = map;
    }

    const map = mapRef.current;

    // Clear old markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const bounds = L.latLngBounds([]);

    validLandmarks.forEach((landmark) => {
      const isSelected = landmark.id === selectedId;
      const dotColor =
        landmark.signalWarning === 'dead-zone'
          ? '#B91C1C'
          : landmark.signalWarning === 'weak'
            ? '#CA8A04'
            : '#16A34A';

      const shortName = landmark.name.split('(')[0].trim().slice(0, 18);
      const icon = L.divIcon({
        className: 'cepp-map-pill-wrapper',
        html: `<div class="cepp-map-pill ${isSelected ? 'is-selected' : ''}"><span class="cepp-dot" style="background:${dotColor}"></span><span>${shortName}</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([landmark.coordinates.lat, landmark.coordinates.lng], {
        icon,
        zIndexOffset: isSelected ? 500 : 100,
      }).addTo(map);

      marker.on('click', () => {
        setSelectedId(landmark.id);
      });

      markersRef.current.push(marker);
      bounds.extend([landmark.coordinates.lat, landmark.coordinates.lng]);
    });

    if (userCoords) {
      const meIcon = L.divIcon({
        className: 'cepp-map-pill-wrapper',
        html: `<div class="cepp-user-dot"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      const meMarker = L.marker([userCoords.lat, userCoords.lng], { icon: meIcon }).addTo(map);
      markersRef.current.push(meMarker);
    }

    if (bounds.isValid() && !userCoords) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
    }
  }, [effectiveOnline, validLandmarks, selectedId, userCoords]);

  // Clean up map on unmount or going offline
  useEffect(() => {
    if (!effectiveOnline && mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [effectiveOnline]);

  const sortedByDistance = useMemo(() => {
    return pack.landmarks
      .map((l) => {
        const km =
          userCoords && (l.coordinates.lat !== 0 || l.coordinates.lng !== 0)
            ? haversineKm(userCoords.lat, userCoords.lng, l.coordinates.lat, l.coordinates.lng)
            : null;
        const dir =
          userCoords && (l.coordinates.lat !== 0 || l.coordinates.lng !== 0)
            ? compassBearing(userCoords.lat, userCoords.lng, l.coordinates.lat, l.coordinates.lng)
            : null;
        return { landmark: l, km, dir };
      })
      .sort((a, b) => (a.km ?? 9999) - (b.km ?? 9999));
  }, [pack.landmarks, userCoords]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-[-0.03em] text-[#222222] sm:text-3xl">
            {pack.destination} Map &amp; Nearby Sites
          </h2>
          <p className="mt-0.5 text-xs text-[#6A6A6A]">
            {effectiveOnline
              ? 'Tap any pin to inspect signal coverage and ask Cepp.'
              : 'Offline mode — using cached coordinates & satellite GPS radar.'}
          </p>
        </div>

        <button
          type="button"
          onClick={locateMe}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#222222] bg-[#222222] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5" />
          )}
          <span>{userCoords ? 'GPS Active' : 'Find Nearby (GPS)'}</span>
        </button>
      </div>

      {/* Online Interactive Airbnb-Style Map */}
      {effectiveOnline && validLandmarks.length > 0 ? (
        <div className="relative overflow-hidden rounded-[24px] border border-[#EBEBEB] bg-[#F3F3F3] shadow-[0_6px_24px_rgba(0,0,0,0.06)]">
          <div ref={mapContainerRef} className="h-[460px] w-full sm:h-[520px]" />

          {/* Airbnb-style Floating Bottom Preview Card */}
          {selected && (
            <div className="absolute inset-x-4 bottom-4 z-[400] mx-auto max-w-lg rounded-[20px] border border-[#EBEBEB] bg-white p-4 shadow-[0_12px_32px_rgba(0,0,0,0.16)] sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#6A6A6A] capitalize">
                    <span>{selected.category}</span>
                    <span>·</span>
                    <span>{selected.duration}</span>
                    <span>·</span>
                    <span
                      className={
                        selected.signalWarning === 'dead-zone'
                          ? 'font-semibold text-[#B91C1C]'
                          : selected.signalWarning === 'weak'
                            ? 'font-semibold text-[#A16207]'
                            : 'font-semibold text-emerald-700'
                      }
                    >
                      {selected.signalWarning === 'dead-zone'
                        ? 'Dead-zone'
                        : selected.signalWarning === 'weak'
                          ? 'Weak signal'
                          : 'Good signal'}
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-lg font-bold text-[#222222]">
                    {selected.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#555555]">
                    {selected.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onAskAboutLandmark(selected)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#222222] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3A3A3A]"
                >
                  <span>Ask Cepp</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Offline Graceful Radar Fallback */
        <div className="rounded-[24px] border border-[#EBEBEB] bg-[#FAFAFA] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#222222]">
            <WifiOff className="h-4 w-4 text-[#B91C1C]" />
            <span>Offline Coordinate Radar</span>
          </div>
          <p className="mt-1 text-xs text-[#6A6A6A]">
            Map tiles require internet, but all {pack.landmarks.length} coordinates are cached
            locally. Tap &ldquo;Find Nearby (GPS)&rdquo; to sort sites by live satellite distance.
          </p>
        </div>
      )}

      {/* Nearby / Cached Sites Distance List */}
      <div className="grid gap-3 sm:grid-cols-2">
        {sortedByDistance.map(({ landmark, km, dir }) => (
          <button
            key={landmark.id}
            type="button"
            onClick={() => {
              setSelectedId(landmark.id);
              if (mapRef.current && (landmark.coordinates.lat !== 0 || landmark.coordinates.lng !== 0)) {
                mapRef.current.flyTo([landmark.coordinates.lat, landmark.coordinates.lng], 13, {
                  duration: 0.6,
                });
              }
            }}
            className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition ${
              selectedId === landmark.id
                ? 'border-[#222222] bg-[#FAFAFA]'
                : 'border-[#EBEBEB] bg-white hover:border-[#CCCCCC]'
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-[#222222]">{landmark.name}</div>
              <div className="mt-0.5 font-mono text-[11px] text-[#6A6A6A]">
                {landmark.coordinates.lat.toFixed(4)}, {landmark.coordinates.lng.toFixed(4)}
              </div>
            </div>

            <div className="shrink-0 text-right">
              {km !== null && dir ? (
                <div className="inline-flex items-center gap-1 rounded-full bg-[#222222] px-2.5 py-1 text-[11px] font-semibold text-white">
                  <Compass className="h-3 w-3" />
                  <span>
                    {km.toFixed(1)} km {dir}
                  </span>
                </div>
              ) : (
                <span className="text-xs font-medium text-[#6A6A6A]">{landmark.duration}</span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
