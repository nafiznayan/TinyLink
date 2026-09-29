import {
  createLink as createLinkService,
  getUserLinks as getUserLinksService,
  getLinkById as getLinkByIdService,
  updateLink as updateLinkService,
  deleteLink as deleteLinkService,
  getLinkAnalytics as getLinkAnalyticsService,
} from './link-service.js';

// Create a new link

export const createLink = async (req, res, next) => {
  try {
    const { originalUrl, shortCode, expiresAt } = req.body;

    const link = await createLinkService({
      userId: req.user.userId,
      originalUrl,
      shortCode,
      expiresAt,
    });

    res.status(201).json({
      success: true,
      data: {
        link,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get all links for the authenticated user
export const getUserLinks = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.validated.query;

    const result = await getUserLinksService({
      userId: req.user.userId,
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Get a link by ID for the authenticated user
export const getLinkById = async (req, res, next) => {
  try {
    const link = await getLinkByIdService({
      userId: req.user.userId,
      linkId: req.params.id,
    });

    res.status(200).json({
      success: true,
      data: {
        link,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Update a link by ID for the authenticated user
export const updateLink = async (req, res, next) => {
  try {
    const { originalUrl, shortCode, expiresAt, isActive } = req.body;

    const link = await updateLinkService({
      userId: req.user.userId,
      linkId: req.params.id,
      originalUrl,
      shortCode,
      expiresAt,
      isActive,
    });

    res.status(200).json({
      success: true,
      data: {
        link,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Delete a link by ID for the authenticated user
export const deleteLink = async (req, res, next) => {
  try {
    await deleteLinkService({
      userId: req.user.userId,
      linkId: req.params.id,
    });

    res.status(200).json({
      success: true,
      data: null,
      message: 'Link deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// Get analytics for a specific link
export const getAnalytics = async (req, res, next) => {
  try {
    const { page, limit } = req.validated.query;

    const analytics = await getLinkAnalyticsService({
      userId: req.user.userId,
      linkId: req.params.id,
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};
