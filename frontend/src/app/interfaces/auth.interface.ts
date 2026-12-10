import type { FormControl } from '@angular/forms';
import type { IUserSummary } from '@shared/interfaces/users.interface';

export interface IAuthFormControls {
  username: FormControl<string>;
  password: FormControl<string>;
}

export interface IRegisterResponse {
  user: IUserSummary;
}
