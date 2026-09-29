import { Router } from 'express';
import authRoutes from '../modules/auth/auth-routes.js';
import linkRoutes from '../modules/links/link-routes.js';
import redirectRoutes from '../modules/redirects/redirect-routes.js';

const router = Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to TinyLink API',
  });
});

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TinyLink API is healthy',
  });
});

router.use('/auth', authRoutes);
router.use('/links', linkRoutes);
router.use('/tinyLink', redirectRoutes);

export default router;
