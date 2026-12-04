import { Body, Controller, Post, Res } from '@nestjs/common';
import { AuthService } from './auth.service';

const isProd = process.env.NODE_ENV === 'production';

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
  secure: isProd,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(
    @Body() body: { username: string; password: string },
    @Res({ passthrough: true }) res: any,
  ) {
    const { token, user } = await this.authService.register(body?.username, body?.password);
    res.cookie('access_token', token, COOKIE_OPTIONS);
    return { user, token };
  }

  @Post('login')
  async login(
    @Body() body: { username: string; password: string },
    @Res({ passthrough: true }) res: any,
  ) {
    const { token, user, activeRoom } = await this.authService.login(
      body?.username,
      body?.password,
    );
    res.cookie('access_token', token, COOKIE_OPTIONS);
    return { user, activeRoom, token };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: any) {
    res.clearCookie('access_token', {
      httpOnly: true,
      sameSite: isProd ? 'none' : 'lax',
      secure: isProd,
      path: '/',
    });
    return { ok: true };
  }
}