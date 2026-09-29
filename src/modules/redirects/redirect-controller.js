import { getRedirectLink, recordClick } from './redirect-service.js';

export const redirectToOriginalUrl = async (req, res, next) => {
  try {
    const { shortCode } = req.params;

    const link = await getRedirectLink(shortCode);

    await recordClick({
      linkId: link.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      referer: req.get('referer'),
    });

    return res.redirect(302, link.originalUrl);
  } catch (error) {
    next(error);
  }
};
