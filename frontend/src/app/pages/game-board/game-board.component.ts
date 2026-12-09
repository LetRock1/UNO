import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import { MIN_UNO_PLAYERS, STANDARD_CARD_COLORS } from '@shared/constants/uno.constants';
import { CardColor } from '@shared/enums/card-color.enum';
import { CardValue } from '@shared/enums/card-value.enum';
import { GameActionType } from '@shared/enums/game-action-type.enum';
import { GameStatus } from '@shared/enums/game-status.enum';
import { RoomStatus } from '@shared/enums/room-status.enum';
import { isCardPlayable } from '@shared/helpers/card.helper';
import type { IGameActionInfo } from '@shared/interfaces/room.interface';
import type { ICard } from '@shared/interfaces/uno.interface';
import { AuthService } from '@app/services/auth.service';
import { SocketService } from '@app/services/socket.service';

interface ActionBanner {
  seq: number;
  text: string;
  tone: 'penalty' | 'skip' | 'reverse' | 'wild' | 'draw';
}

@Component({
  selector: 'app-game-board',
  templateUrl: './game-board.component.html',
  styleUrl: './game-board.component.css',
})
export class GameBoardComponent implements OnInit, OnDestroy {
  readonly GameStatus = GameStatus;
  readonly RoomStatus = RoomStatus;
  readonly actionBanner = signal<ActionBanner | null>(null);
  readonly authService = inject(AuthService);
  readonly dealingCards = signal(false);
  readonly hitBadgeText = signal<string | null>(null);
  readonly hitTargetUserId = signal<string | null>(null);
  readonly joinError = signal<string | null>(null);
  readonly minPlayers = MIN_UNO_PLAYERS;
  readonly newlyArrivedIds = signal<Set<string>>(new Set());
  readonly pendingWildCardId = signal<string | null>(null);
  readonly showLeaveConfirm = signal(false);
  readonly socketService = inject(SocketService);
  readonly wildColors = STANDARD_CARD_COLORS;

  roomCode = '';

  readonly gameState = this.socketService.gameState;

  readonly canDeclareUno = computed(() => {
    const gs = this.gameState();
    return Boolean(
      gs && gs.status === RoomStatus.ACTIVE && gs.unoVulnerableUserIds.includes(gs.myUserId),
    );
  });

  readonly isMyTurn = computed(() => {
    const gs = this.gameState();
    return Boolean(gs && gs.status === RoomStatus.ACTIVE && gs.currentTurnUserId === gs.myUserId);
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

  readonly discardAnimKey = computed(() => {
    const gs = this.gameState();
    if (!gs?.topDiscard) return 'none';
    const seq = gs.lastAction?.type === GameActionType.PLAY ? gs.lastAction.seq : 0;
    return `${gs.topDiscard.id}_${seq}`;
  });

  readonly hasVotedRematch = computed(() => {
    const gs = this.gameState();
    if (!gs) return false;
    return gs.rematchVotes.includes(gs.myUserId);
  });

  readonly rematchButtonLabel = computed(() => {
    const gs = this.gameState();
    if (!gs) return 'Rematch';
    const prefix = this.hasVotedRematch() ? 'Voted Rematch' : 'Rematch';
    return `${prefix} (${gs.rematchVotes.length}/${gs.players.length})`;
  });

  readonly turnStatusLabel = computed(() => {
    if (this.canPassTurn()) {
      return 'Play drawn card or Pass';
    }
    return this.isMyTurn() ? 'Your Turn' : `Waiting for ${this.currentTurnUsername()}`;
  });

  readonly leaveWarningMessage = computed(() => {
    const gs = this.gameState();
    if (!gs || gs.status !== RoomStatus.ACTIVE) return '';
    const others = gs.players.filter((p) => p.userId !== gs.myUserId);
    if (others.length <= 1) {
      const oppName = others[0]?.username || 'your opponent';
      return `If you leave now, you will forfeit the match and ${oppName} will win immediately.`;
    }
    return `If you leave now, you will forfeit your hand and drop out of this ${gs.players.length}-player match. The remaining players will continue without you.`;
  });

  readonly opponents = computed(() => {
    const gs = this.gameState();
    if (!gs) return [];
    return gs.players.filter((p) => p.userId !== gs.myUserId);
  });

  readonly vulnerableOpponent = computed(() => {
    const gs = this.gameState();
    if (!gs || gs.status !== RoomStatus.ACTIVE) return null;
    const targetId = gs.unoVulnerableUserIds.find((id) => id !== gs.myUserId);
    if (!targetId) return null;
    return gs.players.find((p) => p.userId === targetId) ?? null;
  });

  private bannerTimerSub: Subscription | null = null;
  private dealTimerSub: Subscription | null = null;
  private hasSeenInitialHand = false;
  private lastActionSeq = 0;
  private newCardsTimerSub: Subscription | null = null;
  private prevHandIds = new Set<string>();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      const gs = this.gameState();
      if (!gs) return;

      if (gs.status === RoomStatus.FINISHED) {
        this.pendingWildCardId.set(null);
        this.showLeaveConfirm.set(false);
      }

      // Trigger initial or rematch deal-in animation whenever a fresh game state starts
      if (!gs.lastAction && !this.hasSeenInitialHand && gs.status === RoomStatus.ACTIVE) {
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
    this.authService.clearActiveRoom();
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

    if (ack.status === RoomStatus.WAITING) {
      await this.router.navigate(['/lobby', this.roomCode]);
    }
  }

  ngOnDestroy(): void {
    this.dealTimerSub?.unsubscribe();
    this.newCardsTimerSub?.unsubscribe();
    this.bannerTimerSub?.unsubscribe();
    this.socketService.setActiveRoom(null);
  }

  cancelLeaveRoom(): void {
    this.showLeaveConfirm.set(false);
  }

  cancelWildColor(): void {
    this.pendingWildCardId.set(null);
  }

  catchUno(targetUserId: string): void {
    this.socketService.catchUno(this.roomCode, targetUserId);
  }

  chooseWildColor(color: CardColor): void {
    const cardId = this.pendingWildCardId();
    if (!cardId) return;
    this.pendingWildCardId.set(null);
    this.socketService.playCard(this.roomCode, cardId, color);
  }

  confirmLeaveRoom(): void {
    this.showLeaveConfirm.set(false);
    this.socketService.leaveRoom(this.roomCode);
    this.authService.clearActiveRoom();
    void this.router.navigate(['/home']);
  }

  declareUno(): void {
    this.socketService.declareUno(this.roomCode);
  }

  drawCard(): void {
    if (!this.isMyTurn() || this.canPassTurn()) return;
    this.pendingWildCardId.set(null);
    this.socketService.drawCard(this.roomCode);
  }

  formatCardValue(value: CardValue): string {
    switch (value) {
      case CardValue.SKIP:
        return 'SKIP';
      case CardValue.REVERSE:
        return 'REV';
      case CardValue.DRAW_TWO:
        return '+2';
      case CardValue.WILD:
        return 'WILD';
      case CardValue.WILD_DRAW_FOUR:
        return '+4';
      default:
        return value;
    }
  }

  goHome(): void {
    this.socketService.setActiveRoom(null);
    this.authService.clearActiveRoom();
    void this.router.navigate(['/home']);
  }

  isCardPlayable(card: ICard): boolean {
    const gs = this.gameState();
    if (!gs || !this.isMyTurn() || !gs.topDiscard) return false;
    // Restrict play strictly to the newly drawn card while a draw-and-play choice is active
    if (gs.drawnPlayableCardId) {
      return card.id === gs.drawnPlayableCardId;
    }
    return isCardPlayable(card, gs.topDiscard, gs.activeColor);
  }

  isNewCard(cardId: string): boolean {
    return this.newlyArrivedIds().has(cardId);
  }

  isOpponentVulnerable(userId: string): boolean {
    const gs = this.gameState();
    return Boolean(
      gs && gs.status === RoomStatus.ACTIVE && gs.unoVulnerableUserIds.includes(userId),
    );
  }

  leaveRoom(): void {
    const gs = this.gameState();
    if (gs?.status === RoomStatus.ACTIVE) {
      this.showLeaveConfirm.set(true);
      return;
    }
    this.confirmLeaveRoom();
  }

  logout(): void {
    void this.authService.logout();
  }

  onCardClick(card: ICard): void {
    if (!this.isMyTurn() || !this.isCardPlayable(card)) return;

    if (card.color === CardColor.WILD) {
      this.pendingWildCardId.set(card.id);
      return;
    }

    this.socketService.playCard(this.roomCode, card.id);
  }

  passTurn(): void {
    if (!this.canPassTurn()) return;
    this.pendingWildCardId.set(null);
    this.socketService.passTurn(this.roomCode);
  }

  voteRematch(): void {
    this.socketService.voteRematch(this.roomCode);
  }

  // Track newly added card IDs so drawn/penalty cards glow briefly without shifting layout
  private detectNewCards(hand: ICard[], lastAction: IGameActionInfo | null): void {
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
      this.newCardsTimerSub?.unsubscribe();
      this.newCardsTimerSub = timer(3500).subscribe(() => {
        this.newlyArrivedIds.set(new Set());
      });
    }
  }

  private triggerActionFeedback(action: IGameActionInfo, myUserId: string): void {
    const actorLabel = action.actorUserId === myUserId ? 'You' : action.actorUsername;
    const targetLabel =
      action.targetUserId === myUserId ? 'You' : action.targetUsername || 'Player';
    let banner: ActionBanner | null = null;
    let badge: string | null = null;

    if (action.type === GameActionType.PASS) {
      banner = { seq: action.seq, text: `${actorLabel} passed`, tone: 'draw' };
    } else if (action.type === GameActionType.CATCH_UNO) {
      banner = {
        seq: action.seq,
        text: `${actorLabel} caught ${targetLabel} without UNO! (+2)`,
        tone: 'penalty',
      };
      badge = '+2';
    } else if (action.type === GameActionType.DRAW && action.drawCount) {
      banner = { seq: action.seq, text: `${actorLabel} drew a card`, tone: 'draw' };
    } else if (action.cardValue === CardValue.WILD_DRAW_FOUR) {
      banner = {
        seq: action.seq,
        text: `+4 CARDS → ${targetLabel}! (Color: ${action.chosenColor})`,
        tone: 'penalty',
      };
      badge = '+4';
    } else if (action.cardValue === CardValue.DRAW_TWO) {
      banner = { seq: action.seq, text: `+2 CARDS → ${targetLabel}!`, tone: 'penalty' };
      badge = '+2';
    } else if (action.cardValue === CardValue.SKIP) {
      banner = { seq: action.seq, text: `${targetLabel} skipped!`, tone: 'skip' };
      badge = 'SKIP';
    } else if (action.cardValue === CardValue.REVERSE) {
      banner = {
        seq: action.seq,
        text: action.targetUserId ? `Reversed! ${targetLabel} skipped` : 'Direction Reversed!',
        tone: 'reverse',
      };
    } else if (action.cardValue === CardValue.WILD) {
      banner = {
        seq: action.seq,
        text: `Color changed to ${action.chosenColor}`,
        tone: 'wild',
      };
    }

    this.actionBanner.set(banner);
    this.hitTargetUserId.set(badge ? action.targetUserId : null);
    this.hitBadgeText.set(badge);

    this.bannerTimerSub?.unsubscribe();
    if (banner || badge) {
      this.bannerTimerSub = timer(2800).subscribe(() => {
        this.actionBanner.set(null);
        this.hitTargetUserId.set(null);
        this.hitBadgeText.set(null);
      });
    }
  }

  // Wait for CSS staggered card-deal animation duration before unlocking normal hand state
  private triggerDealAnimation(cardCount: number): void {
    this.dealingCards.set(true);
    this.dealTimerSub?.unsubscribe();
    const duration = Math.max(800, cardCount * 110 + 450);
    this.dealTimerSub = timer(duration).subscribe(() => {
      this.dealingCards.set(false);
    });
  }
}
