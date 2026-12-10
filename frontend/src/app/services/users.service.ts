import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '@app/constants/api.constants';
import { DEFAULT_HISTORY_LIMIT, DEFAULT_HISTORY_PAGE } from '@shared/constants/users.constants';
import type {
  IPaginatedHistoryResponse,
  IUserStatsResponse,
} from '@shared/interfaces/users.interface';

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);

  getHistory(
    page: number = DEFAULT_HISTORY_PAGE,
    limit: number = DEFAULT_HISTORY_LIMIT,
  ): Promise<IPaginatedHistoryResponse> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return firstValueFrom(
      this.http.get<IPaginatedHistoryResponse>(`${API_BASE_URL}/users/me/history`, { params }),
    );
  }

  getStats(): Promise<IUserStatsResponse> {
    return firstValueFrom(this.http.get<IUserStatsResponse>(`${API_BASE_URL}/users/me/stats`));
  }
}
