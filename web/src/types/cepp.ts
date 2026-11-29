export type SignalLevel = 'good' | 'weak' | 'dead-zone';

export type LandmarkCategory =
  | 'valley'
  | 'underground'
  | 'heritage'
  | 'viewpoint'
  | 'food'
  | 'trail';

export interface Landmark {
  id: string;
  name: string;
  localName: string;
  category: LandmarkCategory;
  summary: string;
  history: string;
  tips: string;
  signalWarning: SignalLevel;
  duration: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  tags: string[];
  /** Bundled photo (public/), shown offline */
  image?: string;
  imageCredit?: string;
}

export type PhraseCategory =
  | 'essentials'
  | 'food'
  | 'transport'
  | 'emergency'
  | 'etiquette';

export interface Phrase {
  id: string;
  category: PhraseCategory;
  english: string;
  local: string;
  phonetic: string;
  context?: string;
}

export interface Activity {
  id: string;
  title: string;
  detail: string;
  /** Where it happens, if tied to a landmark */
  landmarkId?: string;
  /** Best time of day: used by the friend's suggestions */
  bestTime?: 'sunrise' | 'morning' | 'afternoon' | 'sunset' | 'evening';
}

export interface HelpPlace {
  kind: 'hospital' | 'clinic' | 'police' | 'pharmacy';
  name: string;
  lat: number;
  lng: number;
  phone?: string;
  /** Hospital has an emergency department (OSM emergency=yes) */
  er?: boolean;
}

export interface LocalTip {
  name: string;
  text: string;
}

export interface LocalSection {
  title: string;
  items: LocalTip[];
}

export interface FieldPack {
  id: string;
  destination: string;
  country: string;
  localLanguage: string;
  tagline: string;
  emergencyNumber: string;
  currency: string;
  offlineTips: string[];
  landmarks: Landmark[];
  phrases: Phrase[];
  /** Things to do (the checklist mixes these with places) */
  activities?: Activity[];
  /** Curated lists from the city file; ids point at places or activities */
  lists?: { id: string; title: string; blurb: string; ids: string[] }[];
  /** Things only a local would tell you ("Like a local" page + friend context) */
  local?: LocalSection[];
  /** Taxi stands from OpenStreetMap, baked into the city file */
  taxiStands?: { name: string; lat: number; lng: number; phone?: string }[];
  /** Hospitals, clinics, police, pharmacies from OpenStreetMap */
  helpNearby?: HelpPlace[];
  /** Village and town points, used by SOS to name the area */
  towns?: { name: string; lat: number; lng: number }[];
  /** How the friend talks about this city */
  friendVoice?: string;
  /** Date the city file was last hand-checked */
  checkedAt?: string;
  /** Open-source offline vector map (PMTiles) for this city */
  mapFile?: string;
  /** Hero image for this city */
  cover?: string;
  createdAt: number;
  source: 'built-in' | 'cloud-generated';
}

export type InferenceOrigin = 'on_device' | 'in_cloud' | 'local_cache';

export interface GuideMessage {
  id: string;
  packId: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  inferenceSource?: InferenceOrigin;
  latencyMs?: number;
  modelLabel?: string;
  isDeepPlan?: boolean;
}

export type JournalStatus =
  | 'local-only'
  | 'queued-for-cloud'
  | 'analyzing'
  | 'cloud-analyzed';

export interface JournalEntry {
  id: string;
  packId: string;
  title: string;
  landmarkName?: string;
  userNote: string;
  polishedNote?: string;
  imageDataUrl?: string;
  imageMimeType?: string;
  status: JournalStatus;
  cloudAnalysis?: string;
  noteInferenceSource?: InferenceOrigin;
  photoInferenceSource?: InferenceOrigin;
  createdAt: number;
  analyzedAt?: number;
}

export interface HybridCapabilities {
  online: boolean;
  firebaseConfigured: boolean;
  appCheckActive: boolean;
  onDeviceSupported: boolean;
  onDeviceStatus: 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'checking';
}
