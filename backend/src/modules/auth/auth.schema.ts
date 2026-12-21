import { z } from 'zod';

export const addressInputSchema = z.object({
  label: z.string().trim().max(40).default('Home'),
  fullName: z.string().trim().min(2, 'Name is too short').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s-]{8,20}$/, 'Enter a valid phone number'),
  alternatePhone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s-]{8,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('')),
  line1: z.string().trim().min(4, 'Address is too short').max(255),
  line2: z.string().trim().max(255).optional().or(z.literal('')),
  landmark: z.string().trim().max(160).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{4,10}$/, 'Enter a valid PIN code'),
  country: z.string().trim().max(80).default('India'),
  isDefault: z.boolean().default(false),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(190),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s-]{8,20}$/, 'Enter a valid phone number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password is too long')
    .regex(/[a-zA-Z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a number'),
  /** Collected during sign-up so the shopper lands on checkout ready to pay. */
  address: addressInputSchema.optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Please enter your password'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[a-zA-Z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a number'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Reset link is invalid'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[a-zA-Z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a number'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s-]{8,20}$/, 'Enter a valid phone number')
    .optional(),
  avatarUrl: z.string().trim().max(500).optional().or(z.literal('')),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AddressInput = z.infer<typeof addressInputSchema>;
