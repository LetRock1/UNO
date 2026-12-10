import type { CookieOptions } from 'express';

const IS_PROD = process.env.NODE_ENV === 'production';

export const BCRYPT_SALT_ROUNDS = 10;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const PASSWORD_MIN_LENGTH = 6;
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

export const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: IS_PROD ? 'none' : 'lax',
  secure: IS_PROD,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const CLEAR_AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: IS_PROD ? 'none' : 'lax',
  secure: IS_PROD,
  path: '/',
};
