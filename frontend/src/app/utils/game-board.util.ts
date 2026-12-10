import { ActionBannerTone } from '@app/enums/action-banner-tone.enum';
import type {
  IActionBanner,
  IActionFeedbackView,
  IHandCardViewModel,
  IOpponentViewModel,
  ITopDiscardViewModel,
} from '@app/interfaces/game-board.interface';
import { CardValue } from '@shared/enums/card-value.enum';
import { GameActionType } from '@shared/enums/game-action-type.enum';
import { RoomStatus } from '@shared/enums/room-status.enum';
import { isCardPlayable } from '@shared/helpers/card.helper';
import type { IGameActionInfo, IGameStateView } from '@shared/interfaces/room.interface';
import type { ICard } from '@shared/interfaces/uno.interface';

export function formatCardValue(value: CardValue): string {
  switch (value) {
    case CardValue.REVERSE:
      return 'REV';
    case CardValue.DRAW_TWO:
      return '+2';
    case CardValue.WILD_DRAW_FOUR:
      return '+4';
    default:
      return value;
  }
}

export function buildLeaveWarningMessage(gs: IGameStateView | null): string {
  if (!gs || gs.status !== RoomStatus.ACTIVE) return '';
  const others = gs.players.filter((p) => p.userId !== gs.myUserId);
  if (others.length <= 1) {
    const oppName = others[0]?.username || 'your opponent';
    return `If you leave now, you will forfeit the match and ${oppName} will win immediately.`;
  }
  return `If you leave now, you will forfeit your hand and drop out of this ${gs.players.length}-player match. The remaining players will continue without you.`;
}

export function buildTopDiscardView(gs: IGameStateView | null): ITopDiscardViewModel | null {
  if (!gs?.topDiscard) return null;
  const seq = gs.lastAction?.type === GameActionType.PLAY ? gs.lastAction.seq : 0;
  return {
    animKey: `${gs.topDiscard.id}_${seq}`,
    colorClass: `uno-card card-${gs.topDiscard.color} discard-ring-${gs.activeColor} discard-pop`,
    displayValue: formatCardValue(gs.topDiscard.value),
  };
}

export function buildOpponentViews(
  gs: IGameStateView | null,
  hitTargetUserId: string | null,
  hitBadgeText: string | null,
): IOpponentViewModel[] {
  if (!gs) return [];
  const isActive = gs.status === RoomStatus.ACTIVE;

  return gs.players
    .filter((p) => p.userId !== gs.myUserId)
    .map((opp) => {
      const isTurn = isActive && gs.currentTurnUserId === opp.userId;
      const isVulnerable = isActive && gs.unoVulnerableUserIds.includes(opp.userId);
      return {
        avatarInitial: (opp.username.charAt(0) || 'P').toUpperCase(),
        cardCountLabel: `${opp.cardCount} ${opp.cardCount === 1 ? 'card' : 'cards'}`,
        hasHit: hitTargetUserId === opp.userId,
        hitBadgeText: hitTargetUserId === opp.userId ? hitBadgeText : null,
        isActiveTurn: isTurn,
        isLastCard: isActive && opp.cardCount === 1,
        isOffline: !opp.connected,
        showCatchButton: isVulnerable,
        showTurnPill: !isVulnerable && isTurn,
        userId: opp.userId,
        username: opp.username,
      };
    });
}

export function isHandCardPlayable(gs: IGameStateView | null, card: ICard): boolean {
  if (
    !gs ||
    gs.status !== RoomStatus.ACTIVE ||
    gs.currentTurnUserId !== gs.myUserId ||
    !gs.topDiscard
  ) {
    return false;
  }
  // Restrict play strictly to the newly drawn card while a draw-and-play choice is active
  if (gs.drawnPlayableCardId) {
    return card.id === gs.drawnPlayableCardId;
  }
  return isCardPlayable(card, gs.topDiscard, gs.activeColor);
}

export function buildHandCardViews(
  gs: IGameStateView | null,
  newlyArrivedIds: ReadonlySet<string>,
): IHandCardViewModel[] {
  if (!gs) return [];
  return gs.myHand.map((card, index) => ({
    card,
    colorClass: `uno-card card-${card.color} hand-card`,
    displayValue: formatCardValue(card.value),
    index,
    isNew: newlyArrivedIds.has(card.id),
    isPlayable: isHandCardPlayable(gs, card),
  }));
}

export function buildActionFeedback(
  action: IGameActionInfo,
  myUserId: string,
): IActionFeedbackView {
  const actorLabel = action.actorUserId === myUserId ? 'You' : action.actorUsername;
  const targetLabel = action.targetUserId === myUserId ? 'You' : action.targetUsername || 'Player';
  let banner: IActionBanner | null = null;
  let badgeText: string | null = null;

  if (action.type === GameActionType.PASS) {
    banner = { seq: action.seq, text: `${actorLabel} passed`, tone: ActionBannerTone.DRAW };
  } else if (action.type === GameActionType.CATCH_UNO) {
    banner = {
      seq: action.seq,
      text: `${actorLabel} caught ${targetLabel} without UNO! (+2)`,
      tone: ActionBannerTone.PENALTY,
    };
    badgeText = '+2';
  } else if (action.type === GameActionType.DRAW && action.drawCount) {
    banner = { seq: action.seq, text: `${actorLabel} drew a card`, tone: ActionBannerTone.DRAW };
  } else if (action.cardValue === CardValue.WILD_DRAW_FOUR) {
    banner = {
      seq: action.seq,
      text: `${targetLabel} must draw 4 cards (${action.chosenColor})`,
      tone: ActionBannerTone.PENALTY,
    };
    badgeText = '+4';
  } else if (action.cardValue === CardValue.DRAW_TWO) {
    banner = {
      seq: action.seq,
      text: `${targetLabel} must draw 2 cards`,
      tone: ActionBannerTone.PENALTY,
    };
    badgeText = '+2';
  } else if (action.cardValue === CardValue.SKIP) {
    banner = { seq: action.seq, text: `${targetLabel} skipped!`, tone: ActionBannerTone.SKIP };
    badgeText = 'SKIP';
  } else if (action.cardValue === CardValue.REVERSE) {
    banner = {
      seq: action.seq,
      text: action.targetUserId ? `Reversed! ${targetLabel} skipped` : 'Direction Reversed!',
      tone: ActionBannerTone.REVERSE,
    };
  } else if (action.cardValue === CardValue.WILD) {
    banner = {
      seq: action.seq,
      text: `Color changed to ${action.chosenColor}`,
      tone: ActionBannerTone.WILD,
    };
  }

  return {
    banner,
    badgeText,
    hitTargetUserId: badgeText ? action.targetUserId : null,
  };
}
