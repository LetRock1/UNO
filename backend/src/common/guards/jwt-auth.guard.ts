import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ACCESS_TOKEN_COOKIE_NAME } from '../constants/common.constants';
import type { IAuthenticatedRequest, IJwtPayload } from '../interfaces/common.interface';
import { extractAuthToken } from '../utils/token.util';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<IAuthenticatedRequest>();
    const rawCookie = req.cookies?.[ACCESS_TOKEN_COOKIE_NAME];
    const token = extractAuthToken({
      cookieToken: typeof rawCookie === 'string' ? rawCookie : undefined,
    });

    if (!token) {
      throw new UnauthorizedException('Not authenticated');
    }

    try {
      const payload = this.jwtService.verify<IJwtPayload>(token);
      req.user = { id: payload.sub, username: payload.username };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
  }
}
