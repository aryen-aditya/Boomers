import { describe, expect, it } from 'vitest';
import { DESTINATIONS, REF_PARAM } from './destinations';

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

  it('appends ?ref=midnight-debuggers to every outbound bucketlistt.com link', () => {
    for (const d of DESTINATIONS) {
      expect(d.bookingUrl).toContain(REF_PARAM);
      for (const a of d.activities) {
        expect(a.bookingUrl).toContain(REF_PARAM);
      }
      for (const l of d.landmarks) {
        expect(l.bookingUrl).toContain(REF_PARAM);
      }
    }
  });
});
