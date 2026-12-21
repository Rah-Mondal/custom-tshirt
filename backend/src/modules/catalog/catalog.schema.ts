import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));
const boolish = z.union([z.boolean(), z.enum(['true', 'false'])]).transform((v) => v === true || v === 'true');

export const printAreaSchema = z.object({
  x: z.coerce.number().min(0).max(100),
  y: z.coerce.number().min(0).max(100),
  width: z.coerce.number().min(1).max(100),
  height: z.coerce.number().min(1).max(100),
});

/* ----------------------------- categories ----------------------------- */

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  description: optionalText(2000),
  imageUrl: optionalText(500),
  parentId: z.coerce.number().int().positive().nullable().optional(),
  sortOrder: z.coerce.number().int().default(0),
  isActive: boolish.default(true),
});

export const categoryUpdateSchema = categorySchema.partial();

/* ------------------------------ products ------------------------------ */

export const colorSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  colorName: z.string().trim().min(1, 'Colour name is required').max(60),
  colorHex: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Use a hex colour like #1F2A44'),
  frontImage: optionalText(500),
  backImage: optionalText(500),
  sortOrder: z.coerce.number().int().default(0),
  isActive: boolish.default(true),
});

export const variantSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  colorName: z.string().trim().max(60).optional(),
  size: z.string().trim().min(1).max(12),
  sku: optionalText(80),
  additionalPrice: z.coerce.number().min(0).default(0),
  stock: z.coerce.number().int().min(0).default(0),
  isActive: boolish.default(true),
});

export const productImageSchema = z.object({
  imageUrl: z.string().trim().min(1).max(500),
  colorName: z.string().trim().max(60).optional(),
  altText: optionalText(200),
  isPrimary: boolish.default(false),
  sortOrder: z.coerce.number().int().default(0),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(180),
  sku: optionalText(60),
  description: optionalText(5000),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  basePrice: z.coerce.number().min(0, 'Price cannot be negative'),
  salePrice: z.coerce.number().min(0).nullable().optional(),
  gender: z.enum(['men', 'women', 'unisex', 'kids']).default('unisex'),
  fabric: optionalText(80),
  fit: optionalText(60),
  sleeve: optionalText(60),
  neck: optionalText(60),
  gsm: z.coerce.number().int().min(0).max(1000).nullable().optional(),
  printAreaFront: printAreaSchema.nullable().optional(),
  printAreaBack: printAreaSchema.nullable().optional(),
  isCustomizable: boolish.default(true),
  isActive: boolish.default(true),
  isFeatured: boolish.default(false),
  metaTitle: optionalText(200),
  metaDescription: optionalText(400),
  colors: z.array(colorSchema).optional(),
  variants: z.array(variantSchema).optional(),
  images: z.array(productImageSchema).optional(),
});

export const productUpdateSchema = productSchema.partial();

export const productQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(12),
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(140).optional(),
  gender: z.enum(['men', 'women', 'unisex', 'kids']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  customizable: z.enum(['true', 'false']).optional(),
  featured: z.enum(['true', 'false']).optional(),
  status: z.enum(['active', 'inactive', 'all']).optional(),
  sort: z
    .enum(['newest', 'oldest', 'price_asc', 'price_desc', 'popular', 'rating', 'name'])
    .default('newest'),
});

/* ------------------------------- designs ------------------------------- */

export const designCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  icon: optionalText(80),
  imageUrl: optionalText(500),
  sortOrder: z.coerce.number().int().default(0),
  isActive: boolish.default(true),
});

export const designSchema = z.object({
  name: z.string().trim().min(2, 'Design name is required').max(180),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  imageUrl: z.string().trim().min(1, 'Artwork is required').max(500),
  thumbnailUrl: optionalText(500),
  tags: optionalText(500),
  price: z.coerce.number().min(0).default(0),
  isPremium: boolish.default(false),
  isActive: boolish.default(true),
});

export const designUpdateSchema = designSchema.partial();

export const designQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(140).optional(),
  premium: z.enum(['true', 'false']).optional(),
  source: z.enum(['library', 'user_upload', 'all']).optional(),
  status: z.enum(['active', 'inactive', 'all']).optional(),
  sort: z.enum(['newest', 'popular', 'name']).default('newest'),
});

/* ------------------------------ templates ------------------------------ */

export const designLayerSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(['image', 'text']),
  side: z.enum(['front', 'back']).default('front'),
  x: z.coerce.number().min(-50).max(150),
  y: z.coerce.number().min(-50).max(150),
  width: z.coerce.number().min(1).max(250),
  height: z.coerce.number().min(1).max(250),
  rotation: z.coerce.number().min(-360).max(360).default(0),
  opacity: z.coerce.number().min(0).max(1).default(1),
  zIndex: z.coerce.number().int().default(1),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  designId: z.coerce.number().int().positive().nullable().optional(),
  src: z.string().max(400_000).optional(),
  text: z.string().max(200).optional(),
  fontFamily: z.string().max(80).optional(),
  fontSize: z.coerce.number().min(4).max(400).optional(),
  fontWeight: z.string().max(20).optional(),
  fontStyle: z.string().max(20).optional(),
  color: z.string().max(20).optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  letterSpacing: z.coerce.number().min(-20).max(60).optional(),
  curve: z.coerce.number().min(-180).max(180).optional(),
});

export const designDataSchema = z.object({
  layers: z.array(designLayerSchema).max(40, 'A maximum of 40 layers is supported'),
});

export const templateSchema = z.object({
  name: z.string().trim().min(2, 'Template name is required').max(180),
  productId: z.coerce.number().int().positive('Pick a t-shirt'),
  colorId: z.coerce.number().int().positive().nullable().optional(),
  designData: designDataSchema,
  previewFront: optionalText(500),
  previewBack: optionalText(500),
  extraPrice: z.coerce.number().min(0).default(0),
  tags: optionalText(500),
  isFeatured: boolish.default(false),
  isActive: boolish.default(true),
  sortOrder: z.coerce.number().int().default(0),
});

export const templateUpdateSchema = templateSchema.partial();

export const templateQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(12),
  search: z.string().trim().max(120).optional(),
  productId: z.coerce.number().int().positive().optional(),
  featured: z.enum(['true', 'false']).optional(),
  status: z.enum(['active', 'inactive', 'all']).optional(),
  sort: z.enum(['curated', 'newest', 'price_asc', 'price_desc']).default('curated'),
});

export type ProductInput = z.infer<typeof productSchema>;
export type DesignInput = z.infer<typeof designSchema>;
export type TemplateInput = z.infer<typeof templateSchema>;
export type ProductQuery = z.infer<typeof productQuerySchema>;
export type DesignQuery = z.infer<typeof designQuerySchema>;
export type TemplateQuery = z.infer<typeof templateQuerySchema>;
