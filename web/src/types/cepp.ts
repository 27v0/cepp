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
