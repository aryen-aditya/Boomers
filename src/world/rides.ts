import type { LandmarkItem, LandmarkStyle } from '../types/game';

export interface ActiveRideState {
  landmarkId: string;
  landmarkName: string;
  style: LandmarkStyle;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  startedAt: number;
}

export interface RidePose {
  x: number;
  y: number;
  z: number;
  facing: number;
  fovBoost: number;
  phaseLabel: string;
  durationSec: number;
  progress: number;
  done: boolean;
}

export interface RideMeta {
  title: string;
  durationSec: number;
  accent: string;
}

export function getRideMeta(style: LandmarkStyle): RideMeta {
  switch (style) {
    case 'zipline':
      return { title: 'Canyon Zipline', durationSec: 8, accent: '#38bdf8' };
    case 'tower':
      return { title: 'Bungy Jump', durationSec: 9, accent: '#fb7185' };
    case 'bridge':
      return { title: 'Giant Swing', durationSec: 9, accent: '#f59e0b' };
    case 'palace':
    case 'arch':
      return { title: 'Hot Air Balloon', durationSec: 12, accent: '#fb923c' };
    case 'ghat':
      return { title: 'River Raft', durationSec: 10, accent: '#22d3ee' };
    case 'glider':
      return { title: 'Paraglider', durationSec: 11, accent: '#60a5fa' };
    case 'park':
      return { title: 'Sky Coaster', durationSec: 10, accent: '#a78bfa' };
    case 'safari':
      return { title: 'Safari Cruise', durationSec: 10, accent: '#eab308' };
  }
}

export function createActiveRide(
  landmark: LandmarkItem,
  anchorY: number,
  now = Date.now()
): ActiveRideState {
  return {
    landmarkId: landmark.id,
    landmarkName: landmark.name,
    style: landmark.style,
    anchorX: landmark.x,
    anchorY,
    anchorZ: landmark.z,
    startedAt: now,
  };
}

export function computeRidePose(ride: ActiveRideState, elapsedSec: number): RidePose {
  const meta = getRideMeta(ride.style);
  const t = Math.max(0, Math.min(1, elapsedSec / meta.durationSec));
  const done = elapsedSec >= meta.durationSec;
  const ax = ride.anchorX;
  const ay = ride.anchorY;
  const az = ride.anchorZ;

  switch (ride.style) {
    case 'zipline': {
      // Climb launch tower briefly, then scream down a diagonal cable
      if (t < 0.14) {
        const u = t / 0.14;
        return {
          x: ax,
          y: ay + u * 11,
          z: az + 14,
          facing: Math.PI,
          fovBoost: 0,
          phaseLabel: 'Launch Tower',
          durationSec: meta.durationSec,
          progress: t,
          done,
        };
      }
      const u = (t - 0.14) / 0.86;
      const ease = u * (2 - u * 0.35);
      return {
        x: ax + Math.sin(u * Math.PI) * 3.5,
        y: ay + 11 - u * 9.5 - Math.sin(u * Math.PI) * 1.6,
        z: az + 14 - Math.min(1, ease) * 34,
        facing: Math.PI,
        fovBoost: 11 * Math.sin(u * Math.PI),
        phaseLabel: u < 0.8 ? 'Ziplining!' : 'Landing Zone',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'tower': {
      // Bungy Jump: climb up, countdown poise, plunge, elastic bounce back
      if (t < 0.25) {
        const u = t / 0.25;
        return {
          x: ax,
          y: ay + u * 15,
          z: az,
          facing: Math.PI,
          fovBoost: 0,
          phaseLabel: 'Climbing Deck',
          durationSec: meta.durationSec,
          progress: t,
          done,
        };
      }
      if (t < 0.36) {
        return {
          x: ax,
          y: ay + 15,
          z: az + 1.4,
          facing: 0,
          fovBoost: 3,
          phaseLabel: '3... 2... 1... JUMP!',
          durationSec: meta.durationSec,
          progress: t,
          done,
        };
      }
      const u = (t - 0.36) / 0.64;
      const damp = Math.exp(-u * 2.8);
      const bounce = Math.cos(u * Math.PI * 5.2) * damp;
      const yOffset = 7.5 + bounce * 7.2;
      return {
        x: ax + Math.sin(u * Math.PI * 2) * 0.8 * damp,
        y: ay + Math.max(0.8, yOffset),
        z: az + 2.2,
        facing: Math.PI,
        fovBoost: Math.min(14, Math.abs(Math.sin(u * Math.PI * 5.2)) * 14 * damp),
        phaseLabel: u < 0.22 ? 'Freefall!' : 'Bouncing!',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'bridge': {
      // Giant pendulum swing over the valley
      const swing = Math.sin(t * Math.PI * 3.5) * (1 - Math.pow(Math.max(0, t - 0.7) / 0.3, 2) * 0.6);
      const arc = swing * 12;
      const lift = (1 - Math.cos(swing * 1.15)) * 7.5;
      return {
        x: ax + arc * 0.35,
        y: ay + 3.5 + lift,
        z: az + arc,
        facing: swing >= 0 ? 0 : Math.PI,
        fovBoost: Math.abs(Math.cos(t * Math.PI * 3.5)) * 9,
        phaseLabel: 'Giant Swing!',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'palace':
    case 'arch': {
      // Hot air balloon scenic orbit high above the destination
      const angle = t * Math.PI * 2;
      const alt = Math.sin(t * Math.PI) * 16;
      return {
        x: ax + Math.cos(angle) * 11,
        y: ay + 1.5 + alt,
        z: az + Math.sin(angle) * 11,
        facing: -angle,
        fovBoost: 4 * Math.sin(t * Math.PI),
        phaseLabel: t < 0.25 ? 'Lifting Off' : t < 0.75 ? 'Scenic Cruise' : 'Descending',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'ghat': {
      // River raft slalom down the water corridor
      const z = az + 14 - t * 34;
      const x = ax + Math.sin(t * Math.PI * 4) * 3.8;
      return {
        x,
        y: ay + 0.4 + Math.abs(Math.sin(t * Math.PI * 10)) * 0.35,
        z,
        facing: Math.PI + Math.cos(t * Math.PI * 4) * 0.35,
        fovBoost: 7 * Math.sin(t * Math.PI),
        phaseLabel: 'Whitewater Rapids!',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'glider': {
      // Paraglider soaring figure-8 glide
      const angle = t * Math.PI * 2;
      const lift = Math.sin(t * Math.PI) * 15;
      return {
        x: ax + Math.sin(angle) * 14,
        y: ay + 1.8 + lift,
        z: az + Math.sin(angle * 2) * 8,
        facing: Math.atan2(Math.cos(angle) * 14, Math.cos(angle * 2) * 16),
        fovBoost: 9 * Math.sin(t * Math.PI),
        phaseLabel: 'Soaring High!',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'park': {
      // Sky coaster corkscrew loop
      const angle = t * Math.PI * 3;
      const radius = 8.5 + Math.sin(t * Math.PI * 2) * 2.5;
      return {
        x: ax + Math.cos(angle) * radius,
        y: ay + 3 + Math.abs(Math.sin(t * Math.PI * 2)) * 9,
        z: az + Math.sin(angle) * radius,
        facing: -angle,
        fovBoost: 12 * Math.sin(t * Math.PI),
        phaseLabel: 'Sky Coaster!',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }

    case 'safari': {
      // Safari Jeep bump loop
      const angle = t * Math.PI * 2;
      return {
        x: ax + Math.cos(angle) * 10,
        y: ay + 0.3 + Math.abs(Math.sin(t * Math.PI * 16)) * 0.25,
        z: az + Math.sin(angle) * 12,
        facing: -angle,
        fovBoost: 5,
        phaseLabel: 'Safari Cruise!',
        durationSec: meta.durationSec,
        progress: t,
        done,
      };
    }
  }
}
