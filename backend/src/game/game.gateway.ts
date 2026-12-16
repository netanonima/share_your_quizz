import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  UseFilters,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { Game } from './game';
import { AnswerDto, JoinDto, KickDto, ResumeDto, SaveDto } from './game.dto';
import { GameService } from './game.service';
import { GameError } from './game.types';
import { hostView, playerView } from './game-views';

interface SocketData {
  role?: 'host' | 'player';
  code?: string;
  playerId?: string;
}

/** Sends every refused message back to its author as an `error` event. */
@Catch()
class GameExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();
    if (exception instanceof GameError) {
      client.emit('error', {
        code: exception.code,
        message: exception.message,
      });
    } else if (
      exception instanceof WsException ||
      exception instanceof HttpException
    ) {
      client.emit('error', {
        code: 'INVALID_MESSAGE',
        message: 'Invalid message.',
      });
    } else {
      console.error('Game error:', exception);
      client.emit('error', { code: 'SERVER_ERROR', message: 'Server error.' });
    }
  }
}

const allowedOrigin = () => new ConfigService().get<string>('FRONTEND_URL');

@UseFilters(new GameExceptionFilter())
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: () => new WsException('Invalid message.'),
  }),
)
@WebSocketGateway({
  namespace: 'game',
  cors: {
    origin: (origin, callback) => {
      const allowed = allowedOrigin();
      callback(null, !allowed || origin === allowed);
    },
  },
})
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private server: Namespace;

  constructor(
    private readonly games: GameService,
    private readonly jwt: JwtService,
  ) {}

  afterInit(): void {
    this.games.onRemove = (game) => {
      this.socketsOf(game).forEach((id) =>
        this.server.sockets.get(id)?.disconnect(true),
      );
    };
  }

  /** A connection with a JWT in its handshake is a host; any other a player. */
  async handleConnection(client: Socket): Promise<void> {
    const auth = (client.handshake.auth ?? {}) as Record<string, unknown>;
    if (!auth.token) return; // a player: waits for player:join / player:resume

    try {
      const payload = this.jwt.verify<{ userId: number }>(String(auth.token));
      const { game, closed } = await this.games.openForHost(
        Number(payload.userId),
        Number(auth.sessionId),
        String(auth.locale ?? 'en'),
      );
      closed.forEach((g) => this.broadcast(g));

      const previous = game.hostSocketId;
      if (previous && previous !== client.id) {
        const old = this.server.sockets.get(previous);
        old?.emit('error', {
          code: 'HOST_REPLACED',
          message: 'The game was opened somewhere else.',
        });
        old?.disconnect(true);
      }
      game.hostSocketId = client.id;
      this.data(client).role = 'host';
      this.data(client).code = game.code;
      this.broadcast(game);
    } catch (err) {
      const code = err instanceof GameError ? err.code : 'UNAUTHORIZED';
      client.emit('error', { code, message: 'Cannot open this game.' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const { role, code, playerId } = this.data(client);
    if (!code) return;
    let game: Game;
    try {
      game = this.games.get(code);
    } catch {
      return;
    }
    if (role === 'host' && game.hostSocketId === client.id) {
      game.hostSocketId = null;
    }
    const player = playerId ? game.getPlayer(playerId) : undefined;
    if (role === 'player' && player && player.socketId === client.id) {
      game.disconnectPlayer(player);
    }
    this.broadcast(game);
  }

  // ---- players ----

  @SubscribeMessage('player:join')
  async join(@ConnectedSocket() client: Socket, @MessageBody() dto: JoinDto) {
    const game = this.games.get(dto.code);
    const ip = this.games.clientIp(
      client.handshake.address,
      client.handshake.headers['x-forwarded-for'],
    );
    const player = await this.games.join(game, dto.pseudo, ip);
    this.attachPlayer(client, game, player.id);
    client.emit('joined', { code: game.code, token: player.token });
    this.broadcast(game);
  }

  @SubscribeMessage('player:resume')
  resume(@ConnectedSocket() client: Socket, @MessageBody() dto: ResumeDto) {
    const game = this.games.get(dto.code);
    const player = game.resume(dto.token, Date.now());
    const previous = player.socketId;
    if (previous && previous !== client.id) {
      this.server.sockets.get(previous)?.disconnect(true);
    }
    this.attachPlayer(client, game, player.id);
    this.broadcast(game);
  }

  @SubscribeMessage('player:answer')
  answer(@ConnectedSocket() client: Socket, @MessageBody() dto: AnswerDto) {
    const { game, playerId } = this.playerContext(client);
    game.answer(playerId, dto.questionIndex, dto.choiceId, Date.now());
    this.broadcast(game);
  }

  // ---- host ----

  @SubscribeMessage('host:continue')
  async continue(@ConnectedSocket() client: Socket) {
    const game = this.hostGame(client);
    game.advance(Date.now());
    if (game.phase === 'podium') await this.games.recordWinner(game);
    if (game.phase === 'save') await this.games.loadSaveOptions(game);
    this.broadcast(game);
  }

  @SubscribeMessage('host:kick')
  kick(@ConnectedSocket() client: Socket, @MessageBody() dto: KickDto) {
    const game = this.hostGame(client);
    const player = game.kick(dto.playerId, Date.now());
    if (player.socketId) {
      const socket = this.server.sockets.get(player.socketId);
      socket?.emit('kicked');
      socket?.disconnect(true);
    }
    this.broadcast(game);
  }

  @SubscribeMessage('host:save')
  async save(@ConnectedSocket() client: Socket, @MessageBody() dto: SaveDto) {
    const game = this.hostGame(client);
    if (game.phase !== 'save') {
      throw new GameError('NOT_NOW', 'The game is not over yet.');
    }
    if (dto.mode === 'none') {
      game.end(Date.now());
    } else if (dto.mode === 'existing') {
      if (dto.leaderboardId === undefined) {
        throw new GameError('LEADERBOARD_REQUIRED', 'Choose a leaderboard.');
      }
      await this.games.saveScores(game, {
        mode: 'existing',
        leaderboardId: dto.leaderboardId,
      });
    } else {
      const name = (dto.name ?? '').trim();
      if (!name) {
        throw new GameError('NAME_REQUIRED', 'Give the leaderboard a name.');
      }
      await this.games.saveScores(game, { mode: 'new', name });
    }
    this.broadcast(game);
  }

  // ---- helpers ----

  /** Sends its own view to the host and to every connected player. */
  private broadcast(game: Game): void {
    const now = Date.now();
    if (game.hostSocketId) {
      this.server.to(game.hostSocketId).emit('state', hostView(game, now));
    }
    for (const player of game.listPlayers()) {
      if (player.socketId) {
        this.server.to(player.socketId).emit('state', playerView(game, player));
      }
    }
  }

  private attachPlayer(client: Socket, game: Game, playerId: string): void {
    const data = this.data(client);
    // A socket that was already someone else (e.g. "not me") releases them.
    if (data.playerId && data.playerId !== playerId && data.code) {
      try {
        const old = this.games.get(data.code).getPlayer(data.playerId);
        if (old?.socketId === client.id) {
          this.games.get(data.code).disconnectPlayer(old);
        }
      } catch {
        // previous game gone
      }
    }
    const player = game.getPlayer(playerId);
    if (player) game.connectPlayer(player, client.id);
    data.role = 'player';
    data.code = game.code;
    data.playerId = playerId;
  }

  private hostGame(client: Socket): Game {
    const { role, code } = this.data(client);
    if (role !== 'host' || !code) {
      throw new GameError('FORBIDDEN', 'Only the host can do this.');
    }
    const game = this.games.get(code);
    if (game.hostSocketId !== client.id) {
      throw new GameError('FORBIDDEN', 'Only the host can do this.');
    }
    return game;
  }

  private playerContext(client: Socket): { game: Game; playerId: string } {
    const { role, code, playerId } = this.data(client);
    if (role !== 'player' || !code || !playerId) {
      throw new GameError('NOT_JOINED', 'Join the game first.');
    }
    return { game: this.games.get(code), playerId };
  }

  private socketsOf(game: Game): string[] {
    const ids = game
      .listPlayers()
      .map((p) => p.socketId)
      .filter((id): id is string => !!id);
    if (game.hostSocketId) ids.push(game.hostSocketId);
    return ids;
  }

  private data(client: Socket): SocketData {
    return client.data as SocketData;
  }
}
