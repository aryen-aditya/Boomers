import { describe, expect, it } from 'vitest';
import type { LandmarkStyle } from '../types/game';
import { computeRidePose, createActiveRide, getRideMeta } from './rides';

const ALL_STYLES: LandmarkStyle[] = [
  'zipline',
  'tower',
  'bridge',
  'palace',
  'arch',
  'ghat',
  'glider',
  'park',
  'safari',
];

describe('thrill rides physics', () => {
  it('computes finite, bounded poses and completes cleanly for every landmark style', () => {
    for (const style of ALL_STYLES) {
      const meta = getRideMeta(style);
      const ride = createActiveRide(
        {
          id: `lm_${style}`,
          name: meta.title,
          bookingUrl: 'https://www.google.com/maps',
          number: 1,
          x: 4,
          z: 10,
          style,
        },
        2,
        1000
      );

      const start = computeRidePose(ride, 0);
      const mid = computeRidePose(ride, meta.durationSec * 0.5);
      const end = computeRidePose(ride, meta.durationSec + 0.5);

      for (const pose of [start, mid, end]) {
        expect(Number.isFinite(pose.x)).toBe(true);
        expect(Number.isFinite(pose.y)).toBe(true);
        expect(Number.isFinite(pose.z)).toBe(true);
        expect(pose.y).toBeGreaterThan(0);
      }
      expect(mid.progress).toBeCloseTo(0.5, 2);
      expect(end.done).toBe(true);
    }
  });
});
