import { Injectable } from '@nestjs/common';
import {
  DRAW_TWO_PENALTY_CARDS,
  INITIAL_HAND_SIZE,
  MAX_UNO_PLAYERS,
  MIN_UNO_PLAYERS,
  STANDARD_CARD_COLORS,
  UNO_CATCH_PENALTY_CARDS,
  WILD_DRAW_FOUR_PENALTY_CARDS,
} from '../../../shared/constants/uno.constants';
import { CardColor } from '../../../shared/enums/card-color.enum';
import { CardValue } from '../../../shared/enums/card-value.enum';
import { isCardPlayable } from '../../../shared/helpers/card.helper';
import { buildUnoDeck, shuffleCards } from './helpers/deck.helper';
import { dealCardsToPlayer, drawCardFromPile, getShiftedPlayerIndex } from './helpers/uno.helper';
import type {
  IDrawCardResult,
  IGameState,
  IPlayCardResult,
  IPlayer,
  IRemovePlayerResult,
} from './interfaces/uno.interface';

@Injectable()
export class UnoService {
  private readonly games = new Map<string, IGameState>();

  createGame(roomCode: string, playerIds: string[]): IGameState {
    if (playerIds.length < MIN_UNO_PLAYERS || playerIds.length > MAX_UNO_PLAYERS) {
      throw new Error(`UNO requires ${MIN_UNO_PLAYERS} to ${MAX_UNO_PLAYERS} players`);
    }

    const deck = shuffleCards(buildUnoDeck());
    const players: IPlayer[] = playerIds.map((id) => ({
      id,
      hand: deck.splice(0, INITIAL_HAND_SIZE),
    }));

    // Pick a non-Wild starting card for the initial discard pile
    const firstNonWildIndex = deck.findIndex((c) => c.color !== CardColor.WILD);
    const startCard = deck.splice(firstNonWildIndex >= 0 ? firstNonWildIndex : 0, 1)[0];

    const game: IGameState = {
      roomCode,
      players,
      drawPile: deck,
      discardPile: [startCard],
      currentPlayerIndex: 0,
      direction: 1,
      activeColor: startCard.color,
      drawnPlayableCardId: null,
      unoVulnerablePlayerIds: [],
      winnerId: null,
    };

    this.games.set(roomCode, game);
    return game;
  }

  getGame(roomCode: string): IGameState | undefined {
    return this.games.get(roomCode);
  }

  deleteGame(roomCode: string): void {
    this.games.delete(roomCode);
  }

  playCard(
    roomCode: string,
    playerId: string,
    cardId: string,
    chosenColor?: CardColor,
  ): IPlayCardResult {
    const game = this.requireActiveGame(roomCode);
    const currentPlayer = game.players[game.currentPlayerIndex];

    if (currentPlayer.id !== playerId) {
      throw new Error('Not your turn');
    }

    if (game.drawnPlayableCardId && game.drawnPlayableCardId !== cardId) {
      throw new Error('You can only play the drawn card or pass');
    }

    const cardIndex = currentPlayer.hand.findIndex((c) => c.id === cardId);
    if (cardIndex === -1) {
      throw new Error('Card not in hand');
    }

    const card = currentPlayer.hand[cardIndex];
    const topDiscard = game.discardPile[game.discardPile.length - 1];

    if (!isCardPlayable(card, topDiscard, game.activeColor)) {
      throw new Error('Card cannot be played on current discard');
    }

    if (
      card.color === CardColor.WILD &&
      (!chosenColor || !STANDARD_CARD_COLORS.includes(chosenColor))
    ) {
      throw new Error('Must choose a valid color for a Wild card');
    }

    currentPlayer.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    game.activeColor = card.color === CardColor.WILD ? chosenColor! : card.color;
    game.drawnPlayableCardId = null;
    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== playerId);

    // Winning with +2 or +4 still deals the penalty cards to the next player before ending
    if (currentPlayer.hand.length === 0) {
      const affectedPlayerId = this.applyWinningPenalty(game, card.value);
      game.winnerId = playerId;
      return { game, playedCard: card, affectedPlayerId };
    }

    if (currentPlayer.hand.length === 1) {
      game.unoVulnerablePlayerIds.push(playerId);
    }

    const affectedPlayerId = this.applyCardTurnEffect(game, card.value);
    return { game, playedCard: card, affectedPlayerId };
  }

  drawCard(roomCode: string, playerId: string): IDrawCardResult {
    const game = this.requireActiveGame(roomCode);
    const currentPlayer = game.players[game.currentPlayerIndex];

    if (currentPlayer.id !== playerId) {
      throw new Error('Not your turn');
    }

    if (game.drawnPlayableCardId) {
      throw new Error('Already drew a card; play it or pass');
    }

    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== playerId);

    const drawnCard = drawCardFromPile(game);
    const topDiscard = game.discardPile[game.discardPile.length - 1];

    if (drawnCard) {
      currentPlayer.hand.push(drawnCard);
    }

    // Hold turn if the single drawn card is playable; player may play only that card or pass
    if (drawnCard && topDiscard && isCardPlayable(drawnCard, topDiscard, game.activeColor)) {
      game.drawnPlayableCardId = drawnCard.id;
      return { game, drawnCard, canPlayDrawn: true };
    }

    this.advanceTurn(game, 1);
    return { game, drawnCard, canPlayDrawn: false };
  }

  passTurn(roomCode: string, playerId: string): IGameState {
    const game = this.requireActiveGame(roomCode);
    const currentPlayer = game.players[game.currentPlayerIndex];

    if (currentPlayer.id !== playerId) {
      throw new Error('Not your turn');
    }

    if (!game.drawnPlayableCardId) {
      throw new Error('Must draw a card before passing');
    }

    game.drawnPlayableCardId = null;
    this.advanceTurn(game, 1);
    return game;
  }

  declareUno(roomCode: string, playerId: string): IGameState {
    const game = this.requireActiveGame(roomCode);
    const player = game.players.find((p) => p.id === playerId);
    if (!player) {
      throw new Error('Player not in game');
    }

    if (game.unoVulnerablePlayerIds.includes(playerId)) {
      game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== playerId);
      return game;
    }

    throw new Error('Can only declare UNO when down to 1 card');
  }

  catchUno(roomCode: string, catcherId: string, targetUserId: string): IGameState {
    const game = this.requireActiveGame(roomCode);
    const catcher = game.players.find((p) => p.id === catcherId);
    const target = game.players.find((p) => p.id === targetUserId);

    if (!catcher || !target) {
      throw new Error('Player not in game');
    }

    if (!game.unoVulnerablePlayerIds.includes(targetUserId) || catcherId === targetUserId) {
      throw new Error('No UNO violation to catch');
    }

    dealCardsToPlayer(game, target, UNO_CATCH_PENALTY_CARDS);

    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== targetUserId);
    return game;
  }

  removePlayer(roomCode: string, playerId: string): IRemovePlayerResult {
    const game = this.games.get(roomCode);
    if (!game) {
      throw new Error('Game not found');
    }

    const index = game.players.findIndex((p) => p.id === playerId);
    if (index === -1) {
      throw new Error('Player not in game');
    }

    const [removed] = game.players.splice(index, 1);
    const cardsRemaining = removed.hand.length;

    if (removed.hand.length > 0) {
      game.drawPile.push(...removed.hand);
      game.drawPile = shuffleCards(game.drawPile);
    }

    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== playerId);
    if (index === game.currentPlayerIndex) {
      game.drawnPlayableCardId = null;
    }

    if (game.players.length === 0) {
      game.currentPlayerIndex = 0;
    } else if (index < game.currentPlayerIndex) {
      game.currentPlayerIndex -= 1;
    } else if (game.currentPlayerIndex >= game.players.length) {
      game.currentPlayerIndex = 0;
    }

    if (game.players.length === 1) {
      game.winnerId = game.players[0].id;
    }

    return { game, cardsRemaining };
  }

  private applyWinningPenalty(game: IGameState, value: CardValue): string | null {
    if (value === CardValue.DRAW_TWO) {
      return this.giveCardsToNextPlayer(game, DRAW_TWO_PENALTY_CARDS);
    }
    if (value === CardValue.WILD_DRAW_FOUR) {
      return this.giveCardsToNextPlayer(game, WILD_DRAW_FOUR_PENALTY_CARDS);
    }
    return null;
  }

  private applyCardTurnEffect(game: IGameState, value: CardValue): string | null {
    const nextPlayerId = this.getNextPlayerId(game);

    // In a 2-player match Reverse acts as Skip so the current player goes again
    if (value === CardValue.REVERSE) {
      game.direction = (game.direction * -1) as 1 | -1;
      if (game.players.length === 2) {
        this.advanceTurn(game, 2);
        return nextPlayerId;
      }
      this.advanceTurn(game, 1);
      return null;
    }

    if (value === CardValue.SKIP) {
      this.advanceTurn(game, 2);
      return nextPlayerId;
    }

    if (value === CardValue.DRAW_TWO) {
      const affected = this.giveCardsToNextPlayer(game, DRAW_TWO_PENALTY_CARDS);
      this.advanceTurn(game, 2);
      return affected;
    }

    if (value === CardValue.WILD_DRAW_FOUR) {
      const affected = this.giveCardsToNextPlayer(game, WILD_DRAW_FOUR_PENALTY_CARDS);
      this.advanceTurn(game, 2);
      return affected;
    }

    this.advanceTurn(game, 1);
    return null;
  }

  private requireActiveGame(roomCode: string): IGameState {
    const game = this.games.get(roomCode);
    if (!game) {
      throw new Error('Game not found');
    }
    if (game.winnerId) {
      throw new Error('Game has already ended');
    }
    return game;
  }

  private advanceTurn(game: IGameState, steps: number): void {
    const nextIdx = getShiftedPlayerIndex(game, steps);
    if (nextIdx !== null) {
      game.currentPlayerIndex = nextIdx;
    }
  }

  private getNextPlayerId(game: IGameState): string | null {
    const nextIdx = getShiftedPlayerIndex(game, 1);
    return nextIdx !== null ? (game.players[nextIdx]?.id ?? null) : null;
  }

  private giveCardsToNextPlayer(game: IGameState, count: number): string | null {
    const nextIdx = getShiftedPlayerIndex(game, 1);
    if (nextIdx === null) return null;
    const target = game.players[nextIdx];
    dealCardsToPlayer(game, target, count);
    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== target.id);
    return target.id;
  }
}
