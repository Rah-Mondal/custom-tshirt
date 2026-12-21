import { Router } from 'express';
import { env } from './config/env';
import addressRoutes from './modules/addresses/address.routes';
import adminRoutes from './modules/admin/admin.routes';
import authRoutes from './modules/auth/auth.routes';
import cartRoutes from './modules/cart/cart.routes';
import adminCatalogRoutes from './modules/catalog/catalog.admin.routes';
import catalogRoutes from './modules/catalog/catalog.routes';
import customizationRoutes from './modules/customization/customization.routes';
import orderRoutes from './modules/orders/order.routes';
import paymentRoutes from './modules/payments/payment.routes';
import uploadRoutes from './modules/uploads/upload.routes';
import userRoutes from './modules/users/user.routes';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    success: true,
    message: `${env.store.name} API`,
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      catalog: '/api/products, /api/designs, /api/templates, /api/categories',
      cart: '/api/cart',
      customizer: '/api/customizations',
      orders: '/api/orders',
      payments: '/api/payments',
      admin: '/api/admin',
    },
  });
});

router.use('/auth', authRoutes);
router.use('/addresses', addressRoutes);
router.use('/account', userRoutes);
router.use('/cart', cartRoutes);
router.use('/customizations', customizationRoutes);
router.use('/orders', orderRoutes);
router.use('/payments', paymentRoutes);
router.use('/uploads', uploadRoutes);

// Everything behind the admin panel. Catalog CRUD first, then the rest —
// the two routers own distinct paths so order only matters for readability.
router.use('/admin', adminCatalogRoutes);
router.use('/admin', adminRoutes);

// Public catalog lives at the root of /api (/api/products, /api/designs, ...).
// Mounted last so it never shadows a more specific router above.
router.use('/', catalogRoutes);

export default router;
