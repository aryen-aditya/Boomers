import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from './destinations';

describe('destinations dataset & art direction', () => {
  it('contains all 22 destinations with unique art direction signatures', () => {
    expect(DESTINATIONS).toHaveLength(22);
    const signatures = new Set(
      DESTINATIONS.map(
        (d) =>
          `${d.biome}:${d.look.sunAzimuth.toFixed(2)}:${d.look.sunElevation.toFixed(2)}:${d.accent}`
      )
    );
    expect(signatures.size).toBe(22);
  });

  it('generates valid Google Maps search links for every destination, activity, and landmark', () => {
    for (const d of DESTINATIONS) {
      expect(d.bookingUrl).toContain('https://www.google.com/maps/search/?api=1&query=');
      for (const a of d.activities) {
        expect(a.bookingUrl).toContain('https://www.google.com/maps/search/?api=1&query=');
      }
      for (const l of d.landmarks) {
        expect(l.bookingUrl).toContain('https://www.google.com/maps/search/?api=1&query=');
      }
    }
  });
});
