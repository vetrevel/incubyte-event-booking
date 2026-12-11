import { describe, expect, it } from 'vitest';
import { formatDateTimeIST, formatPriceINR } from '../lib/format';

describe('format utilities', () => {
  it('formats UTC ISO timestamps in Asia/Kolkata with an IST label', () => {
    const formatted = formatDateTimeIST('2030-06-15T18:30:00.000Z');
    expect(formatted).toContain('16');
    expect(formatted).toContain('Jun');
    expect(formatted).toContain('2030');
    expect(formatted).toMatch(/12:00|00:00/);
    expect(formatted).toContain('IST');
  });

  it('formats Date instances in Asia/Kolkata with IST suffix', () => {
    const date = new Date('2030-11-01T13:30:00.000Z');
    const formatted = formatDateTimeIST(date);
    expect(formatted).toContain('Nov');
    expect(formatted).toContain('2030');
    expect(formatted).toMatch(/7:00\s*pm|19:00/i);
    expect(formatted.endsWith('IST')).toBe(true);
  });

  it('formats prices using en-IN INR currency formatting', () => {
    expect(formatPriceINR(0)).toBe('₹0.00');
    expect(formatPriceINR(499.5)).toBe('₹499.50');
    expect(formatPriceINR(123456.75)).toBe('₹1,23,456.75');
  });
});
