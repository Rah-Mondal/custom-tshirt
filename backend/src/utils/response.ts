import { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export function ok<T>(res: Response, data: T, message = 'OK', meta?: Record<string, unknown>) {
  return res.status(200).json({ success: true, message, data, ...(meta ? { meta } : {}) });
}

export function created<T>(res: Response, data: T, message = 'Created') {
  return res.status(201).json({ success: true, message, data });
}

export function noContent(res: Response, message = 'Deleted') {
  return res.status(200).json({ success: true, message, data: null });
}

export function paginated<T>(res: Response, items: T[], meta: PaginationMeta, message = 'OK') {
  return res.status(200).json({ success: true, message, data: items, meta });
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;
  return {
    page,
    limit,
    total: Number(total),
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
