import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import * as bcrypt from 'bcrypt';
import { col, fn, where } from 'sequelize';
import { User } from '../db/models/user.model';
import { RoomService } from '../rooms/room.service';
import { BCRYPT_SALT_ROUNDS } from './constants/auth.constants';
import type { IAuthUser, ILoginResult, IRegisterResult } from './interfaces/auth.interface';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    private readonly jwtService: JwtService,
    private readonly roomService: RoomService,
  ) {}

  async register(username: string, password: string): Promise<IRegisterResult> {
    const existing = await this.findUserByUsername(username);
    if (existing) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const user = await this.userModel.create({ username, passwordHash });

    return {
      token: this.signToken(user),
      user: this.toAuthUser(user),
    };
  }

  async login(username: string, password: string): Promise<ILoginResult> {
    const user = await this.findUserByUsername(username);
    if (!user) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid username or password');
    }

    return {
      token: this.signToken(user),
      user: this.toAuthUser(user),
      activeRoom: this.roomService.findActiveRoomByUserId(user.id),
    };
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
