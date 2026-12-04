import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameHistoryItem } from '../../models/uno.models';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-game-history',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="top-nav">
      <strong>Game History</strong>
      <div class="nav-links">
        <a routerLink="/home">Home</a>
        <a routerLink="/stats">Stats</a>
        <button type="button" (click)="authService.logout()">Logout</button>
      </div>
    </div>

    <div class="page-container">
      <div class="card-box">
        <h2>Recent Matches (Last 20)</h2>
        @if (loading()) {
          <p>Loading history...</p>
        } @else if (error()) {
          <p class="error-text">{{ error() }}</p>
        } @else if (history().length === 0) {
          <p>No completed matches yet.</p>
        } @else {
          <table class="data-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>My Result</th>
                <th>Status</th>
                <th>Winner</th>
                <th>My Cards Left</th>
                <th>Duration</th>
                <th>Players</th>
                <th>Finished</th>
              </tr>
            </thead>
            <tbody>
              @for (item of history(); track item.gameId) {
                <tr>
                  <td>{{ item.roomCode }}</td>
                  <td>
                    <span class="tag" [class.tag-ready]="item.myResult === 'won'">
                      {{ item.myResult.toUpperCase() }}
                    </span>
                  </td>
                  <td>{{ item.status }}</td>
                  <td>{{ item.winnerUsername || 'None' }}</td>
                  <td>{{ item.myCardsRemaining }}</td>
                  <td>{{ item.durationSeconds }}s</td>
                  <td>
                    @for (p of item.players; track p.userId; let last = $last) {
                      {{ p.username }} ({{ p.cardsRemaining }}){{ last ? '' : ', ' }}
                    }
                  </td>
                  <td>{{ item.finishedAt | date: 'short' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
    </div>
  `,
})
export class GameHistoryComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly history = signal<GameHistoryItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const items = await this.authService.getHistory();
      this.history.set(items);
    } catch {
      this.error.set('Failed to load match history');
    } finally {
      this.loading.set(false);
    }
  }
}
