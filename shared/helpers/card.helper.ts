import { CardColor } from '../enums/card-color.enum';
import type { ICard } from '../interfaces/uno.interface';

export function isCardPlayable(card: ICard, topDiscard: ICard, activeColor: CardColor): boolean {
  return (
    card.color === CardColor.WILD || card.color === activeColor || card.value === topDiscard.value
  );
}
