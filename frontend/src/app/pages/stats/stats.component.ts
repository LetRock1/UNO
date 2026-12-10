import { Component, OnInit, Signal, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { IStatCardItem } from '@app/interfaces/stats.interface';
import { AuthService } from '@app/services/auth.service';
import { UsersService } from '@app/services/users.service';
import type { IUserStatsResponse } from '@shared/interfaces/users.interface';

@Component({
  selector: 'app-stats',
  imports: [RouterLink],
  templateUrl: './stats.component.html',
  styleUrl: './stats.component.css',
})
export class StatsComponent implements OnInit {
  readonly error = signal<string | null>(null);
  readonly loading = signal(true);
  readonly statCards: Signal<IStatCardItem[]>;
  readonly stats = signal<IUserStatsResponse | null>(null);

  private readonly authService = inject(AuthService);
  private readonly usersService = inject(UsersService);

  constructor() {
    this.statCards = computed(() => {
      const current = this.stats();
      if (!current) return [];
      return [
        { label: 'Games Played', value: current.gamesPlayed, valueClass: 'stat-value' },
        { label: 'Games Won', value: current.gamesWon, valueClass: 'stat-value stat-won' },
        { label: 'Games Lost', value: current.gamesLost, valueClass: 'stat-value stat-lost' },
        { label: 'Win Percentage', value: `${current.winPercentage}%`, valueClass: 'stat-value' },
      ];
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const res = await this.usersService.getStats();
      this.stats.set(res);
    } catch {
      this.error.set('Failed to load stats');
    } finally {
      this.loading.set(false);
    }
  }

  async logout(): Promise<void> {
    await this.authService.logout();
  }
}
