import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as controller from './auth.controller';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from './auth.schema';

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), controller.register);
router.post('/login', authLimiter, validateBody(loginSchema), controller.login);
router.post('/admin/login', authLimiter, validateBody(loginSchema), controller.adminLogin);
router.post('/refresh', validateBody(refreshSchema), controller.refresh);
router.post('/logout', optionalAuth, controller.logout);

router.post('/forgot-password', authLimiter, validateBody(forgotPasswordSchema), controller.forgotPassword);
router.post('/reset-password', authLimiter, validateBody(resetPasswordSchema), controller.resetPassword);

router.get('/me', requireAuth, controller.me);
router.patch('/me', requireAuth, validateBody(updateProfileSchema), controller.updateProfile);
router.post('/change-password', requireAuth, validateBody(changePasswordSchema), controller.changePassword);

export default router;
