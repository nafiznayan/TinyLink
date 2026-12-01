import { Router } from 'express';

import { register, login, getMe, logout } from './auth-controller.js';
import { UserSignUp, UserSignIn } from './auth-validation.js';

import { requestValidator } from '../../common/middleware/requestValidator.js';
import checkAuth from '../../common/middleware/checkAuth.js';
import { authRateLimiter, registerRateLimiter } from '../../common/middleware/rateLimiter.js';

const router = Router();

router.post(
  '/register',
  registerRateLimiter,
  requestValidator({
    body: UserSignUp,
  }),
  register
);

router.post(
  '/login',
  authRateLimiter,
  requestValidator({
    body: UserSignIn,
  }),
  login
);

router.post('/logout', logout);

router.get('/me', checkAuth(), getMe);

export default router;
