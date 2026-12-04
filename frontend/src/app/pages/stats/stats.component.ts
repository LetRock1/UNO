import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UserStats } from '../../models/uno.models';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-stats',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="top-nav">
      <strong>Player Stats</strong>
      <div class="nav-links">
        <a routerLink="/home">Home</a>
        <a routerLink="/history">History</a>
        <button type="button" (click)="authService.logout()">Logout</button>
      </div>
    </div>

    <div class="page-container">
      @if (loading()) {
        <div class="card-box">Loading stats...</div>
      } @else if (error()) {
        <div class="card-box error-text">{{ error() }}</div>
      } @else if (stats(); as s) {
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px;">
          <div class="card-box">
            <div style="font-size: 13px; color: #555;">Games Played</div>
            <div style="font-size: 28px; font-weight: 700; margin-top: 6px;">{{ s.gamesPlayed }}</div>
          </div>
          <div class="card-box">
            <div style="font-size: 13px; color: #555;">Games Won</div>
            <div style="font-size: 28px; font-weight: 700; margin-top: 6px; color: #2e7d32;">
              {{ s.gamesWon }}
            </div>
          </div>
          <div class="card-box">
            <div style="font-size: 13px; color: #555;">Games Lost</div>
            <div style="font-size: 28px; font-weight: 700; margin-top: 6px; color: #c62828;">
              {{ s.gamesLost }}
            </div>
          </div>
          <div class="card-box">
            <div style="font-size: 13px; color: #555;">Win Percentage</div>
            <div style="font-size: 28px; font-weight: 700; margin-top: 6px;">
              {{ s.winPercentage }}%
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class StatsComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly stats = signal<UserStats | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const res = await this.authService.getStats();
      this.stats.set(res);
    } catch {
      this.error.set('Failed to load stats');
    } finally {
      this.loading.set(false);
    }
  }
}
