import { Router } from 'express';

import { redirectToOriginalUrl } from './redirect-controller.js';

const router = Router();

router.get('/:shortCode', redirectToOriginalUrl);

export default router;
