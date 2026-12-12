export type RoomStage = 'lobby' | 'select' | 'world';

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  tier: QualityTier;
  shadows: boolean;
  postProcessing: boolean;
  reducedMotion: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  lastSeen: number;
}

export type ChallengeType =
  | 'Adrenaline Vibe'
  | 'River Crew Quiz'
  | 'Safari Spotter'
  | 'Sky High Vote'
  | 'Vibe Check';

export interface ChallengeState {
  id: string;
  landmarkId: string;
  landmarkName: string;
  bookingUrl: string;
  type: ChallengeType;
  prompt: string;
  options: [string, string, string, string];
  sparkReward: number;
  votes: Record<string, number>;
  resolved: boolean;
}

export interface RoomEvent {
  text: string;
  ts: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  stage: RoomStage;
  selectedPlace: string | null;
  groupSpark: number;
  completedLandmarks: string[];
  activeChallenge: ChallengeState | null;
  celebrationTick: number;
  lastEvent: RoomEvent | null;
  players: Record<string, PlayerState>;
  updatedAt: number;
}

export type RegionName =
  | 'All'
  | 'Jaipur & Rajasthan'
  | 'Rishikesh & Ganga'
  | 'Mussoorie & Hills'
  | 'Corbett & Tehri';

export type BiomeId =
  | 'river-twilight'
  | 'forest-canopy'
  | 'mountain-ridge'
  | 'canyon-park'
  | 'alpine-snow'
  | 'sandstone-sunset'
  | 'savanna-dusk'
  | 'cloud-summit'
  | 'granite-sunset'
  | 'river-canyon'
  | 'alpine-lake';

export type ParticleKind =
  | 'embers'
  | 'leaves'
  | 'clouds'
  | 'snow'
  | 'sparks'
  | 'dust'
  | 'fireflies'
  | 'rain';

export type LandmarkStyle =
  | 'ghat'
  | 'tower'
  | 'glider'
  | 'zipline'
  | 'park'
  | 'bridge'
  | 'palace'
  | 'arch'
  | 'safari';

export type HorizonSilhouette = 'himalayas' | 'fort' | 'aravalli' | 'canyon';

export interface BiomeLook {
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  sunElevation: number;
  sunAzimuth: number;
  fogColor: string;
  fogDensity: number;
  exposure: number;
  groundColor: string;
  groundSecondary: string;
  pathColor: string;
  waterColor: string | null;
  waterDeepColor: string | null;
  silhouette: HorizonSilhouette;
  hasStars: boolean;
  bloomIntensity: number;
  contrast: number;
  saturation: number;
}

export interface ActivityItem {
  id: string;
  name: string;
  bookingUrl: string;
}

export interface LandmarkItem extends ActivityItem {
  number: number;
  x: number;
  z: number;
  style: LandmarkStyle;
}

export interface Destination {
  id: string;
  place: string;
  region: Exclude<RegionName, 'All'>;
  biome: BiomeId;
  weatherLabel: string;
  timeOfDay: string;
  particleType: ParticleKind;
  tagline: string;
  accent: string;
  landmarkStyle: LandmarkStyle;
  bookingUrl: string;
  activities: ActivityItem[];
  landmarks: LandmarkItem[];
  look: BiomeLook;
}
