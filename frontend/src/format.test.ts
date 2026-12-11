import { describe, expect, it } from 'vitest';
import { formatAmount } from '@mesigo/shared';
import { messages } from './i18n/messages';
import { formatWhen } from './format';

describe('presentation', () => {
  it('uses the same keys in Gujarati and English', () => {
    expect(Object.keys(messages.gu).sort()).toEqual(Object.keys(messages.en).sort());
    for (const value of Object.values(messages.gu)) expect(value.length).toBeGreaterThan(0);
    for (const value of Object.values(messages.en)) expect(value.length).toBeGreaterThan(0);
  });

  it('keeps amounts numeric when the language changes', () => {
    expect(formatAmount('100')).toBe('100.00');
    expect(formatAmount('25.5')).toBe('25.50');
    expect(formatWhen('2026-12-11T12:00:00.000Z', 'en')).toBe('11 December 2026');
    expect(formatWhen('2026-12-11T12:00:00.000Z', 'gu')).toBe('11 ડિસેમ્બર 2026');
    expect(formatWhen('2026-12-11T20:00:00.000Z', 'en')).toBe('12 December 2026');
  });
});
