import {
  DUPLICATED_CARD_VALUES,
  STANDARD_CARD_COLORS,
  WILD_CARD_COPIES,
} from '../../../../shared/constants/uno.constants';
import { CardColor } from '../../../../shared/enums/card-color.enum';
import { CardValue } from '../../../../shared/enums/card-value.enum';
import type { ICard } from '../../../../shared/interfaces/uno.interface';

export function buildUnoDeck(): ICard[] {
  const deck: ICard[] = [];

  for (const color of STANDARD_CARD_COLORS) {
    deck.push({ id: `${color}_${CardValue.ZERO}_0`, color, value: CardValue.ZERO });
    for (const value of DUPLICATED_CARD_VALUES) {
      deck.push({ id: `${color}_${value}_0`, color, value });
      deck.push({ id: `${color}_${value}_1`, color, value });
    }
  }

  for (let i = 0; i < WILD_CARD_COPIES; i++) {
    deck.push({
      id: `WILD_${CardValue.WILD}_${i}`,
      color: CardColor.WILD,
      value: CardValue.WILD,
    });
    deck.push({
      id: `WILD_${CardValue.WILD_DRAW_FOUR}_${i}`,
      color: CardColor.WILD,
      value: CardValue.WILD_DRAW_FOUR,
    });
  }

  return deck;
}

export function shuffleCards(cards: ICard[]): ICard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
