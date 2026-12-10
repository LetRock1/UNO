import type { Request } from 'express';

export interface IAuthenticatedUser {
  id: string;
  username: string;
}

export interface IAuthenticatedRequest extends Request {
  user: IAuthenticatedUser;
}

export interface IJwtPayload {
  sub: string;
  username: string;
}

export interface IExtractTokenOptions {
  cookieToken?: string;
  cookieHeader?: string;
}
