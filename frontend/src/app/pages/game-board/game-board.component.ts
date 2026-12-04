import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Card, CardColor, CardValue } from '../../models/uno.models';
import { AuthService } from '../../services/auth.service';
import { SocketService } from '../../services/socket.service';

@Component({
  selector: 'app-game-board',
  standalone: true,
  templateUrl: './game-board.component.html',
  styleUrl: './game-board.component.css',
})
export class GameBoardComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly socketService = inject(SocketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  roomCode = '';
  readonly pendingWildCardId = signal<string | null>(null);
  readonly joinError = signal<string | null>(null);
  readonly wildColors: CardColor[] = ['RED', 'YELLOW', 'GREEN', 'BLUE'];

  readonly gameState = this.socketService.gameState;

  readonly opponents = computed(() => {
    const gs = this.gameState();
    if (!gs) return [];
    return gs.players.filter((p) => p.userId !== gs.myUserId);
  });

  readonly isMyTurn = computed(() => {
    const gs = this.gameState();
    return Boolean(gs && gs.status === 'active' && gs.currentTurnUserId === gs.myUserId);
  });

  readonly currentTurnUsername = computed(() => {
    const gs = this.gameState();
    if (!gs || !gs.currentTurnUserId) return '';
    return gs.players.find((p) => p.userId === gs.currentTurnUserId)?.username ?? 'Player';
  });

  readonly canDeclareUno = computed(() => {
    const gs = this.gameState();
    if (!gs || gs.status !== 'active') return false;
    if (gs.unoVulnerableUserId === gs.myUserId) return true;
    return this.isMyTurn() && gs.myHand.length === 2 && !gs.unoPreDeclared;
  });

  readonly vulnerableOpponent = computed(() => {
    const gs = this.gameState();
    if (!gs || gs.status !== 'active' || !gs.unoVulnerableUserId) return null;
    if (gs.unoVulnerableUserId === gs.myUserId) return null;
    return gs.players.find((p) => p.userId === gs.unoVulnerableUserId) ?? null;
  });

  readonly hasVotedRematch = computed(() => {
    const gs = this.gameState();
    if (!gs) return false;
    return gs.rematchVotes.includes(gs.myUserId);
  });

  constructor() {
    effect(() => {
      const gs = this.gameState();
      if (gs?.status === 'finished') {
        this.pendingWildCardId.set(null);
      }
    });

    effect(() => {
      const reason = this.socketService.closedReason();
      if (reason) {
        void this.router.navigate(['/home']);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.roomCode = (this.route.snapshot.paramMap.get('roomCode') || '').toUpperCase();
    if (!this.roomCode) {
      await this.router.navigate(['/home']);
      return;
    }

    this.socketService.setActiveRoom(this.roomCode);
    const ack = await this.socketService.joinRoom(this.roomCode);
    if (!ack.ok) {
      this.socketService.setActiveRoom(null);
      this.joinError.set(ack.message || 'Unable to join game');
      return;
    }

    if (ack.status === 'waiting') {
      await this.router.navigate(['/lobby', this.roomCode]);
    }
  }

  ngOnDestroy(): void {
    this.socketService.setActiveRoom(null);
  }

  isCardPlayable(card: Card): boolean {
    const gs = this.gameState();
    if (!gs || !this.isMyTurn() || !gs.topDiscard) return false;
    return (
      card.color === 'WILD' ||
      card.color === gs.activeColor ||
      card.value === gs.topDiscard.value
    );
  }

  onCardClick(card: Card): void {
    if (!this.isMyTurn() || !this.isCardPlayable(card)) return;

    if (card.color === 'WILD') {
      this.pendingWildCardId.set(card.id);
      return;
    }

    this.socketService.playCard(this.roomCode, card.id);
  }

  chooseWildColor(color: CardColor): void {
    const cardId = this.pendingWildCardId();
    if (!cardId) return;
    this.pendingWildCardId.set(null);
    this.socketService.playCard(this.roomCode, cardId, color);
  }

  cancelWildColor(): void {
    this.pendingWildCardId.set(null);
  }

  drawCard(): void {
    if (!this.isMyTurn()) return;
    this.pendingWildCardId.set(null);
    this.socketService.drawCard(this.roomCode);
  }

  declareUno(): void {
    this.socketService.declareUno(this.roomCode);
  }

  catchUno(targetUserId: string): void {
    this.socketService.catchUno(this.roomCode, targetUserId);
  }

  voteRematch(): void {
    this.socketService.voteRematch(this.roomCode);
  }

  leaveRoom(): void {
    this.socketService.leaveRoom(this.roomCode);
    this.authService.clearActiveRoom();
    void this.router.navigate(['/home']);
  }

  logout(): void {
    void this.authService.logout();
  }

  goHome(): void {
    this.socketService.setActiveRoom(null);
    this.authService.clearActiveRoom();
    void this.router.navigate(['/home']);
  }

  formatCardValue(value: CardValue): string {
    switch (value) {
      case 'SKIP':
        return 'SKIP';
      case 'REVERSE':
        return 'REV';
      case 'DRAW_TWO':
        return '+2';
      case 'WILD':
        return 'WILD';
      case 'WILD_DRAW_FOUR':
        return '+4';
      default:
        return value;
    }
  }
}