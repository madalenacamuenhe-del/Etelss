import crypto from 'crypto';
import type { Server as HttpServer } from 'http';
import type { Express } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { db, type UserRow } from './db.ts';
import {
  authenticateFromRawCredentials,
  requireAuth,
  type AuthenticatedRequest,
} from './auth.ts';

export interface PublicMessageDTO {
  id: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  authorGrade: string;
  authorAvatar: string;
  content: string;
  subjectTag: string;
  replyToId: string | null;
  replyToAuthor: string | null;
  replyToSnippet: string | null;
  createdAt: string;
}

export interface OnlineUserDTO {
  userId: string;
  fullName: string;
  username: string;
  gradeLevel: string;
  avatarUrl: string;
}

interface PublicMessageRow {
  id: string;
  user_id: string;
  author_name: string;
  author_username: string;
  author_grade: string;
  author_avatar: string;
  content: string;
  subject_tag: string;
  reply_to_id: string | null;
  reply_to_author: string | null;
  reply_to_snippet: string | null;
  created_at: string;
}

interface ClientSession {
  ws: WebSocket;
  user: OnlineUserDTO;
  isAlive: boolean;
  lastSentAt: number;
}

function mapRowToDTO(row: PublicMessageRow): PublicMessageDTO {
  return {
    id: row.id,
    userId: row.user_id,
    authorName: row.author_name,
    authorUsername: row.author_username,
    authorGrade: row.author_grade,
    authorAvatar: row.author_avatar,
    content: row.content,
    subjectTag: row.subject_tag || 'Geral',
    replyToId: row.reply_to_id,
    replyToAuthor: row.reply_to_author,
    replyToSnippet: row.reply_to_snippet,
    createdAt: row.created_at,
  };
}

function loadRecentMessages(limit = 100): PublicMessageDTO[] {
  const rows = db
    .prepare(
      `SELECT * FROM public_messages
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as PublicMessageRow[];
  return rows.reverse().map(mapRowToDTO);
}

const clients = new Map<WebSocket, ClientSession>();
const typingUsers = new Map<string, { username: string; fullName: string; expiresAt: number }>();
const recentIdempotency = new Map<string, { message: PublicMessageDTO; expiresAt: number }>();

function getUniqueOnlineUsers(): OnlineUserDTO[] {
  const byId = new Map<string, OnlineUserDTO>();
  for (const session of clients.values()) {
    byId.set(session.user.userId, session.user);
  }
  return Array.from(byId.values());
}

function getActiveTypingNames(): string[] {
  const now = Date.now();
  const names: string[] = [];
  for (const [uid, entry] of typingUsers.entries()) {
    if (entry.expiresAt <= now) {
      typingUsers.delete(uid);
    } else {
      names.push(entry.fullName.split(' ')[0] || entry.username);
    }
  }
  return names;
}

function broadcastAll(payload: Record<string, unknown>): void {
  const serialized = JSON.stringify(payload);
  for (const [ws] of clients.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function createAndBroadcastMessage(
  user: UserRow,
  rawContent: string,
  rawSubjectTag?: string,
  rawReplyToId?: string | null,
  clientTempId?: string
): { message?: PublicMessageDTO; error?: string; status?: number } {
  const cleanContent = (rawContent || '').trim().slice(0, 800);
  if (!cleanContent) {
    return { error: 'Escreve uma mensagem antes de enviar.', status: 400 };
  }

  // Idempotency guard for reconnect retries
  const cleanTempId = typeof clientTempId === 'string' ? clientTempId.trim().slice(0, 80) : '';
  if (cleanTempId) {
    const key = `${user.id}:${cleanTempId}`;
    const cached = recentIdempotency.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return { message: cached.message };
    }
  }

  const cleanTag = (rawSubjectTag || 'Geral').trim().slice(0, 40) || 'Geral';

  let replyToId: string | null = null;
  let replyToAuthor: string | null = null;
  let replyToSnippet: string | null = null;

  if (typeof rawReplyToId === 'string' && rawReplyToId.trim()) {
    const target = db
      .prepare('SELECT id, author_name, content FROM public_messages WHERE id = ?')
      .get(rawReplyToId.trim()) as
      | { id: string; author_name: string; content: string }
      | undefined;
    if (target) {
      replyToId = target.id;
      replyToAuthor = target.author_name;
      replyToSnippet = target.content.slice(0, 90);
    }
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO public_messages (
      id, user_id, author_name, author_username, author_grade, author_avatar,
      content, subject_tag, reply_to_id, reply_to_author, reply_to_snippet, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    user.id,
    user.full_name,
    user.username,
    user.grade_level,
    user.avatar_url || '',
    cleanContent,
    cleanTag,
    replyToId,
    replyToAuthor,
    replyToSnippet,
    createdAt
  );

  const dto: PublicMessageDTO = {
    id,
    userId: user.id,
    authorName: user.full_name,
    authorUsername: user.username,
    authorGrade: user.grade_level,
    authorAvatar: user.avatar_url || '',
    content: cleanContent,
    subjectTag: cleanTag,
    replyToId,
    replyToAuthor,
    replyToSnippet,
    createdAt,
  };

  if (cleanTempId) {
    recentIdempotency.set(`${user.id}:${cleanTempId}`, {
      message: dto,
      expiresAt: Date.now() + 60_000,
    });
    // Prune old idempotency entries occasionally
    if (recentIdempotency.size > 300) {
      const now = Date.now();
      for (const [k, v] of recentIdempotency.entries()) {
        if (v.expiresAt <= now) recentIdempotency.delete(k);
      }
    }
  }

  typingUsers.delete(user.id);

  broadcastAll({
    type: 'message:created',
    message: dto,
    clientTempId: cleanTempId || undefined,
  });
  broadcastAll({
    type: 'typing:update',
    typingNames: getActiveTypingNames(),
  });

  return { message: dto };
}

function deleteAndBroadcastMessage(
  userId: string,
  messageId: string
): { deleted: boolean; error?: string; status?: number } {
  const existing = db
    .prepare('SELECT id, user_id FROM public_messages WHERE id = ?')
    .get(messageId) as { id: string; user_id: string } | undefined;

  if (!existing) {
    // Idempotent delete: no-op if already removed
    return { deleted: true };
  }
  if (existing.user_id !== userId) {
    return {
      deleted: false,
      error: 'Só podes apagar os teus próprios comentários.',
      status: 403,
    };
  }

  db.prepare('DELETE FROM public_messages WHERE id = ? AND user_id = ?').run(messageId, userId);
  broadcastAll({
    type: 'message:deleted',
    messageId,
  });

  return { deleted: true };
}

export function registerPublicChatRoutes(app: Express): void {
  app.get('/api/public-chat/messages', requireAuth, (_req: AuthenticatedRequest, res) => {
    const messages = loadRecentMessages(100);
    res.json({
      messages,
      onlineUsers: getUniqueOnlineUsers(),
    });
  });

  app.post('/api/public-chat/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const { content, subjectTag, replyToId, clientTempId } = req.body as {
      content?: string;
      subjectTag?: string;
      replyToId?: string | null;
      clientTempId?: string;
    };

    const result = createAndBroadcastMessage(
      req.user!,
      content || '',
      subjectTag,
      replyToId,
      clientTempId
    );
    if (result.error) {
      res.status(result.status || 400).json({ error: result.error });
      return;
    }
    res.status(201).json({ message: result.message });
  });

  app.delete('/api/public-chat/messages/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = deleteAndBroadcastMessage(req.user!.id, String(req.params.id || ''));
    if (result.error) {
      res.status(result.status || 403).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });
}

export function attachPublicChatWebSocket(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/public-chat',
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws/public-chat', 'http://localhost');
    const queryToken = url.searchParams.get('token');
    const user = authenticateFromRawCredentials(req.headers.cookie, queryToken);

    if (!user) {
      ws.close(4001, 'Sessão inválida ou expirada.');
      return;
    }

    const session: ClientSession = {
      ws,
      user: {
        userId: user.id,
        fullName: user.full_name,
        username: user.username,
        gradeLevel: user.grade_level,
        avatarUrl: user.avatar_url || '',
      },
      isAlive: true,
      lastSentAt: 0,
    };

    clients.set(ws, session);

    // Send initial authoritative state to connecting client
    ws.send(
      JSON.stringify({
        type: 'init',
        messages: loadRecentMessages(100),
        onlineUsers: getUniqueOnlineUsers(),
        typingNames: getActiveTypingNames(),
      })
    );

    // Notify everyone about updated presence list
    broadcastAll({
      type: 'presence:update',
      onlineUsers: getUniqueOnlineUsers(),
    });

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', (raw) => {
      let data: {
        type?: string;
        content?: string;
        subjectTag?: string;
        replyToId?: string | null;
        clientTempId?: string;
        messageId?: string;
      };
      try {
        data = JSON.parse(raw.toString()) as typeof data;
      } catch {
        return;
      }

      // Refresh user snapshot from DB in case profile was updated recently
      const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user.userId) as
        | UserRow
        | undefined;
      if (!freshUser) {
        ws.close(4001, 'Conta não encontrada.');
        return;
      }
      session.user = {
        userId: freshUser.id,
        fullName: freshUser.full_name,
        username: freshUser.username,
        gradeLevel: freshUser.grade_level,
        avatarUrl: freshUser.avatar_url || '',
      };

      if (data.type === 'message:send') {
        const now = Date.now();
        if (now - session.lastSentAt < 400) {
          ws.send(
            JSON.stringify({
              type: 'error',
              error: 'Aguarda um instante antes de enviar outro comentário.',
            })
          );
          return;
        }
        session.lastSentAt = now;

        const res = createAndBroadcastMessage(
          freshUser,
          data.content || '',
          data.subjectTag,
          data.replyToId,
          data.clientTempId
        );
        if (res.error) {
          ws.send(JSON.stringify({ type: 'error', error: res.error }));
        }
      } else if (data.type === 'message:delete' && typeof data.messageId === 'string') {
        const res = deleteAndBroadcastMessage(freshUser.id, data.messageId);
        if (res.error) {
          ws.send(JSON.stringify({ type: 'error', error: res.error }));
        }
      } else if (data.type === 'typing:start') {
        typingUsers.set(freshUser.id, {
          username: freshUser.username,
          fullName: freshUser.full_name,
          expiresAt: Date.now() + 4500,
        });
        broadcastAll({
          type: 'typing:update',
          typingNames: getActiveTypingNames(),
        });
      } else if (data.type === 'typing:stop') {
        typingUsers.delete(freshUser.id);
        broadcastAll({
          type: 'typing:update',
          typingNames: getActiveTypingNames(),
        });
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      typingUsers.delete(session.user.userId);
      broadcastAll({
        type: 'presence:update',
        onlineUsers: getUniqueOnlineUsers(),
      });
      broadcastAll({
        type: 'typing:update',
        typingNames: getActiveTypingNames(),
      });
    });
  });

  // Heartbeat to keep connections alive & prune dead clients
  const interval = setInterval(() => {
    for (const [ws, session] of clients.entries()) {
      if (!session.isAlive) {
        clients.delete(ws);
        ws.terminate();
        continue;
      }
      session.isAlive = false;
      ws.ping();
    }
  }, 25_000);

  wss.on('close', () => {
    clearInterval(interval);
  });

  return wss;
}
