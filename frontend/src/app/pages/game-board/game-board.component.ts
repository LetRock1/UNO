import {
  Component,
  OnDestroy,
  OnInit,
  Signal,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import {
  ACTION_BANNER_DURATION_MS,
  DEAL_ANIMATION_DURATION_MS,
  DIRECTION_CLOCKWISE_LABEL,
  DIRECTION_COUNTER_CLOCKWISE_LABEL,
  NEW_CARD_HIGHLIGHT_DURATION_MS,
} from '@app/constants/ui.constants';
import type {
  IActionBanner,
  IHandCardViewModel,
  IOpponentViewModel,
  ITopDiscardViewModel,
} from '@app/interfaces/game-board.interface';
import { AuthService } from '@app/services/auth.service';
import { GameService } from '@app/services/game.service';
import { RoomService } from '@app/services/room.service';
import { extractErrorMessage } from '@app/utils/error.util';
import {
  buildActionFeedback,
  buildHandCardViews,
  buildLeaveWarningMessage,
  buildOpponentViews,
  buildTopDiscardView,
  isHandCardPlayable,
} from '@app/utils/game-board.util';
import { getRoomRouteByStatus } from '@app/utils/room-route.util';
import { MIN_UNO_PLAYERS, STANDARD_CARD_COLORS } from '@shared/constants/uno.constants';
import { CardColor } from '@shared/enums/card-color.enum';
import { GameStatus } from '@shared/enums/game-status.enum';
import { RoomStatus } from '@shared/enums/room-status.enum';
import type { IGameActionInfo, IGameStateView } from '@shared/interfaces/room.interface';
import type { ICard } from '@shared/interfaces/uno.interface';

@Component({
  selector: 'app-game-board',
  templateUrl: './game-board.component.html',
  styleUrl: './game-board.component.css',
})
export class GameBoardComponent implements OnInit, OnDestroy {
  readonly actionBanner = signal<IActionBanner | null>(null);
  readonly activeColorBadgeClass: Signal<string>;
  readonly bannerToneClass: Signal<string>;
  readonly canDeclareUno: Signal<boolean>;
  readonly canDrawCard: Signal<boolean>;
  readonly canPassTurn: Signal<boolean>;
  readonly canVoteRematch: Signal<boolean>;
  readonly currentTurnUsername: Signal<string>;
  readonly currentUsername: Signal<string>;
  readonly dealingCards = signal(false);
  readonly directionLabel: Signal<string>;
  readonly gameOverStatusLabel: Signal<string>;
  readonly gameState: Signal<IGameStateView | null>;
  readonly handCardViews: Signal<IHandCardViewModel[]>;
  readonly hasVotedRematch: Signal<boolean>;
  readonly hitTargetIsMe: Signal<boolean>;
  readonly isFinished: Signal<boolean>;
  readonly isMyTurn: Signal<boolean>;
  readonly joinError = signal<string | null>(null);
  readonly lastError: Signal<string | null>;
  readonly leaveWarningMessage: Signal<string>;
  readonly opponentViews: Signal<IOpponentViewModel[]>;
  readonly pendingWildCardId = signal<string | null>(null);
  readonly rematchButtonLabel: Signal<string>;
  roomCode = '';
  readonly showLeaveConfirm = signal(false);
  readonly topDiscardView: Signal<ITopDiscardViewModel | null>;
  readonly turnStatusLabel: Signal<string>;
  readonly vulnerableOpponentName: Signal<string | null>;
  readonly vulnerableOpponentUserId: Signal<string | null>;
  readonly wildColors = STANDARD_CARD_COLORS;

  private readonly authService = inject(AuthService);
  private bannerTimerSub: Subscription | null = null;
  private dealTimerSub: Subscription | null = null;
  private readonly gameService = inject(GameService);
  private hasSeenInitialHand = false;
  private readonly hitBadgeText = signal<string | null>(null);
  private readonly hitTargetUserId = signal<string | null>(null);
  private lastActionSeq = 0;
  private newCardsTimerSub: Subscription | null = null;
  private readonly newlyArrivedIds = signal<Set<string>>(new Set());
  private prevHandIds = new Set<string>();
  private readonly roomService = inject(RoomService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    this.gameState = this.gameService.gameState;
    this.lastError = this.roomService.lastError;
    this.currentUsername = computed(() => this.authService.currentUser()?.username ?? '');

    this.isFinished = computed(() => this.gameState()?.status === RoomStatus.FINISHED);
    this.isMyTurn = computed(() => {
      const gs = this.gameState();
      return Boolean(gs && gs.status === RoomStatus.ACTIVE && gs.currentTurnUserId === gs.myUserId);
    });
    this.canDeclareUno = computed(() => {
      const gs = this.gameState();
      return Boolean(
        gs && gs.status === RoomStatus.ACTIVE && gs.unoVulnerableUserIds.includes(gs.myUserId),
      );
    });
    this.canPassTurn = computed(() =>
      Boolean(this.isMyTurn() && this.gameState()?.drawnPlayableCardId),
    );
    this.canDrawCard = computed(() => this.isMyTurn() && !this.canPassTurn());
    this.hasVotedRematch = computed(() => {
      const gs = this.gameState();
      return Boolean(gs && gs.rematchVotes.includes(gs.myUserId));
    });
    this.canVoteRematch = computed(() => {
      const gs = this.gameState();
      return Boolean(gs && !this.hasVotedRematch() && gs.players.length >= MIN_UNO_PLAYERS);
    });

    this.currentTurnUsername = computed(() => {
      const gs = this.gameState();
      if (!gs || !gs.currentTurnUserId) return '';
      return gs.players.find((p) => p.userId === gs.currentTurnUserId)?.username ?? 'Player';
    });
    this.directionLabel = computed(() =>
      this.gameState()?.direction === 1
        ? DIRECTION_CLOCKWISE_LABEL
        : DIRECTION_COUNTER_CLOCKWISE_LABEL,
    );
    this.activeColorBadgeClass = computed(() => {
      const color = this.gameState()?.activeColor ?? CardColor.WILD;
      return `color-badge badge-${color}`;
    });
    this.bannerToneClass = computed(() => {
      const banner = this.actionBanner();
      return banner ? `action-callout tone-${banner.tone}` : '';
    });
    this.gameOverStatusLabel = computed(() =>
      this.gameState()?.result?.status === GameStatus.FORFEIT ? 'Forfeit' : 'Completed',
    );
    this.rematchButtonLabel = computed(() => {
      const gs = this.gameState();
      if (!gs) return 'Rematch';
      const prefix = this.hasVotedRematch() ? 'Voted Rematch' : 'Rematch';
      return `${prefix} (${gs.rematchVotes.length}/${gs.players.length})`;
    });
    this.turnStatusLabel = computed(() => {
      if (this.canPassTurn()) return 'Play drawn card or Pass';
      return this.isMyTurn() ? 'Your Turn' : `Waiting for ${this.currentTurnUsername()}`;
    });
    this.hitTargetIsMe = computed(() => {
      const gs = this.gameState();
      return Boolean(gs && this.hitTargetUserId() === gs.myUserId);
    });

    this.vulnerableOpponentUserId = computed(() => {
      const gs = this.gameState();
      if (!gs || gs.status !== RoomStatus.ACTIVE) return null;
      return gs.unoVulnerableUserIds.find((id) => id !== gs.myUserId) ?? null;
    });
    this.vulnerableOpponentName = computed(() => {
      const gs = this.gameState();
      const targetId = this.vulnerableOpponentUserId();
      if (!gs || !targetId) return null;
      return gs.players.find((p) => p.userId === targetId)?.username ?? null;
    });
    this.leaveWarningMessage = computed(() => buildLeaveWarningMessage(this.gameState()));
    this.topDiscardView = computed(() => buildTopDiscardView(this.gameState()));
    this.opponentViews = computed(() =>
      buildOpponentViews(this.gameState(), this.hitTargetUserId(), this.hitBadgeText()),
    );
    this.handCardViews = computed(() =>
      buildHandCardViews(this.gameState(), this.newlyArrivedIds()),
    );

    effect(() => this.syncGameStateEffects());
    effect(() => {
      if (this.roomService.closedReason()) {
        this.roomService.clearActiveRoomHint();
        void this.router.navigate(['/home']);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    await this.initializeRoom();
  }

  ngOnDestroy(): void {
    this.dealTimerSub?.unsubscribe();
    this.newCardsTimerSub?.unsubscribe();
    this.bannerTimerSub?.unsubscribe();
    this.roomService.setActiveRoom(null);
  }

  cancelLeaveRoom(): void {
    this.showLeaveConfirm.set(false);
  }

  cancelWildColor(): void {
    this.pendingWildCardId.set(null);
  }

  catchUno(targetUserId: string | null): void {
    if (!targetUserId) return;
    this.gameService.catchUno(this.roomCode, targetUserId);
  }

  chooseWildColor(color: CardColor): void {
    const cardId = this.pendingWildCardId();
    if (!cardId) return;
    this.pendingWildCardId.set(null);
    this.gameService.playCard(this.roomCode, cardId, color);
  }

  clearSocketError(): void {
    this.roomService.clearError();
  }

  confirmLeaveRoom(): void {
    this.showLeaveConfirm.set(false);
    this.gameService.reset();
    this.roomService.leaveRoom(this.roomCode);
    void this.router.navigate(['/home']);
  }

  declareUno(): void {
    this.gameService.declareUno(this.roomCode);
  }

  drawCard(): void {
    if (!this.canDrawCard()) return;
    this.pendingWildCardId.set(null);
    this.gameService.drawCard(this.roomCode);
  }

  goHome(): void {
    this.roomService.setActiveRoom(null);
    this.roomService.clearActiveRoomHint();
    void this.router.navigate(['/home']);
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
    if (!isHandCardPlayable(this.gameState(), card)) return;

    if (card.color === CardColor.WILD) {
      this.pendingWildCardId.set(card.id);
      return;
    }

    this.gameService.playCard(this.roomCode, card.id);
  }

  passTurn(): void {
    if (!this.canPassTurn()) return;
    this.pendingWildCardId.set(null);
    this.gameService.passTurn(this.roomCode);
  }

  voteRematch(): void {
    this.gameService.voteRematch(this.roomCode);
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
      this.newCardsTimerSub = timer(NEW_CARD_HIGHLIGHT_DURATION_MS).subscribe(() => {
        this.newlyArrivedIds.set(new Set());
      });
    }
  }

  private async initializeRoom(): Promise<void> {
    this.roomService.clearActiveRoomHint();
    this.roomCode = (this.route.snapshot.paramMap.get('roomCode') || '').trim().toUpperCase();

    try {
      if (!this.roomCode) {
        await this.router.navigate(['/home']);
        return;
      }

      this.roomService.setActiveRoom(this.roomCode);
      const ack = await this.roomService.joinRoom(this.roomCode);
      if (!ack.ok) {
        this.roomService.setActiveRoom(null);
        this.joinError.set(ack.message || 'Unable to join game');
        return;
      }

      if (ack.status === RoomStatus.WAITING) {
        await this.router.navigateByUrl(getRoomRouteByStatus(this.roomCode, ack.status));
      }
    } catch (err: unknown) {
      this.roomService.setActiveRoom(null);
      this.joinError.set(extractErrorMessage(err, 'Unable to join game'));
    }
  }

  private resetForNewMatch(): void {
    this.lastActionSeq = 0;
    this.hasSeenInitialHand = false;
    this.newlyArrivedIds.set(new Set());
    this.actionBanner.set(null);
    this.hitTargetUserId.set(null);
    this.hitBadgeText.set(null);
    this.triggerDealAnimation();
  }

  private syncGameStateEffects(): void {
    const gs = this.gameState();
    if (!gs) return;

    if (gs.status === RoomStatus.FINISHED) {
      this.pendingWildCardId.set(null);
      this.showLeaveConfirm.set(false);
    }

    // Trigger deal-in animation on fresh game/rematch start before first action
    if (!gs.lastAction && !this.hasSeenInitialHand && gs.status === RoomStatus.ACTIVE) {
      this.triggerDealAnimation();
    } else if (!gs.lastAction && this.lastActionSeq !== 0) {
      this.resetForNewMatch();
    }

    this.detectNewCards(gs.myHand, gs.lastAction);

    if (gs.lastAction && gs.lastAction.seq !== this.lastActionSeq) {
      this.lastActionSeq = gs.lastAction.seq;
      this.triggerActionFeedback(gs.lastAction, gs.myUserId);
    }
  }

  private triggerActionFeedback(action: IGameActionInfo, myUserId: string): void {
    const feedback = buildActionFeedback(action, myUserId);
    this.actionBanner.set(feedback.banner);
    this.hitTargetUserId.set(feedback.hitTargetUserId);
    this.hitBadgeText.set(feedback.badgeText);

    this.bannerTimerSub?.unsubscribe();
    if (feedback.banner || feedback.badgeText) {
      this.bannerTimerSub = timer(ACTION_BANNER_DURATION_MS).subscribe(() => {
        this.actionBanner.set(null);
        this.hitTargetUserId.set(null);
        this.hitBadgeText.set(null);
      });
    }
  }

  private triggerDealAnimation(): void {
    this.dealingCards.set(true);
    this.dealTimerSub?.unsubscribe();
    this.dealTimerSub = timer(DEAL_ANIMATION_DURATION_MS).subscribe(() => {
      this.dealingCards.set(false);
    });
  }
}
