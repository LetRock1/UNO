import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Length, Matches, MinLength } from 'class-validator';
import {
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '../constants/auth.constants';
import type { ILoginBody, IRegisterBody } from '../interfaces/auth.interface';

export class RegisterDto implements IRegisterBody {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @Length(USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH, {
    message: `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters`,
  })
  @Matches(USERNAME_PATTERN, {
    message: 'Username must use letters, numbers, or underscores only',
  })
  username!: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  password!: string;
}

export class LoginDto implements ILoginBody {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @IsNotEmpty({ message: 'Username and password are required' })
  username!: string;

  @IsString()
  @IsNotEmpty({ message: 'Username and password are required' })
  password!: string;
}
