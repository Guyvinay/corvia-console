import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { createTraceHeaders } from '../utils/trace-headers.util';

const INTERNAL_BASES = [
  environment.authUrl,
  environment.formUrl,
  environment.recordsUrl,
  environment.emailUrl,
  environment.aiUrl,
  environment.linksUrl,
].filter((u): u is string => Boolean(u));

function isInternalApiRequest(url: string): boolean {
  if (url.startsWith('/')) return true;
  return INTERNAL_BASES.some((base) => url.startsWith(base));
}

export const traceInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isInternalApiRequest(req.url) || req.headers.has('X-Trace-Id')) {
    return next(req);
  }

  return next(req.clone({ setHeaders: createTraceHeaders() }));
};
