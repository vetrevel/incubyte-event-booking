import { describe, expect, it } from 'vitest';
import { fromIstDateTimeLocal, toIstDateTimeLocal } from '../lib/dateTime';

describe('F4 — IST datetime-local conversion helpers', () => {
  it('formats an ISO timestamp into Asia/Kolkata YYYY-MM-DDTHH:mm regardless of local timezone', () => {
    // 13:30 UTC == 19:00 IST (+05:30)
    expect(toIstDateTimeLocal('2030-07-15T13:30:00.000Z')).toBe(
      '2030-07-15T19:00',
    );
    // 20:00 UTC == 01:30 IST next calendar day
    expect(toIstDateTimeLocal('2030-07-15T20:00:00.000Z')).toBe(
      '2030-07-16T01:30',
    );
  });

  it('converts YYYY-MM-DDTHH:mm in IST to an ISO string with explicit +05:30 offset', () => {
    const iso = fromIstDateTimeLocal('2030-07-15T19:00');
    expect(iso).toBe('2030-07-15T19:00:00.000+05:30');
    expect(Date.parse(iso!)).toBe(Date.parse('2030-07-15T13:30:00.000Z'));
  });

  it('rejects malformed strings and invalid calendar dates such as Feb 30', () => {
    expect(fromIstDateTimeLocal('')).toBeNull();
    expect(fromIstDateTimeLocal('not-a-date')).toBeNull();
    expect(fromIstDateTimeLocal('2030-02-30T10:00')).toBeNull();
    expect(fromIstDateTimeLocal('2030-04-31T10:00')).toBeNull();
    expect(fromIstDateTimeLocal('2030-07-15T25:00')).toBeNull();
  });

  it('round-trips a UTC instant through IST datetime-local cleanly', () => {
    const originalIso = '2030-11-01T18:45:00.000Z';
    const localInput = toIstDateTimeLocal(originalIso);
    expect(localInput).toBe('2030-11-02T00:15');
    const convertedIso = fromIstDateTimeLocal(localInput);
    expect(convertedIso).toBe('2030-11-02T00:15:00.000+05:30');
    expect(Date.parse(convertedIso!)).toBe(Date.parse(originalIso));
  });
});
