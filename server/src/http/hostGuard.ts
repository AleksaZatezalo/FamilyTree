import type { RequestHandler } from 'express';
import type { ApiErrorBody } from '@familytree/shared';

export const DEFAULT_ALLOWED_HOSTS = ['localhost', '127.0.0.1', '[::1]'] as const;

const hostOf = (hostHeader: string) => {
  try {
    return new URL(`http://${hostHeader}`).hostname.toLowerCase();
  } catch {
    return undefined;
  }
};

const originHostOf = (origin: string) => {
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return undefined;
  }
};

const errorBody = (code: string, message: string): ApiErrorBody => ({ error: { code, message } });

/**
 * The app has no login and is meant to be used from the machine it runs on. Rejecting unknown
 * `Host` and `Origin` headers stops DNS-rebinding and cross-site requests from reaching it.
 */
export function hostGuard(allowedHosts: readonly string[]): RequestHandler {
  const allowed = new Set(allowedHosts.map((host) => host.toLowerCase()));

  return (req, res, next) => {
    const host = req.headers.host ? hostOf(req.headers.host) : undefined;
    if (!host || !allowed.has(host)) {
      res
        .status(421)
        .json(errorBody('HOST_NOT_ALLOWED', 'This host name is not allowed (see ALLOWED_HOSTS)'));
      return;
    }

    const origin = req.headers.origin;
    if (origin !== undefined) {
      const originHost = originHostOf(origin);
      if (!originHost || !allowed.has(originHost)) {
        res
          .status(403)
          .json(errorBody('ORIGIN_NOT_ALLOWED', 'Cross-origin requests are not allowed'));
        return;
      }
    }

    next();
  };
}
