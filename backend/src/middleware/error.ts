import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} does not exist`));
}

interface MysqlError extends Error {
  code?: string;
  errno?: number;
  sqlMessage?: string;
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let statusCode = 500;
  let message = 'Something went wrong on our side';
  let code = 'INTERNAL_ERROR';
  let details: unknown;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 422;
    code = 'UNPROCESSABLE';
    message = 'Please check the highlighted fields';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    code = err.code;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. Maximum allowed size is ${Math.round(env.maxFileSizeBytes / (1024 * 1024))} MB.`
        : `Upload failed: ${err.message}`;
  } else if (err instanceof Error) {
    const mysqlError = err as MysqlError;
    switch (mysqlError.code) {
      case 'ER_DUP_ENTRY':
        statusCode = 409;
        code = 'CONFLICT';
        message = 'That record already exists';
        break;
      case 'ER_NO_REFERENCED_ROW_2':
      case 'ER_NO_REFERENCED_ROW':
        statusCode = 400;
        code = 'INVALID_REFERENCE';
        message = 'A referenced record does not exist';
        break;
      case 'ER_ROW_IS_REFERENCED_2':
        statusCode = 409;
        code = 'IN_USE';
        message = 'This record is used elsewhere and cannot be deleted';
        break;
      case 'ECONNREFUSED':
      case 'ER_ACCESS_DENIED_ERROR':
      case 'ER_BAD_DB_ERROR':
        statusCode = 503;
        code = 'DATABASE_UNAVAILABLE';
        message =
          'Cannot reach the database. Check your DB_* values in backend/.env and that MySQL is running.';
        break;
      default:
        message = env.isProd ? message : mysqlError.message;
    }
  }

  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    code,
    ...(details ? { errors: details } : {}),
    ...(env.isProd ? {} : { stack: err instanceof Error ? err.stack : undefined }),
  });
}
