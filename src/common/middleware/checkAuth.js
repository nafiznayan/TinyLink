import createHTTPError from 'http-errors';
import { verifyToken } from '../utils/jwt-utils.js';

const checkAuth = types => {
  return async (req, res, next) => {
    // console.log(req.url);
    try {
      let token = req.signedCookies.token;

      if (!token) throw createHTTPError(401, 'Token is required');

      const { userId, role } = await verifyToken(token);

      req.user = { userId, role };

      if (!types || !types.length) {
        return next();
      }

      if (!types.includes(role)) {
        throw createHTTPError(403, 'You are not authorized');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export default checkAuth;
