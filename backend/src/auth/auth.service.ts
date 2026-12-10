import {
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { compare, hash } from 'bcrypt';
import { col, fn, where } from 'sequelize';
import { User } from '../db/models/user.model';
import { RoomService } from '../rooms/room.service';
import { BCRYPT_SALT_ROUNDS } from './constants/auth.constants';
import type { IAuthUser, ILoginResult, IRegisterResult } from './interfaces/auth.interface';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    private readonly jwtService: JwtService,
    private readonly roomService: RoomService,
  ) {}

  async register(username: string, password: string): Promise<IRegisterResult> {
    try {
      const existing = await this.findUserByUsername(username);
      if (existing) {
        throw new ConflictException('Username is already taken');
      }

      const passwordHash = await hash(password, BCRYPT_SALT_ROUNDS);
      const user = await this.userModel.create({ username, passwordHash });

      return {
        token: this.signToken(user),
        user: this.toAuthUser(user),
      };
    } catch (err: unknown) {
      if (!(err instanceof HttpException)) {
        this.logger.error(
          'Failed to register user',
          err instanceof Error ? err.stack : String(err),
        );
      }
      throw err;
    }
  }

  async login(username: string, password: string): Promise<ILoginResult> {
    try {
      const user = await this.findUserByUsername(username);
      if (!user) {
        throw new UnauthorizedException('Invalid username or password');
      }

      const valid = await compare(password, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedException('Invalid username or password');
      }

      return {
        token: this.signToken(user),
        user: this.toAuthUser(user),
        activeRoom: this.roomService.findActiveRoomByUserId(user.id),
      };
    } catch (err: unknown) {
      if (!(err instanceof HttpException)) {
        this.logger.error('Failed to log in user', err instanceof Error ? err.stack : String(err));
      }
      throw err;
    }
  }

  private findUserByUsername(username: string): Promise<User | null> {
    return this.userModel.findOne({
      where: where(fn('LOWER', col('username')), username.toLowerCase()),
    });
  }

  private toAuthUser(user: User): IAuthUser {
    return {
      id: user.id,
      username: user.username,
      createdAt: user.createdAt,
    };
  }

  private signToken(user: User): string {
    return this.jwtService.sign({ sub: user.id, username: user.username });
  }
}
