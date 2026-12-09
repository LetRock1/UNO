import { CardColor } from '../enums/card-color.enum';
import { CardValue } from '../enums/card-value.enum';

export const MIN_UNO_PLAYERS = 2;
export const MAX_UNO_PLAYERS = 10;
export const INITIAL_HAND_SIZE = 7;
export const WILD_CARD_COPIES = 4;
export const UNO_CATCH_PENALTY_CARDS = 2;
export const DRAW_TWO_PENALTY_CARDS = 2;
export const WILD_DRAW_FOUR_PENALTY_CARDS = 4;

export const STANDARD_CARD_COLORS: readonly CardColor[] = [
  CardColor.RED,
  CardColor.YELLOW,
  CardColor.GREEN,
  CardColor.BLUE,
];

export const DUPLICATED_CARD_VALUES: readonly CardValue[] = [
  CardValue.ONE,
  CardValue.TWO,
  CardValue.THREE,
  CardValue.FOUR,
  CardValue.FIVE,
  CardValue.SIX,
  CardValue.SEVEN,
  CardValue.EIGHT,
  CardValue.NINE,
  CardValue.SKIP,
  CardValue.REVERSE,
  CardValue.DRAW_TWO,
];
