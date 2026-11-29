import createHttpError from 'http-errors';

import prisma from '../../config/database.js';
import { generateShortCode } from '../../common/utils/short-code.js';

const MAX_GENERATION_ATTEMPTS = 5;

// Create a new link

export const createLink = async ({ userId, originalUrl, shortCode, expiresAt }) => {
  if (expiresAt) {
    const expirationDate = new Date(expiresAt);

    if (expirationDate <= new Date()) {
      throw createHttpError(422, 'Expiration date must be in the future');
    }
  }

  if (shortCode) {
    return createCustomLink({
      userId,
      originalUrl,
      shortCode,
      expiresAt,
    });
  }

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    const generatedShortCode = generateShortCode();

    try {
      return await prisma.link.create({
        data: {
          userId,
          originalUrl,
          shortCode: generatedShortCode,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        },
      });
    } catch (error) {
      if (error.code !== 'P2002' || !error.meta?.target?.includes('shortCode')) {
        throw error;
      }
    }
  }

  throw createHttpError(503, 'Unable to generate a unique short code');
};

// Create a new link with a custom short code
const createCustomLink = async ({ userId, originalUrl, shortCode, expiresAt }) => {
  try {
    return await prisma.link.create({
      data: {
        userId,
        originalUrl,
        shortCode,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    });
  } catch (error) {
    if (error.code === 'P2002' && error.meta?.target?.includes('shortCode')) {
      throw createHttpError(409, 'Short code is already in use');
    }

    throw error;
  }
};

// Get user links

export const getUserLinks = async ({ userId, page, limit }) => {
  const skip = (page - 1) * limit;

  const [links, total] = await prisma.$transaction([
    prisma.link.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
      skip,
      take: limit,
    }),

    prisma.link.count({
      where: {
        userId,
      },
    }),
  ]);

  return {
    links,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get a link by ID for a specific user
export const getLinkById = async ({ userId, linkId }) => {
  const link = await prisma.link.findFirst({
    where: {
      id: linkId,
      userId,
    },
  });

  if (!link) {
    throw createHttpError(404, 'Link not found');
  }

  return link;
};

// Update a link by ID for a specific user
export const updateLink = async ({
  userId,
  linkId,
  originalUrl,
  shortCode,
  expiresAt,
  isActive,
}) => {
  const existingLink = await prisma.link.findFirst({
    where: {
      id: linkId,
      userId,
    },
  });

  if (!existingLink) {
    throw createHttpError(404, 'Link not found');
  }

  if (expiresAt) {
    const expirationDate = new Date(expiresAt);

    if (expirationDate <= new Date()) {
      throw createHttpError(422, 'Expiration date must be in the future');
    }
  }

  try {
    return await prisma.link.update({
      where: {
        id: linkId,
      },
      data: {
        ...(originalUrl !== undefined && {
          originalUrl,
        }),

        ...(shortCode !== undefined && {
          shortCode,
        }),

        ...(expiresAt !== undefined && {
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        }),

        ...(isActive !== undefined && {
          isActive,
        }),
      },
    });
  } catch (error) {
    if (error.code === 'P2002' && error.meta?.target?.includes('shortCode')) {
      throw createHttpError(409, 'Short code is already in use');
    }

    throw error;
  }
};

// Delete

export const deleteLink = async ({ userId, linkId }) => {
  const existingLink = await prisma.link.findFirst({
    where: {
      id: linkId,
      userId,
    },
  });

  if (!existingLink) {
    throw createHttpError(404, 'Link not found');
  }

  await prisma.link.delete({
    where: {
      id: linkId,
    },
  });
};

// Get link analytics
export const getLinkAnalytics = async ({ userId, linkId, page, limit }) => {
  const link = await prisma.link.findFirst({
    where: {
      id: linkId,
      userId,
    },
  });

  if (!link) {
    throw createHttpError(404, 'Link not found');
  }

  const skip = (page - 1) * limit;

  const [clicks, totalClicks] = await prisma.$transaction([
    prisma.click.findMany({
      where: {
        linkId,
      },
      orderBy: {
        clickedAt: 'desc',
      },
      skip,
      take: limit,
    }),

    prisma.click.count({
      where: {
        linkId,
      },
    }),
  ]);

  return {
    totalClicks,
    clicks,
    pagination: {
      page,
      limit,
      total: totalClicks,
      totalPages: Math.ceil(totalClicks / limit),
    },
  };
};
