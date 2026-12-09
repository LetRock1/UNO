import { ACCESS_TOKEN_COOKIE_NAME } from '../constants/common.constants';
import type { IExtractTokenOptions } from '../interfaces/common.interface';

export function parseCookieValue(cookieHeader: string, name: string): string | null {
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function extractAuthToken(options: IExtractTokenOptions): string | null {
  if (options.cookieToken) {
    return options.cookieToken;
  }
  if (options.cookieHeader) {
    return parseCookieValue(options.cookieHeader, ACCESS_TOKEN_COOKIE_NAME);
  }
  return null;
}
