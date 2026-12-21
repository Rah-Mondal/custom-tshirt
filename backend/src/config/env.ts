import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function str(key: string, fallback?: string): string {
  const value = process.env[key];
  if (value === undefined || value === '') {
    return fallback ?? '';
  }
  return value;
}

function num(key: string, fallback: number): number {
  const value = Number(process.env[key]);
  return Number.isFinite(value) ? value : fallback;
}

function bool(key: string, fallback = false): boolean {
  const value = process.env[key];
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function list(key: string, fallback: string[] = []): string[] {
  const value = process.env[key];
  if (!value) return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export const env = {
  nodeEnv: str('NODE_ENV', 'development'),
  isProd: str('NODE_ENV', 'development') === 'production',
  port: num('PORT', 5000),
  apiPublicUrl: str('API_PUBLIC_URL', 'http://localhost:5000').replace(/\/$/, ''),
  userAppUrl: str('USER_APP_URL', 'http://localhost:3000').replace(/\/$/, ''),
  adminAppUrl: str('ADMIN_APP_URL', 'http://localhost:3001').replace(/\/$/, ''),
  corsOrigins: list('CORS_ORIGINS', ['http://localhost:3000', 'http://localhost:3001']),

  db: {
    host: str('DB_HOST', 'localhost'),
    port: num('DB_PORT', 3306),
    user: str('DB_USER', 'root'),
    password: str('DB_PASSWORD', ''),
    database: str('DB_NAME', 'custom_tshirt'),
    connectionLimit: num('DB_CONNECTION_LIMIT', 10),
  },

  jwt: {
    accessSecret: str('JWT_ACCESS_SECRET', 'dev-access-secret-change-me'),
    refreshSecret: str('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me'),
    accessExpiresIn: str('JWT_ACCESS_EXPIRES_IN', '1d'),
    refreshExpiresIn: str('JWT_REFRESH_EXPIRES_IN', '30d'),
  },
  bcryptRounds: num('BCRYPT_SALT_ROUNDS', 10),

  razorpay: {
    keyId: str('RAZORPAY_KEY_ID', ''),
    keySecret: str('RAZORPAY_KEY_SECRET', ''),
    webhookSecret: str('RAZORPAY_WEBHOOK_SECRET', ''),
    get enabled(): boolean {
      return Boolean(str('RAZORPAY_KEY_ID', '') && str('RAZORPAY_KEY_SECRET', ''));
    },
  },
  currency: str('CURRENCY', 'INR'),

  pricing: {
    shippingFlatRate: num('SHIPPING_FLAT_RATE', 49),
    freeShippingAbove: num('FREE_SHIPPING_ABOVE', 999),
    taxPercent: num('TAX_PERCENT', 5),
    customizationFee: num('CUSTOMIZATION_FEE', 0),
    enableCod: bool('ENABLE_COD', true),
    codFee: num('COD_FEE', 0),
  },

  uploadDir: str('UPLOAD_DIR', 'uploads'),
  invoiceDir: str('INVOICE_DIR', 'invoices'),
  maxFileSizeBytes: num('MAX_FILE_SIZE_MB', 8) * 1024 * 1024,

  store: {
    name: str('STORE_NAME', 'Teeverse'),
    legalName: str('STORE_LEGAL_NAME', 'Teeverse Apparel Pvt Ltd'),
    email: str('STORE_EMAIL', 'support@teeverse.test'),
    phone: str('STORE_PHONE', ''),
    line1: str('STORE_ADDRESS_LINE1', ''),
    line2: str('STORE_ADDRESS_LINE2', ''),
    city: str('STORE_CITY', ''),
    state: str('STORE_STATE', ''),
    pincode: str('STORE_PINCODE', ''),
    country: str('STORE_COUNTRY', 'India'),
    gstin: str('STORE_GSTIN', ''),
    invoicePrefix: str('INVOICE_PREFIX', 'INV'),
    orderPrefix: str('ORDER_PREFIX', 'TV'),
  },

  mail: {
    host: str('SMTP_HOST', ''),
    port: num('SMTP_PORT', 587),
    secure: bool('SMTP_SECURE', false),
    user: str('SMTP_USER', ''),
    password: str('SMTP_PASSWORD', ''),
    from: str('MAIL_FROM', 'Teeverse <no-reply@teeverse.test>'),
    get enabled(): boolean {
      return Boolean(str('SMTP_HOST', '') && str('SMTP_USER', ''));
    },
  },

  seed: {
    adminName: str('SEED_ADMIN_NAME', 'Store Admin'),
    adminEmail: str('SEED_ADMIN_EMAIL', 'admin@teeverse.test'),
    adminPassword: str('SEED_ADMIN_PASSWORD', 'Admin@12345'),
  },
};

/** Warn loudly at boot when something important is missing. */
export function validateEnv(): void {
  const warnings: string[] = [];
  if (!process.env.JWT_ACCESS_SECRET) warnings.push('JWT_ACCESS_SECRET is not set — using an insecure default.');
  if (!process.env.JWT_REFRESH_SECRET) warnings.push('JWT_REFRESH_SECRET is not set — using an insecure default.');
  if (!env.razorpay.enabled) {
    warnings.push(
      'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are empty — online payments are disabled until you fill them in .env (Cash on Delivery still works).',
    );
  } else if (!env.razorpay.webhookSecret) {
    warnings.push('RAZORPAY_WEBHOOK_SECRET is empty — webhook signature verification will be skipped.');
  }
  if (warnings.length) {
    console.warn('\n[env] Configuration warnings:');
    warnings.forEach((w) => console.warn('  • ' + w));
    console.warn('');
  }
}
