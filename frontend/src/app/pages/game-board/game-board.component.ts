import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Card, CardColor, CardValue, GameActionInfo } from '../../models/uno.models';
import { AuthService } from '../../services/auth.service';
import { SocketService } from '../../services/socket.service';

interface ActionBanner {
  seq: number;
  text: string;
  tone: 'penalty' | 'skip' | 'reverse' | 'wild' | 'draw';
}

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
  readonly showLeaveConfirm = signal(false);
  readonly joinError = signal<string | null>(null);
  readonly wildColors: CardColor[] = ['RED', 'YELLOW', 'GREEN', 'BLUE'];

  // Visual animation & feedback signals
  readonly dealingCards = signal(false);
  readonly newlyArrivedIds = signal<Set<string>>(new Set());
  readonly actionBanner = signal<ActionBanner | null>(null);
  readonly hitTargetUserId = signal<string | null>(null);
  readonly hitBadgeText = signal<string | null>(null);

  private prevHandIds = new Set<string>();
  private hasSeenInitialHand = false;
  private lastActionSeq = 0;
  private dealTimer: ReturnType<typeof setTimeout> | null = null;
  private newCardsTimer: ReturnType<typeof setTimeout> | null = null;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;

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

  readonly canPassTurn = computed(() => {
    const gs = this.gameState();
    return Boolean(this.isMyTurn() && gs?.drawnPlayableCardId);
  });

  readonly currentTurnUsername = computed(() => {
    const gs = this.gameState();
    if (!gs || !gs.currentTurnUserId) return '';
    return gs.players.find((p) => p.userId === gs.currentTurnUserId)?.username ?? 'Player';
  });

  readonly canDeclareUno = computed(() => {
    const gs = this.gameState();
    return Boolean(
      gs && gs.status === 'active' && gs.unoVulnerableUserIds.includes(gs.myUserId),
    );
  });

  readonly vulnerableOpponent = computed(() => {
    const gs = this.gameState();
    if (!gs || gs.status !== 'active') return null;
    const targetId = gs.unoVulnerableUserIds.find((id) => id !== gs.myUserId);
    if (!targetId) return null;
    return gs.players.find((p) => p.userId === targetId) ?? null;
  });

  readonly discardAnimKey = computed(() => {
    const gs = this.gameState();
    if (!gs?.topDiscard) return 'none';
    const seq = gs.lastAction?.type === 'PLAY' ? gs.lastAction.seq : 0;
    return `${gs.topDiscard.id}_${seq}`;
  });

  readonly hasVotedRematch = computed(() => {
    const gs = this.gameState();
    if (!gs) return false;
    return gs.rematchVotes.includes(gs.myUserId);
  });

  readonly leaveWarningMessage = computed(() => {
    const gs = this.gameState();
    if (!gs || gs.status !== 'active') return '';
    const others = gs.players.filter((p) => p.userId !== gs.myUserId);
    if (others.length <= 1) {
      const oppName = others[0]?.username || 'your opponent';
      return `If you leave now, you will forfeit the match and ${oppName} will win immediately.`;
    }
    return `If you leave now, you will forfeit your hand and drop out of this ${gs.players.length}-player match. The remaining players will continue without you.`;
  });

  constructor() {
    effect(() => {
      const gs = this.gameState();
      if (!gs) return;

      if (gs.status === 'finished') {
        this.pendingWildCardId.set(null);
        this.showLeaveConfirm.set(false);
      }

      // Fresh match or rematch: trigger one-by-one card dealing animation
      if (!gs.lastAction && !this.hasSeenInitialHand && gs.status === 'active') {
        this.triggerDealAnimation(gs.myHand.length);
      } else if (!gs.lastAction && this.lastActionSeq !== 0) {
        this.lastActionSeq = 0;
        this.hasSeenInitialHand = false;
        this.newlyArrivedIds.set(new Set());
        this.actionBanner.set(null);
        this.hitTargetUserId.set(null);
        this.hitBadgeText.set(null);
        this.triggerDealAnimation(gs.myHand.length);
      }

      this.detectNewCards(gs.myHand, gs.lastAction);

      if (gs.lastAction && gs.lastAction.seq !== this.lastActionSeq) {
        this.lastActionSeq = gs.lastAction.seq;
        this.triggerActionFeedback(gs.lastAction, gs.myUserId);
      }
    });

    effect(() => {
      const reason = this.socketService.closedReason();
      if (reason) {
        this.authService.clearActiveRoom();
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
    if (this.dealTimer) clearTimeout(this.dealTimer);
    if (this.newCardsTimer) clearTimeout(this.newCardsTimer);
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.socketService.setActiveRoom(null);
  }

  private triggerDealAnimation(cardCount: number): void {
    this.dealingCards.set(true);
    if (this.dealTimer) clearTimeout(this.dealTimer);
    const duration = Math.max(800, cardCount * 110 + 450);
    this.dealTimer = setTimeout(() => {
      this.dealingCards.set(false);
    }, duration);
  }

  private detectNewCards(hand: Card[], lastAction: GameActionInfo | null): void {
    const currentIds = new Set(hand.map((c) => c.id));

    if (!this.hasSeenInitialHand || !lastAction) {
      this.prevHandIds = currentIds;
      this.hasSeenInitialHand = true;
      return;
    }

    const addedIds = hand.filter((c) => !this.prevHandIds.has(c.id)).map((c) => c.id);
    this.prevHandIds = currentIds;

    if (addedIds.length > 0) {
      this.newlyArrivedIds.set(new Set(addedIds));
      if (this.newCardsTimer) clearTimeout(this.newCardsTimer);
      this.newCardsTimer = setTimeout(() => {
        this.newlyArrivedIds.set(new Set());
      }, 3500);
    }
  }

  private triggerActionFeedback(action: GameActionInfo, myUserId: string): void {
    const targetLabel =
      action.targetUserId === myUserId ? 'You' : action.targetUsername || 'Player';
    let banner: ActionBanner | null = null;
    let badge: string | null = null;

    if (action.type === 'PASS') {
      banner = {
        seq: action.seq,
        text: `${action.actorUserId === myUserId ? 'You' : action.actorUsername} passed`,
        tone: 'draw',
      };
    } else if (action.type === 'CATCH_UNO') {
      banner = {
        seq: action.seq,
        text: `${action.actorUserId === myUserId ? 'You' : action.actorUsername} caught ${targetLabel} without UNO! (+2)`,
        tone: 'penalty',
      };
      badge = '+2';
    } else if (action.type === 'DRAW' && action.drawCount) {
      banner = {
        seq: action.seq,
        text: `${action.actorUserId === myUserId ? 'You' : action.actorUsername} drew a card`,
        tone: 'draw',
      };
    } else if (action.cardValue === 'WILD_DRAW_FOUR') {
      banner = {
        seq: action.seq,
        text: `+4 CARDS → ${targetLabel}! (Color: ${action.chosenColor})`,
        tone: 'penalty',
      };
      badge = '+4';
    } else if (action.cardValue === 'DRAW_TWO') {
      banner = {
        seq: action.seq,
        text: `+2 CARDS → ${targetLabel}!`,
        tone: 'penalty',
      };
      badge = '+2';
    } else if (action.cardValue === 'SKIP') {
      banner = {
        seq: action.seq,
        text: `${targetLabel} skipped!`,
        tone: 'skip',
      };
      badge = 'SKIP';
    } else if (action.cardValue === 'REVERSE') {
      banner = {
        seq: action.seq,
        text: action.targetUserId
          ? `Reversed! ${targetLabel} skipped`
          : 'Direction Reversed!',
        tone: 'reverse',
      };
    } else if (action.cardValue === 'WILD') {
      banner = {
        seq: action.seq,
        text: `Color changed to ${action.chosenColor}`,
        tone: 'wild',
      };
    }

    this.actionBanner.set(banner);
    this.hitTargetUserId.set(badge ? action.targetUserId : null);
    this.hitBadgeText.set(badge);

    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    if (banner || badge) {
      this.bannerTimer = setTimeout(() => {
        this.actionBanner.set(null);
        this.hitTargetUserId.set(null);
        this.hitBadgeText.set(null);
      }, 2800);
    }
  }

  isOpponentVulnerable(userId: string): boolean {
    const gs = this.gameState();
    return Boolean(gs && gs.status === 'active' && gs.unoVulnerableUserIds.includes(userId));
  }

  isNewCard(cardId: string): boolean {
    return this.newlyArrivedIds().has(cardId);
  }

  isCardPlayable(card: Card): boolean {
    const gs = this.gameState();
    if (!gs || !this.isMyTurn() || !gs.topDiscard) return false;
    if (gs.drawnPlayableCardId) {
      return card.id === gs.drawnPlayableCardId;
    }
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
    if (!this.isMyTurn() || this.canPassTurn()) return;
    this.pendingWildCardId.set(null);
    this.socketService.drawCard(this.roomCode);
  }

  passTurn(): void {
    if (!this.canPassTurn()) return;
    this.pendingWildCardId.set(null);
    this.socketService.passTurn(this.roomCode);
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
    const gs = this.gameState();
    if (gs?.status === 'active') {
      this.showLeaveConfirm.set(true);
      return;
    }
    this.confirmLeaveRoom();
  }

  cancelLeaveRoom(): void {
    this.showLeaveConfirm.set(false);
  }

  confirmLeaveRoom(): void {
    this.showLeaveConfirm.set(false);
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
