import { Router } from 'express';
import {
  googleAuthController,
  loginController,
  logoutController,
  meController,
  registerController,
  updateProfileController,
} from '../controllers/auth.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { authRateLimiter } from '../middlewares/rateLimit.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  googleAuthSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validators/auth.validator';

const authRouter = Router();

authRouter.post('/register', authRateLimiter, validate({ body: registerSchema }), registerController);
authRouter.post('/login', authRateLimiter, validate({ body: loginSchema }), loginController);
authRouter.post('/google', authRateLimiter, validate({ body: googleAuthSchema }), googleAuthController);
authRouter.post('/logout', requireAuth, logoutController);
authRouter.get('/me', requireAuth, meController);
authRouter.patch(
  '/profile',
  requireAuth,
  validate({ body: updateProfileSchema }),
  updateProfileController,
);

export { authRouter };
