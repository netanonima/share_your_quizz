import { Injectable, OnDestroy, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { BACKEND_URL } from '../constants';
import { GameErrorEvent, HostView, PlayerView } from './game.types';

const TOKEN_KEY = (code: string) => `syq-game:${code}`;

/**
 * One connection to the /game namespace. Provided per page (host or
 * player), so leaving the page closes the connection.
 */
@Injectable()
export class GameSocketService implements OnDestroy {
  readonly hostState = signal<HostView | null>(null);
  readonly playerState = signal<PlayerView | null>(null);
  readonly error = signal<GameErrorEvent | null>(null);
  readonly connected = signal(false);
  readonly kicked = signal(false);

  private socket?: Socket;
  private resumeWith?: { code: string; token: string };

  connectAsHost(sessionId: number, token: string, locale: string): void {
    this.open({ token, sessionId, locale });
  }

  connectAsPlayer(): void {
    this.open({});
  }

  // ---- player ----

  /** Token saved by this browser for a game, to come back as the same player. */
  savedToken(code: string): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY(code));
    } catch {
      return null;
    }
  }

  resume(code: string, token: string): void {
    this.resumeWith = { code, token };
    if (this.socket?.connected) this.socket.emit('player:resume', this.resumeWith);
  }

  join(code: string, pseudo: string): void {
    this.error.set(null);
    this.socket?.emit('player:join', { code, pseudo });
  }

  /** "Not me": forget the saved player and start again with a new connection. */
  forget(code: string): void {
    try {
      localStorage.removeItem(TOKEN_KEY(code));
    } catch {
      // storage unavailable
    }
    this.resumeWith = undefined;
    this.playerState.set(null);
    this.error.set(null);
    this.socket?.disconnect();
    this.socket?.connect();
  }

  answer(questionIndex: number, choiceId: number): void {
    this.socket?.emit('player:answer', { questionIndex, choiceId });
  }

  // ---- host ----

  continue(): void {
    this.error.set(null);
    this.socket?.emit('host:continue');
  }

  kick(playerId: string): void {
    this.socket?.emit('host:kick', { playerId });
  }

  save(
    target:
      | { mode: 'none' }
      | { mode: 'existing'; leaderboardId: number }
      | { mode: 'new'; name: string },
  ): void {
    this.error.set(null);
    this.socket?.emit('host:save', target);
  }

  ngOnDestroy(): void {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
  }

  private open(auth: Record<string, unknown>): void {
    this.socket?.disconnect();
    const socket = io(`${BACKEND_URL}/game`, {
      auth,
      transports: ['websocket', 'polling'],
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.connected.set(true);
      // After a network loss or a phone waking up: come back as the same player.
      if (this.resumeWith) socket.emit('player:resume', this.resumeWith);
    });
    socket.on('disconnect', () => this.connected.set(false));
    socket.on('state', (state: HostView | PlayerView) => {
      if (state.role === 'host') this.hostState.set(state);
      else this.playerState.set(state);
    });
    socket.on('joined', ({ code, token }: { code: string; token: string }) => {
      this.resumeWith = { code, token };
      try {
        localStorage.setItem(TOKEN_KEY(code), token);
      } catch {
        // storage unavailable: resume works until the page is closed
      }
    });
    socket.on('kicked', () => {
      if (this.resumeWith) {
        try {
          localStorage.removeItem(TOKEN_KEY(this.resumeWith.code));
        } catch {
          // storage unavailable
        }
      }
      this.resumeWith = undefined;
      this.kicked.set(true);
    });
    socket.on('error', (error: GameErrorEvent) => {
      if (['UNKNOWN_PLAYER', 'KICKED'].includes(error.code) && this.resumeWith) {
        try {
          localStorage.removeItem(TOKEN_KEY(this.resumeWith.code));
        } catch {
          // storage unavailable
        }
        this.resumeWith = undefined;
        if (error.code === 'KICKED') this.kicked.set(true);
      }
      this.error.set(error);
    });
  }
}
