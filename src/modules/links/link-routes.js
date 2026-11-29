import { Router } from 'express';

import checkAuth from '../../common/middleware/checkAuth.js';
import { requestValidator } from '../../common/middleware/requestValidator.js';

import { CreateLink, ListLinks, LinkId, UpdateLink } from './link-validation.js';
import {
  createLink,
  getUserLinks,
  getLinkById,
  updateLink,
  deleteLink,
  getAnalytics,
} from './link-controller.js';

const router = Router();

router.post(
  '/',
  checkAuth(),
  requestValidator({
    body: CreateLink,
  }),
  createLink
);

router.get(
  '/',
  checkAuth(),
  requestValidator({
    query: ListLinks,
  }),
  getUserLinks
);

router.get(
  '/:id',
  checkAuth(),
  requestValidator({
    params: LinkId,
  }),
  getLinkById
);

router.patch(
  '/:id',
  checkAuth(),
  requestValidator({
    params: LinkId,
    body: UpdateLink,
  }),
  updateLink
);

router.delete(
  '/:id',
  checkAuth(),
  requestValidator({
    params: LinkId,
  }),
  deleteLink
);

router.get(
  '/:id/analytics',
  checkAuth(),
  requestValidator({
    params: LinkId,
    query: ListLinks,
  }),
  getAnalytics
);

export default router;
