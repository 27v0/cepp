import { useEffect, useState } from 'react';
import type { FieldPack, Landmark } from '../types/cepp';

export interface LatLng {
  lat: number;
  lng: number;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const DIRS_SHORT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function compassWord(deg: number): string {
  return DIRS[Math.round(deg / 45) % 8];
}
export function compassShort(deg: number): string {
  return DIRS_SHORT[Math.round(deg / 45) % 8];
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

export function packCenter(pack: FieldPack): LatLng {
  const pts = pack.landmarks.map((l) => l.coordinates);
  if (pts.length === 0) return { lat: 0, lng: 0 };
  return {
    lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length,
    lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length,
  };
}

/** Greedy nearest-neighbour ordering from a start point. Good enough for ≤10 stops. */
export function orderStops(start: LatLng, stops: Landmark[]): { stops: Landmark[]; totalKm: number } {
  const left = [...stops];
  const out: Landmark[] = [];
  let cur = start;
  let total = 0;
  while (left.length) {
    let bi = 0;
    let bd = Infinity;
    left.forEach((l, i) => {
      const d = haversineKm(cur, l.coordinates);
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    const next = left.splice(bi, 1)[0];
    // First leg (from user) isn't part of the route length when the user is far away
    if (out.length > 0) total += bd;
    out.push(next);
    cur = next.coordinates;
  }
  return { stops: out, totalKm: total };
}

export type LocationState =
  | { status: 'locating' }
  | { status: 'ok'; coords: LatLng; accuracy: number; at: number }
  | { status: 'denied' | 'unavailable' };

/** Shared live GPS hook. Works with zero signal — GPS is satellite-based. */
export function useUserLocation(): LocationState {
  const [state, setState] = useState<LocationState>({ status: 'locating' });
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'unavailable' });
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) =>
        setState({
          status: 'ok',
          coords: { lat: p.coords.latitude, lng: p.coords.longitude },
          accuracy: p.coords.accuracy,
          at: p.timestamp,
        }),
      (err) => setState({ status: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  return state;
}
