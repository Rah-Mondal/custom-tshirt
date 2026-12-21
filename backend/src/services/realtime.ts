import { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { verifyAccessToken } from '../utils/jwt';

let io: SocketServer | null = null;

export const ADMIN_ROOM = 'admins';
export const userRoom = (userId: number) => `user:${userId}`;

/**
 * Socket.io powers the "new order" bell in the admin panel and live order
 * tracking on the storefront. Clients authenticate with the same access token.
 */
export function initRealtime(server: HttpServer): SocketServer {
  io = new SocketServer(server, {
    cors: { origin: env.corsOrigins, credentials: true },
    path: '/socket.io',
  });

  io.use((socket: Socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers.authorization as string | undefined)?.replace(/^Bearer /i, '');

    // Anonymous sockets are allowed — they just never join a private room.
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        socket.data.user = { id: payload.sub, role: payload.role, email: payload.email };
      } catch {
        /* keep the connection, treat it as anonymous */
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as { id: number; role: string } | undefined;
    if (user) {
      socket.join(userRoom(user.id));
      if (user.role === 'admin' || user.role === 'staff') socket.join(ADMIN_ROOM);
    }

    // Anyone holding the order number can follow that order's public timeline.
    socket.on('track:subscribe', (orderNumber: unknown) => {
      if (typeof orderNumber === 'string' && orderNumber.length <= 40) {
        socket.join(`order:${orderNumber}`);
      }
    });
    socket.on('track:unsubscribe', (orderNumber: unknown) => {
      if (typeof orderNumber === 'string') socket.leave(`order:${orderNumber}`);
    });
  });

  return io;
}

export function emitToAdmins(event: string, payload: unknown): void {
  io?.to(ADMIN_ROOM).emit(event, payload);
}

export function emitToUser(userId: number, event: string, payload: unknown): void {
  io?.to(userRoom(userId)).emit(event, payload);
}

export function emitToOrder(orderNumber: string, event: string, payload: unknown): void {
  io?.to(`order:${orderNumber}`).emit(event, payload);
}
