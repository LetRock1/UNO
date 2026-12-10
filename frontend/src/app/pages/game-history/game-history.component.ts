import { DatePipe } from '@angular/common';
import { Component, OnInit, Signal, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { IGameHistoryRowView } from '@app/interfaces/history.interface';
import { AuthService } from '@app/services/auth.service';
import { UsersService } from '@app/services/users.service';
import {
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_HISTORY_PAGE,
  HISTORY_PAGE_SIZE_OPTIONS,
} from '@shared/constants/users.constants';
import { GamePlayerResult } from '@shared/enums/game-player-result.enum';
import type { IGameHistoryItem } from '@shared/interfaces/users.interface';

@Component({
  selector: 'app-game-history',
  imports: [RouterLink, DatePipe, FormsModule],
  templateUrl: './game-history.component.html',
  styleUrl: './game-history.component.css',
})
export class GameHistoryComponent implements OnInit {
  readonly canGoNext: Signal<boolean>;
  readonly canGoPrev: Signal<boolean>;
  readonly error = signal<string | null>(null);
  readonly history = signal<IGameHistoryItem[]>([]);
  readonly historyRows: Signal<IGameHistoryRowView[]>;
  readonly limit = signal(DEFAULT_HISTORY_LIMIT);
  readonly loading = signal(true);
  readonly page = signal(DEFAULT_HISTORY_PAGE);
  readonly pageSizeOptions = HISTORY_PAGE_SIZE_OPTIONS;
  readonly paginationSummary: Signal<string>;
  readonly total = signal(0);
  readonly totalPages: Signal<number>;

  private readonly authService = inject(AuthService);
  private readonly usersService = inject(UsersService);

  constructor() {
    this.totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
    this.canGoPrev = computed(() => this.page() > 1);
    this.canGoNext = computed(() => this.page() < this.totalPages());
    this.paginationSummary = computed(
      () => `Page ${this.page()} of ${this.totalPages()} (${this.total()} total)`,
    );
    this.historyRows = computed(() =>
      this.history().map((item) => ({
        durationLabel: `${item.durationSeconds}s`,
        finishedAt: item.finishedAt,
        gameId: item.gameId,
        myCardsRemaining: item.myCardsRemaining,
        playersSummary: item.players.map((p) => `${p.username} (${p.cardsRemaining})`).join(', '),
        resultLabel: (item.myResult ?? item.status).toUpperCase(),
        resultTagClass: item.myResult === GamePlayerResult.WON ? 'tag tag-ready' : 'tag',
        roomCode: item.roomCode,
        status: item.status,
        winnerLabel: item.winnerUsername || 'None',
      })),
    );
  }

  async ngOnInit(): Promise<void> {
    await this.loadHistory();
  }

  async goToPage(nextPage: number): Promise<void> {
    if (nextPage < 1 || nextPage > this.totalPages() || nextPage === this.page()) {
      return;
    }
    this.page.set(nextPage);
    await this.loadHistory();
  }

  async logout(): Promise<void> {
    await this.authService.logout();
  }

  async onPageSizeChange(nextLimit: number): Promise<void> {
    if (!Number.isFinite(nextLimit) || nextLimit === this.limit()) {
      return;
    }
    this.limit.set(nextLimit);
    this.page.set(DEFAULT_HISTORY_PAGE);
    await this.loadHistory();
  }

  private async loadHistory(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.usersService.getHistory(this.page(), this.limit());
      this.history.set(res.items);
      this.total.set(res.total);
    } catch {
      this.error.set('Failed to load match history');
    } finally {
      this.loading.set(false);
    }
  }
}
