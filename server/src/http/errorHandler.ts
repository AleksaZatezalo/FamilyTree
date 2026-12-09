import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@familytree/shared';
import { HttpError } from './errors';

function send(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: ApiErrorBody['error']['details'],
) {
  const body: ApiErrorBody = { error: { code, message, ...(details ? { details } : {}) } };
  res.status(status).json(body);
}

const hasStringProperty = <K extends string>(value: unknown, key: K): value is Record<K, string> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Record<K, unknown>)[key] === 'string';

export const notFoundHandler: RequestHandler = (_req, res) => {
  send(res, 404, 'NOT_FOUND', 'Route not found');
};

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (error instanceof ZodError) {
      send(
        res,
        400,
        'VALIDATION_ERROR',
        'The request is invalid',
        error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
      );
      return;
    }

    if (error instanceof HttpError) {
      send(res, error.status, error.code, error.message);
      return;
    }

    // body-parser failures: malformed JSON, oversized or unsupported bodies.
    if (hasStringProperty(error, 'type') && error.type.startsWith('entity.')) {
      if (error.type === 'entity.too.large') {
        send(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
      } else if (error.type === 'entity.parse.failed') {
        send(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
      } else {
        send(res, 400, 'BAD_REQUEST', 'Request body could not be read');
      }
      return;
    }

    // Prisma's known request errors carry a P-code.
    if (hasStringProperty(error, 'code') && /^P\d{4}$/.test(error.code)) {
      if (error.code === 'P2025') {
        send(res, 404, 'NOT_FOUND', 'The requested record does not exist');
        return;
      }
      if (error.code === 'P2002' || error.code === 'P2003') {
        send(res, 409, 'CONFLICT', 'The change conflicts with existing data');
        return;
      }
    }

    logger.error({ err: error, method: req.method, url: req.originalUrl }, 'Unhandled error');
    send(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
  };
}
