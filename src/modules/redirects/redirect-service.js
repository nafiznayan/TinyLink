import createHttpError from 'http-errors';

import prisma from '../../config/database.js';

export const getRedirectLink = async shortCode => {
  const link = await prisma.link.findUnique({
    where: {
      shortCode,
    },
  });

  if (!link) {
    throw createHttpError(404, 'Short link not found');
  }

  if (!link.isActive) {
    throw createHttpError(410, 'Short link is disabled');
  }

  if (link.expiresAt && link.expiresAt <= new Date()) {
    throw createHttpError(410, 'Short link has expired');
  }

  return link;
};

export const recordClick = async ({ linkId, ip, userAgent, referer }) => {
  return prisma.click.create({
    data: {
      linkId,
      ip,
      userAgent,
      referer,
    },
  });
};
