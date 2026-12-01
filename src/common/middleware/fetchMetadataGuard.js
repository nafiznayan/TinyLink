import createHttpError from 'http-errors';

// CSRF defense in depth (the first layer is the SameSite=Strict auth cookie).
//
// Browsers add `Sec-Fetch-Site` to every request, saying where it came from: same-origin,
// same-site, cross-site, or none (typed into the address bar / bookmark). A state-changing request
// started by another website is exactly what CSRF looks like, so it's rejected before any handler
// or body parser runs. Requests without the header (curl, servers, mobile apps) can't carry a
// victim's browser cookies, so they're not a CSRF risk and are let through.
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export default function fetchMetadataGuard(req, res, next) {
  const isCrossSite = req.get('sec-fetch-site')?.toLowerCase() === 'cross-site';

  if (isCrossSite && STATE_CHANGING_METHODS.has(req.method)) {
    return next(createHttpError(403, 'Cross-site request rejected'));
  }

  next();
}
