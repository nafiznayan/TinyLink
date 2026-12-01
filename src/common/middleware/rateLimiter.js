import rateLimit from 'express-rate-limit';

// In-memory limiters, keyed by client IP (req.ip). Fine for a single instance; spec 08 moves
// them to a shared store so limits hold across several instances.
const rateLimitedBody = message => ({
  success: false,
  error: { code: 'RATE_LIMITED', message },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: rateLimitedBody('Too many authentication attempts. Please try again later.'),
});

// Slows down bulk account creation. 20/hour leaves room for shared networks (offices, campuses).
export const registerRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: rateLimitedBody('Too many registration attempts. Please try again later.'),
});
