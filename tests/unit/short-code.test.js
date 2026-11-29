import { describe, expect, it } from 'vitest';

import { generateShortCode } from '../../src/common/utils/short-code.js';

describe('generateShortCode', () => {
  it('AC-28: returns 7 characters from [0-9A-Za-z] by default', () => {
    // Many samples, because the output is random: one lucky sample proves little.
    for (let i = 0; i < 500; i++) {
      expect(generateShortCode()).toMatch(/^[0-9A-Za-z]{7}$/);
    }
  });

  it('AC-28: returns n characters when called with n', () => {
    expect(generateShortCode(12)).toMatch(/^[0-9A-Za-z]{12}$/);
    expect(generateShortCode(3)).toMatch(/^[0-9A-Za-z]{3}$/);
  });

  it('AC-28: produces different codes on successive calls', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateShortCode()));

    expect(codes.size).toBe(200);
  });
});
