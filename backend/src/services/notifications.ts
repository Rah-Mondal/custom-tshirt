import { RowDataPacket } from 'mysql2';
import { Queryable, execute, insert, query, queryOne } from '../config/db';
import { emitToAdmins, emitToUser } from './realtime';

export interface NotificationRow extends RowDataPacket {
  id: number;
  audience: 'admin' | 'user';
  user_id: number | null;
  type: string;
  title: string;
  message: string | null;
  order_id: number | null;
  link: string | null;
  is_read: number;
  created_at: Date;
}

export interface CreateNotificationInput {
  audience?: 'admin' | 'user';
  userId?: number | null;
  type: string;
  title: string;
  message?: string | null;
  orderId?: number | null;
  link?: string | null;
}

/**
 * Writes the notification row and pushes it over the socket so the admin bell
 * updates the moment an order is placed, without a page refresh.
 */
export async function notify(input: CreateNotificationInput, conn?: Queryable): Promise<number> {
  const audience = input.audience ?? 'admin';
  const id = await insert(
    `INSERT INTO notifications (audience, user_id, type, title, message, order_id, link)
     VALUES (?,?,?,?,?,?,?)`,
    [
      audience,
      input.userId ?? null,
      input.type,
      input.title,
      input.message ?? null,
      input.orderId ?? null,
      input.link ?? null,
    ],
    conn,
  );

  const payload = {
    id,
    audience,
    type: input.type,
    title: input.title,
    message: input.message ?? null,
    orderId: input.orderId ?? null,
    link: input.link ?? null,
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  if (audience === 'admin') emitToAdmins('notification:new', payload);
  else if (input.userId) emitToUser(input.userId, 'notification:new', payload);

  return id;
}

export async function listNotifications(options: {
  audience: 'admin' | 'user';
  userId?: number;
  unreadOnly?: boolean;
  limit?: number;
}) {
  const base = ['audience = ?'];
  const values: unknown[] = [options.audience];
  if (options.audience === 'user' && options.userId) {
    base.push('user_id = ?');
    values.push(options.userId);
  }

  const listWhere = options.unreadOnly ? [...base, 'is_read = 0'] : base;

  const rows = await query<NotificationRow>(
    `SELECT * FROM notifications WHERE ${listWhere.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ?`,
    [...values, Math.min(options.limit ?? 50, 200)],
  );

  const unread = await queryOne<{ count: number }>(
    `SELECT COUNT(*) AS count FROM notifications WHERE ${base.join(' AND ')} AND is_read = 0`,
    values,
  );

  return {
    items: rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      orderId: row.order_id,
      link: row.link,
      isRead: Boolean(row.is_read),
      createdAt: row.created_at,
    })),
    unreadCount: Number(unread?.count ?? 0),
  };
}

export async function markRead(ids: number[], audience: 'admin' | 'user', userId?: number) {
  if (!ids.length) return;
  const scoped = audience === 'user' && userId;
  await execute(
    `UPDATE notifications SET is_read = 1
     WHERE id IN (${ids.map(() => '?').join(',')}) AND audience = ?${scoped ? ' AND user_id = ?' : ''}`,
    scoped ? [...ids, audience, userId] : [...ids, audience],
  );
}

export async function markAllRead(audience: 'admin' | 'user', userId?: number) {
  const scoped = audience === 'user' && userId;
  await execute(
    `UPDATE notifications SET is_read = 1 WHERE audience = ? AND is_read = 0${scoped ? ' AND user_id = ?' : ''}`,
    scoped ? [audience, userId] : [audience],
  );
}
