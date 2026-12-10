import type { ActionBannerTone } from '@app/enums/action-banner-tone.enum';
import type { ICard } from '@shared/interfaces/uno.interface';

export interface IActionBanner {
  seq: number;
  text: string;
  tone: ActionBannerTone;
}

export interface IActionFeedbackView {
  banner: IActionBanner | null;
  badgeText: string | null;
  hitTargetUserId: string | null;
}

export interface IOpponentViewModel {
  avatarInitial: string;
  cardCountLabel: string;
  hasHit: boolean;
  hitBadgeText: string | null;
  isActiveTurn: boolean;
  isLastCard: boolean;
  isOffline: boolean;
  showCatchButton: boolean;
  showTurnPill: boolean;
  userId: string;
  username: string;
}

export interface IHandCardViewModel {
  card: ICard;
  colorClass: string;
  displayValue: string;
  index: number;
  isNew: boolean;
  isPlayable: boolean;
}

export interface ITopDiscardViewModel {
  animKey: string;
  colorClass: string;
  displayValue: string;
}
