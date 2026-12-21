import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer, { FileFilterCallback } from 'multer';
import { Request } from 'express';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

const ALLOWED_MIME = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
];

const FOLDERS = ['products', 'designs', 'categories', 'previews', 'user-uploads', 'misc'];

export const UPLOAD_ROOT = path.resolve(process.cwd(), env.uploadDir);
export const INVOICE_ROOT = path.resolve(process.cwd(), env.invoiceDir);

/** Creates the upload folders on boot so the first request never fails. */
export function ensureStorageDirs(): void {
  FOLDERS.forEach((folder) => fs.mkdirSync(path.join(UPLOAD_ROOT, folder), { recursive: true }));
  fs.mkdirSync(INVOICE_ROOT, { recursive: true });
}

function destinationFor(req: Request): string {
  const requested = String(req.query.folder || req.body?.folder || 'misc');
  const safe = FOLDERS.includes(requested) ? requested : 'misc';
  return path.join(UPLOAD_ROOT, safe);
}

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const dir = destinationFor(req as Request);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const base = path
      .basename(file.originalname, path.extname(file.originalname))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    cb(null, `${base || 'file'}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});

function fileFilter(_req: Request, file: Express.Multer.File, cb: FileFilterCallback) {
  if (!ALLOWED_MIME.includes(file.mimetype)) {
    return cb(ApiError.badRequest('Only PNG, JPG, WEBP, GIF or SVG images are allowed'));
  }
  cb(null, true);
}

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.maxFileSizeBytes, files: 10 },
});

/** Converts a stored absolute disk path to the public relative path we persist. */
export function toPublicPath(file: Express.Multer.File): string {
  const relative = path.relative(path.resolve(process.cwd()), file.path);
  return relative.split(path.sep).join('/');
}

/** Saves a base64 data URL (canvas previews come in this shape) to disk. */
export function saveDataUrl(dataUrl: string, folder = 'previews', prefix = 'preview'): string {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(dataUrl);
  if (!match) throw ApiError.badRequest('Invalid image data');
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength > env.maxFileSizeBytes) {
    throw ApiError.badRequest('Preview image is too large');
  }
  const safeFolder = FOLDERS.includes(folder) ? folder : 'misc';
  const dir = path.join(UPLOAD_ROOT, safeFolder);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(dir, filename), buffer);
  return `${env.uploadDir}/${safeFolder}/${filename}`;
}

/** Best-effort removal of a previously uploaded file. */
export function removeUpload(relativePath: string | null | undefined): void {
  if (!relativePath || /^https?:\/\//i.test(relativePath)) return;
  const target = path.resolve(process.cwd(), relativePath);
  if (!target.startsWith(UPLOAD_ROOT)) return;
  fs.promises.unlink(target).catch(() => undefined);
}
