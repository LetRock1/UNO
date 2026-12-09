import type { CardColor } from '../enums/card-color.enum';
import type { CardValue } from '../enums/card-value.enum';

export interface ICard {
  id: string;
  color: CardColor;
  value: CardValue;
}
