import type { IActiveRoomSummary } from '../../../../shared/interfaces/room.interface';
import type { IUserSummary } from '../../../../shared/interfaces/users.interface';

export interface IRegisterBody {
  username: string;
  password: string;
}

export interface ILoginBody {
  username: string;
  password: string;
}

export type IAuthUser = IUserSummary;

export interface IRegisterResult {
  token: string;
  user: IAuthUser;
}

export interface ILoginResult {
  token: string;
  user: IAuthUser;
  activeRoom: IActiveRoomSummary | null;
}

export interface IRegisterResponse {
  user: IAuthUser;
}

export interface ILoginResponse {
  user: IAuthUser;
  activeRoom: IActiveRoomSummary | null;
}

export interface ILogoutResponse {
  ok: boolean;
}
