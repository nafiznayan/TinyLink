import { describe, expect, it, vi } from 'vitest';

import checkAuth from '../../src/common/middleware/checkAuth.js';
import { signToken } from '../../src/common/utils/jwt-utils.js';

const run = async req => {
  const next = vi.fn();
  await checkAuth()(req, {}, next);
  return next;
};

describe('checkAuth', () => {
  it('AC-23: takes no arguments (no role parameter)', () => {
    expect(checkAuth).toHaveLength(0);
  });

  it('AC-23: sets req.user to exactly { userId } for a valid token', async () => {
    const req = {
      signedCookies: { token: await signToken({ userId: 'u1' }, { expiresIn: '1h' }) },
    };

    const next = await run(req);

    expect(next).toHaveBeenCalledWith();
    // toStrictEqual, not toEqual: toEqual would ignore a leftover `role: undefined` key.
    expect(req.user).toStrictEqual({ userId: 'u1' });
  });

  it('AC-23: passes a 401 to next when there is no token', async () => {
    const req = { signedCookies: {} };

    const next = await run(req);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 401 }));
    expect(req.user).toBeUndefined();
  });
});
