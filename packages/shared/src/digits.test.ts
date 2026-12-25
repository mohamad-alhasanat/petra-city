import { describe, expect, it } from 'vitest';
import { westernDigits } from './digits.ts';

describe('digits typed on an Arabic keyboard (Q341, 2026-12-25)', () => {
  it('reads Arabic-Indic and Persian digits as 0–9, and leaves the rest as it is', () => {
    expect(westernDigits('١٠٠')).toBe('100');
    expect(westernDigits('٠٧٩١٢٣٤٥٦٧')).toBe('0791234567');
    expect(westernDigits('۲۰')).toBe('20');
    expect(westernDigits('٢٥ JOD')).toBe('25 JOD');
    expect(westernDigits('Petra 7')).toBe('Petra 7');
    expect(westernDigits('البتراء')).toBe('البتراء');
  });
});
