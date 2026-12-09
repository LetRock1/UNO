import { Body, Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ACCESS_TOKEN_COOKIE_NAME } from '../common/constants/common.constants';
import { AuthService } from './auth.service';
import { AUTH_COOKIE_OPTIONS, CLEAR_AUTH_COOKIE_OPTIONS } from './constants/auth.constants';
import { LoginDto, RegisterDto } from './dto/auth-credentials.dto';
import type {
  ILoginResponse,
  ILogoutResponse,
  IRegisterResponse,
} from './interfaces/auth.interface';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<IRegisterResponse> {
    const { token, user } = await this.authService.register(body.username, body.password);
    res.cookie(ACCESS_TOKEN_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    return { user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ILoginResponse> {
    const { token, user, activeRoom } = await this.authService.login(body.username, body.password);
    res.cookie(ACCESS_TOKEN_COOKIE_NAME, token, AUTH_COOKIE_OPTIONS);
    return { user, activeRoom };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response): ILogoutResponse {
    res.clearCookie(ACCESS_TOKEN_COOKIE_NAME, CLEAR_AUTH_COOKIE_OPTIONS);
    return { ok: true };
  }
}
