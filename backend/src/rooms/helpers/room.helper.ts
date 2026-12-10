import { ROOM_CODE_LENGTH } from '../../../../shared/constants/room.constants';
import { CardColor } from '../../../../shared/enums/card-color.enum';
import { CardValue } from '../../../../shared/enums/card-value.enum';
import { RoomStatus } from '../../../../shared/enums/room-status.enum';
import type { ILobbyState } from '../../../../shared/interfaces/room.interface';
import type { IGameState } from '../../uno/interfaces/uno.interface';
import { ROOM_CODE_CHARS } from '../constants/rooms.constants';
import type { IGameStateRecipient, IRoomSeat, IRoomSession } from '../interfaces/room.interface';

function buildRandomRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function generateUniqueRoomCode(existingRooms: ReadonlyMap<string, IRoomSession>): string {
  let code = buildRandomRoomCode();
  while (existingRooms.has(code)) {
    code = buildRandomRoomCode();
  }
  return code;
}

export function transferRoomHostIfNeeded(room: IRoomSession, leavingUserId: string): void {
  if (room.hostUserId !== leavingUserId || room.seats.size === 0) {
    return;
  }
  const nextHost = room.seats.values().next().value as IRoomSeat;
  room.hostUserId = nextHost.userId;
  if (room.status === RoomStatus.WAITING) {
    nextHost.ready = true;
  }
}

export function hasConnectedRoomPlayer(room: IRoomSession): boolean {
  for (const seat of room.seats.values()) {
    if (seat.connected) {
      return true;
    }
  }
  return false;
}

export function buildLobbyStateView(room: IRoomSession): ILobbyState {
  const players = Array.from(room.seats.values()).map((seat) => ({
    userId: seat.userId,
    username: seat.username,
    ready: seat.ready,
    connected: seat.connected,
    isHost: seat.userId === room.hostUserId,
  }));

  return {
    roomCode: room.roomCode,
    hostUserId: room.hostUserId,
    status: room.status,
    players,
  };
}

export function buildGameStateRecipientsView(
  room: IRoomSession,
  game: IGameState,
): IGameStateRecipient[] {
  const playersSummary = game.players.map((player) => {
    const seat = room.seats.get(player.id);
    return {
      userId: player.id,
      username: seat?.username ?? 'Player',
      cardCount: player.hand.length,
      connected: seat?.connected ?? false,
      isHost: room.hostUserId === player.id,
    };
  });

  const topDiscard = game.discardPile[game.discardPile.length - 1] ?? null;
  const currentTurnUserId = game.players[game.currentPlayerIndex]?.id ?? null;
  const rematchVotes = Array.from(room.rematchVotes);
  const recipients: IGameStateRecipient[] = [];

  // Emit individualized state per socket so each player only receives their own hand
  for (const seat of room.seats.values()) {
    if (!seat.connected || !seat.socketId) continue;

    const gamePlayer = game.players.find((p) => p.id === seat.userId);
    recipients.push({
      socketId: seat.socketId,
      state: {
        roomCode: room.roomCode,
        hostUserId: room.hostUserId,
        status: room.status,
        myUserId: seat.userId,
        myHand: gamePlayer ? gamePlayer.hand : [],
        players: playersSummary,
        topDiscard,
        activeColor: game.activeColor,
        direction: game.direction,
        currentTurnUserId,
        drawPileCount: game.drawPile.length,
        drawnPlayableCardId: seat.userId === currentTurnUserId ? game.drawnPlayableCardId : null,
        unoVulnerableUserIds: game.unoVulnerablePlayerIds,
        lastEvent: room.lastEvent,
        lastAction: room.lastAction,
        result: room.result,
        rematchVotes,
      },
    });
  }

  return recipients;
}

export function formatPlayActionEvent(
  actorUsername: string,
  cardColor: CardColor,
  cardValue: CardValue,
  colorLabel: string,
  targetUsername: string | null,
): string {
  if (cardValue === CardValue.WILD_DRAW_FOUR && targetUsername) {
    return `${actorUsername} hit ${targetUsername} with +4 (${colorLabel})!`;
  }
  if (cardValue === CardValue.DRAW_TWO && targetUsername) {
    return `${actorUsername} hit ${targetUsername} with +2!`;
  }
  if (cardValue === CardValue.SKIP && targetUsername) {
    return `${actorUsername} skipped ${targetUsername}!`;
  }
  if (cardValue === CardValue.REVERSE) {
    return targetUsername
      ? `${actorUsername} reversed & skipped ${targetUsername}!`
      : `${actorUsername} reversed direction!`;
  }
  if (cardColor === CardColor.WILD) {
    return `${actorUsername} played WILD → ${colorLabel}!`;
  }
  return `${actorUsername} played ${colorLabel} ${cardValue}.`;
}
