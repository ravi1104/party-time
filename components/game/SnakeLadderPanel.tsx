"use client";
import { useSnakeLadderGame } from "@/hooks/useSnakeLadderGame";
import { SnakeLadderGame } from "./SnakeLadderGame";
import type { MovieRoomTheme } from "@/components/movie-room/theme";

export interface SnakeLadderPanelConfig {
  roomId: string;
  viewerName: string;
  viewerAvatar?: string | null;
  viewerId?: string | null;
  theme: MovieRoomTheme;
  onExit: () => void;
}

export function SnakeLadderPanel({ roomId, viewerName, viewerAvatar, viewerId, theme, onExit }: SnakeLadderPanelConfig) {
  const sl = useSnakeLadderGame({ roomId, viewerName, viewerAvatar, viewerId, enabled: true, joined: true });
  return (
    <SnakeLadderGame
      theme={theme}
      connected={sl.connected}
      players={sl.players}
      gameStarted={sl.gameStarted}
      gameEnded={sl.gameEnded}
      winner={sl.winner}
      currentTurnIndex={sl.currentTurnIndex}
      mySocketId={sl.mySocketId}
      lastRoll={sl.lastRoll}
      waitingForPlayers={sl.waitingForPlayers}
      gameInvite={sl.gameInvite}
      startError={sl.startError}
      serverDifficulty={sl.serverDifficulty}
      serverArena={sl.serverArena}
      serverBoard={sl.serverBoard ?? undefined}
      boardShuffleKey={sl.boardShuffleKey}
      onRollDice={sl.rollDice}
      onRequestStart={(d, b, board, a) => sl.requestStart(d, b, board, a)}
      onShuffle={sl.shuffleBoard}
      onDismissInvite={sl.dismissInvite}
      onStopGame={sl.stopGame}
      onPlayAgain={sl.playAgain}
      onExit={onExit}
    />
  );
}
