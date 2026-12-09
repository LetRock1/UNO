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
import type { ICard } from '../../../shared/interfaces/uno.interface';
import { buildUnoDeck, shuffleCards } from './helpers/deck.helper';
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

    if (card.color === CardColor.WILD) {
      if (!chosenColor || !STANDARD_CARD_COLORS.includes(chosenColor)) {
        throw new Error('Must choose a valid color for a Wild card');
      }
    }

    currentPlayer.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    game.activeColor = card.color === CardColor.WILD ? chosenColor! : card.color;
    game.drawnPlayableCardId = null;
    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== playerId);

    // Winning with +2 or +4 still deals the penalty cards to the next player before ending
    if (currentPlayer.hand.length === 0) {
      let affectedPlayerId: string | null = null;
      if (card.value === CardValue.DRAW_TWO) {
        affectedPlayerId = this.giveCardsToNextPlayer(game, DRAW_TWO_PENALTY_CARDS);
      } else if (card.value === CardValue.WILD_DRAW_FOUR) {
        affectedPlayerId = this.giveCardsToNextPlayer(game, WILD_DRAW_FOUR_PENALTY_CARDS);
      }
      game.winnerId = playerId;
      return { game, playedCard: card, affectedPlayerId };
    }

    if (currentPlayer.hand.length === 1) {
      game.unoVulnerablePlayerIds.push(playerId);
    }

    let affectedPlayerId: string | null = null;
    const nextPlayerId = this.getNextPlayerId(game);

    // In a 2-player match Reverse acts as Skip so the current player goes again
    if (card.value === CardValue.REVERSE) {
      game.direction = (game.direction * -1) as 1 | -1;
      if (game.players.length === 2) {
        affectedPlayerId = nextPlayerId;
        this.advanceTurn(game, 2);
      } else {
        this.advanceTurn(game, 1);
      }
    } else if (card.value === CardValue.SKIP) {
      affectedPlayerId = nextPlayerId;
      this.advanceTurn(game, 2);
    } else if (card.value === CardValue.DRAW_TWO) {
      affectedPlayerId = this.giveCardsToNextPlayer(game, DRAW_TWO_PENALTY_CARDS);
      this.advanceTurn(game, 2);
    } else if (card.value === CardValue.WILD_DRAW_FOUR) {
      affectedPlayerId = this.giveCardsToNextPlayer(game, WILD_DRAW_FOUR_PENALTY_CARDS);
      this.advanceTurn(game, 2);
    } else {
      this.advanceTurn(game, 1);
    }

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

    const drawnCard = this.drawFromPile(game);
    const topDiscard = game.discardPile[game.discardPile.length - 1];

    // Hold turn if the single drawn card is playable; player may play only that card or pass
    if (drawnCard) {
      currentPlayer.hand.push(drawnCard);
      if (topDiscard && isCardPlayable(drawnCard, topDiscard, game.activeColor)) {
        game.drawnPlayableCardId = drawnCard.id;
        return { game, drawnCard, canPlayDrawn: true };
      }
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

    for (let i = 0; i < UNO_CATCH_PENALTY_CARDS; i++) {
      const card = this.drawFromPile(game);
      if (card) {
        target.hand.push(card);
      }
    }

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
    const len = game.players.length;
    if (len === 0) return;
    game.currentPlayerIndex =
      (((game.currentPlayerIndex + game.direction * steps) % len) + len) % len;
  }

  private getNextPlayerId(game: IGameState): string | null {
    const len = game.players.length;
    if (len === 0) return null;
    const nextIdx = (((game.currentPlayerIndex + game.direction) % len) + len) % len;
    return game.players[nextIdx]?.id ?? null;
  }

  private giveCardsToNextPlayer(game: IGameState, count: number): string | null {
    const len = game.players.length;
    if (len === 0) return null;
    const nextIdx = (((game.currentPlayerIndex + game.direction) % len) + len) % len;
    const target = game.players[nextIdx];
    for (let i = 0; i < count; i++) {
      const card = this.drawFromPile(game);
      if (card) {
        target.hand.push(card);
      }
    }
    game.unoVulnerablePlayerIds = game.unoVulnerablePlayerIds.filter((id) => id !== target.id);
    return target.id;
  }

  private drawFromPile(game: IGameState): ICard | null {
    // Recycle all discards except the top card back into the draw pile when exhausted
    if (game.drawPile.length === 0) {
      if (game.discardPile.length <= 1) {
        return null;
      }
      const topCard = game.discardPile.pop()!;
      const recycled = game.discardPile.splice(0);
      game.discardPile = [topCard];
      game.drawPile = shuffleCards(recycled);
    }

    const card = game.drawPile.pop();
    return card ?? null;
  }
}
