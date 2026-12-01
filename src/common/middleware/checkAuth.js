import createHttpError from 'http-errors';

import { verifyToken } from '../utils/jwt-utils.js';

// Requires a valid auth cookie and exposes the caller as req.user = { userId }.
// (Roles were removed in spec 01: nothing used them. Add them back with a spec when needed.)
const checkAuth = () => async (req, res, next) => {
  try {
    const token = req.signedCookies.token;

    if (!token) throw createHttpError(401, 'Token is required');

    const { userId } = await verifyToken(token);

    req.user = { userId };

    next();
  } catch (error) {
    next(error);
  }
};

export default checkAuth;
