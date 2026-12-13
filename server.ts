import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import nodemailer from 'nodemailer';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DB_PATH = path.resolve(process.env.VIKO_DB_PATH || './data/viko.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    username TEXT UNIQUE,
    display_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    avatar_frame TEXT NOT NULL DEFAULT 'none',
    theme TEXT NOT NULL DEFAULT 'obsidian',
    bubble_style TEXT NOT NULL DEFAULT 'airy',
    wallpaper_enabled INTEGER NOT NULL DEFAULT 1,
    privacy_online TEXT NOT NULL DEFAULT 'everyone',
    privacy_searchable INTEGER NOT NULL DEFAULT 1,
    privacy_messages TEXT NOT NULL DEFAULT 'everyone',
    privacy_read_receipts INTEGER NOT NULL DEFAULT 1,
    premium_until INTEGER NOT NULL DEFAULT 0,
    last_seen INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS email_codes (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    device_label TEXT NOT NULL DEFAULT 'Веб-браузер',
    created_at INTEGER NOT NULL,
    last_active_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_members (
    chat_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    is_muted INTEGER NOT NULL DEFAULT 0,
    is_blocked INTEGER NOT NULL DEFAULT 0,
    wallpaper TEXT NOT NULL DEFAULT 'inherit',
    last_read_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (chat_id, user_id),
    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    text TEXT NOT NULL,
    reply_to_id TEXT,
    attachment_url TEXT NOT NULL DEFAULT '',
    attachment_type TEXT NOT NULL DEFAULT '',
    reactions_json TEXT NOT NULL DEFAULT '{}',
    is_pinned INTEGER NOT NULL DEFAULT 0,
    edited_at INTEGER NOT NULL DEFAULT 0,
    deleted_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    amount_rub INTEGER NOT NULL,
    period_days INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

function seedCommunityDirectory() {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (row && row.cnt > 0) return;

  const now = Date.now();
  const futurePremium = now + 365 * 24 * 60 * 60 * 1000;
  const seedUsers = [
    {
      id: 'user_viko_team',
      email: 'team@viko.space',
      username: 'viko_team',
      display_name: 'Команда Вико',
      bio: 'Официальный канал новостей и обновлений космического мессенджера Вико.',
      avatar_url: '/src/assets/images/viko_avatar_cosmonaut_1797139415974.jpg',
      avatar_frame: 'eclipse',
      premium_until: futurePremium,
    },
    {
      id: 'user_luna_orbit',
      email: 'luna@viko.space',
      username: 'luna_orbit',
      display_name: 'Луна Орбита',
      bio: 'Снимаю далёкие туманности и делюсь кадрами ночного неба.',
      avatar_url: '/src/assets/images/viko_avatar_exoplanet_1797139413435.jpg',
      avatar_frame: 'nebula',
      premium_until: futurePremium,
    },
    {
      id: 'user_star_fox',
      email: 'fox@viko.space',
      username: 'star_fox',
      display_name: 'Лис Туманности',
      bio: 'Эмбиент, космос и ночные переписки без лишнего шума.',
      avatar_url: '/src/assets/images/viko_avatar_starlight_fox_1797139414133.jpg',
      avatar_frame: 'stardust',
      premium_until: 0,
    },
    {
      id: 'user_amethyst_dev',
      email: 'dev@viko.space',
      username: 'amethyst_dev',
      display_name: 'Аметист',
      bio: 'Тестирую быстрые протоколы связи и фиолетовые интерфейсы.',
      avatar_url: '/src/assets/images/viko_avatar_amethyst_orb_1797139415455.jpg',
      avatar_frame: 'none',
      premium_until: 0,
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (
      id, email, username, display_name, bio, avatar_url, avatar_frame,
      theme, bubble_style, wallpaper_enabled, privacy_online, privacy_searchable,
      privacy_messages, privacy_read_receipts, premium_until, last_seen, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'obsidian', 'airy', 1, 'everyone', 1, 'everyone', 1, ?, ?, ?)
  `);

  for (const u of seedUsers) {
    insertUser.run(
      u.id,
      u.email,
      u.username,
      u.display_name,
      u.bio,
      u.avatar_url,
      u.avatar_frame,
      u.premium_until,
      now - 120000,
      now
    );
  }
}

seedCommunityDirectory();

const VALID_PRESET_AVATARS = new Set([
  '/src/assets/images/viko_avatar_cosmonaut_1797139415974.jpg',
  '/src/assets/images/viko_avatar_exoplanet_1797139413435.jpg',
  '/src/assets/images/viko_avatar_starlight_fox_1797139414133.jpg',
  '/src/assets/images/viko_avatar_amethyst_orb_1797139415455.jpg',
]);

const VALID_THEMES = new Set(['obsidian', 'nebula', 'lunar', 'eclipse']);
const VALID_BUBBLES = new Set(['airy', 'compact']);
const VALID_FRAMES = new Set(['none', 'nebula', 'stardust', 'eclipse']);
const VALID_WALLPAPERS = new Set(['inherit', 'nebula', 'void', 'stars']);
const VALID_PRIVACY_ONLINE = new Set(['everyone', 'contacts', 'nobody']);
const VALID_PRIVACY_MESSAGES = new Set(['everyone', 'contacts']);

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashCode(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

function isValidAvatarUrl(url: string): boolean {
  if (!url) return true;
  if (VALID_PRESET_AVATARS.has(url)) return true;
  if (
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url) &&
    url.length <= 240_000
  ) {
    return true;
  }
  return false;
}

function isValidAttachment(url: string, type: string): boolean {
  if (!type && !url) return true;
  if (type === 'sticker' && typeof url === 'string' && url.length <= 16) return true;
  if (
    type === 'image' &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url) &&
    url.length <= 450_000
  ) {
    return true;
  }
  return false;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(username);
}

interface DbUserRow {
  id: string;
  email: string;
  username: string | null;
  display_name: string;
  bio: string;
  avatar_url: string;
  avatar_frame: string;
  theme: string;
  bubble_style: string;
  wallpaper_enabled: number;
  privacy_online: string;
  privacy_searchable: number;
  privacy_messages: string;
  privacy_read_receipts: number;
  premium_until: number;
  last_seen: number;
  created_at: number;
}

interface DbMessageRow {
  id: string;
  chat_id: string;
  sender_id: string;
  text: string;
  reply_to_id: string | null;
  attachment_url: string;
  attachment_type: string;
  reactions_json: string;
  is_pinned: number;
  edited_at: number;
  deleted_at: number;
  created_at: number;
  sender_username: string | null;
  sender_display_name: string;
  sender_avatar_url: string;
  sender_premium_until: number;
}

const onlineSockets = new Map<string, Set<WebSocket>>();

function isUserOnline(userId: string): boolean {
  const set = onlineSockets.get(userId);
  return Boolean(set && set.size > 0);
}

function serializeSelf(row: DbUserRow) {
  const now = Date.now();
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    avatarFrame: row.avatar_frame,
    theme: row.theme,
    bubbleStyle: row.bubble_style,
    wallpaperEnabled: Boolean(row.wallpaper_enabled),
    privacyOnline: row.privacy_online,
    privacySearchable: Boolean(row.privacy_searchable),
    privacyMessages: row.privacy_messages,
    privacyReadReceipts: Boolean(row.privacy_read_receipts),
    isPremium: row.premium_until > now,
    premiumUntil: row.premium_until,
    lastSeen: row.last_seen,
    isOnline: isUserOnline(row.id),
    createdAt: row.created_at,
  };
}

function serializePublicUser(row: DbUserRow, viewerIsContact = false) {
  const now = Date.now();
  const canShowOnline =
    row.privacy_online === 'everyone' ||
    (row.privacy_online === 'contacts' && viewerIsContact);
  return {
    id: row.id,
    username: row.username || 'user',
    displayName: row.display_name || row.username || 'Пользователь',
    bio: row.bio,
    avatarUrl: row.avatar_url,
    avatarFrame: row.avatar_frame,
    isPremium: row.premium_until > now,
    lastSeen: canShowOnline ? row.last_seen : 0,
    isOnline: canShowOnline ? isUserOnline(row.id) : false,
    privacyOnline: row.privacy_online,
    privacyMessages: row.privacy_messages,
  };
}

function serializeMessage(row: DbMessageRow) {
  const now = Date.now();
  let reactions: Record<string, string[]> = {};
  try {
    reactions = JSON.parse(row.reactions_json || '{}') as Record<string, string[]>;
  } catch {
    reactions = {};
  }

  let replyPreview: { id: string; senderDisplayName: string; text: string } | null = null;
  if (row.reply_to_id) {
    const replyRow = db
      .prepare(`
        SELECT m.id, m.text, m.deleted_at, u.display_name
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        WHERE m.id = ? AND m.chat_id = ?
      `)
      .get(row.reply_to_id, row.chat_id) as
      | { id: string; text: string; deleted_at: number; display_name: string }
      | undefined;
    if (replyRow) {
      replyPreview = {
        id: replyRow.id,
        senderDisplayName: replyRow.display_name,
        text: replyRow.deleted_at ? 'Сообщение удалено' : replyRow.text.slice(0, 120),
      };
    }
  }

  return {
    id: row.id,
    chatId: row.chat_id,
    senderId: row.sender_id,
    senderUsername: row.sender_username || 'user',
    senderDisplayName: row.sender_display_name || row.sender_username || 'Пользователь',
    senderAvatarUrl: row.sender_avatar_url,
    senderIsPremium: row.sender_premium_until > now,
    text: row.deleted_at ? 'Сообщение удалено' : row.text,
    replyToId: row.reply_to_id,
    replyPreview,
    attachmentUrl: row.deleted_at ? '' : row.attachment_url,
    attachmentType: row.deleted_at ? '' : row.attachment_type,
    reactions,
    isPinned: Boolean(row.is_pinned),
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
  };
}

function getMessageById(messageId: string) {
  const row = db
    .prepare(`
      SELECT m.*, u.username as sender_username, u.display_name as sender_display_name,
             u.avatar_url as sender_avatar_url, u.premium_until as sender_premium_until
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.id = ?
    `)
    .get(messageId) as DbMessageRow | undefined;
  return row ? serializeMessage(row) : null;
}

function getChatMemberIds(chatId: string): string[] {
  const rows = db
    .prepare('SELECT user_id FROM chat_members WHERE chat_id = ?')
    .all(chatId) as { user_id: string }[];
  return rows.map((r) => r.user_id);
}

function broadcastToUsers(userIds: string[], payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const uid of userIds) {
    const sockets = onlineSockets.get(uid);
    if (!sockets) continue;
    for (const sock of sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
      }
    }
  }
}

function broadcastPresence(userId: string, isOnline: boolean) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as DbUserRow | undefined;
  if (!user || user.privacy_online === 'nobody') return;

  const peerRows = db
    .prepare(`
      SELECT DISTINCT cm2.user_id
      FROM chat_members cm1
      JOIN chat_members cm2 ON cm1.chat_id = cm2.chat_id
      WHERE cm1.user_id = ? AND cm2.user_id != ?
    `)
    .all(userId, userId) as { user_id: string }[];

  const targets = peerRows.map((r) => r.user_id);
  if (targets.length === 0) return;

  broadcastToUsers(targets, {
    type: 'presence:update',
    userId,
    isOnline,
    lastSeen: user.last_seen,
  });
}

function ensureUserStarterChats(userId: string) {
  const existingSaved = db
    .prepare(`
      SELECT c.id FROM chats c
      JOIN chat_members cm ON cm.chat_id = c.id
      WHERE c.type = 'saved' AND cm.user_id = ?
      LIMIT 1
    `)
    .get(userId) as { id: string } | undefined;

  const now = Date.now();
  if (!existingSaved) {
    const savedChatId = `saved_${userId}`;
    db.prepare('INSERT INTO chats (id, type, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
      savedChatId,
      'saved',
      'Избранное',
      now,
      now
    );
    db.prepare(
      'INSERT INTO chat_members (chat_id, user_id, is_pinned, is_muted, is_blocked, wallpaper, last_read_at) VALUES (?, ?, 1, 0, 0, ?, ?)'
    ).run(savedChatId, userId, 'inherit', now);

    db.prepare(`
      INSERT INTO messages (id, chat_id, sender_id, text, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      `msg_${crypto.randomUUID()}`,
      savedChatId,
      userId,
      'Добро пожаловать в личное облако Вико. Здесь можно хранить заметки, ссылки и важные сообщения.',
      now
    );
  }

  const vikoTeam = db.prepare('SELECT id FROM users WHERE id = ?').get('user_viko_team') as
    | { id: string }
    | undefined;
  if (vikoTeam && userId !== 'user_viko_team') {
    const existingDirect = db
      .prepare(`
        SELECT c.id FROM chats c
        JOIN chat_members cm1 ON cm1.chat_id = c.id AND cm1.user_id = ?
        JOIN chat_members cm2 ON cm2.chat_id = c.id AND cm2.user_id = ?
        WHERE c.type = 'direct'
        LIMIT 1
      `)
      .get(userId, vikoTeam.id) as { id: string } | undefined;

    if (!existingDirect) {
      const chatId = `chat_${crypto.randomUUID()}`;
      db.prepare('INSERT INTO chats (id, type, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
        chatId,
        'direct',
        '',
        now,
        now
      );
      db.prepare(
        'INSERT INTO chat_members (chat_id, user_id, is_pinned, is_muted, is_blocked, wallpaper, last_read_at) VALUES (?, ?, 0, 0, 0, ?, 0)'
      ).run(chatId, userId, 'inherit');
      db.prepare(
        'INSERT INTO chat_members (chat_id, user_id, is_pinned, is_muted, is_blocked, wallpaper, last_read_at) VALUES (?, ?, 0, 0, 0, ?, ?)'
      ).run(chatId, vikoTeam.id, 'inherit', now);

      db.prepare(`
        INSERT INTO messages (id, chat_id, sender_id, text, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        `msg_${crypto.randomUUID()}`,
        chatId,
        vikoTeam.id,
        'Привет! Вы на орбите Вико. Находите людей через поиск по @username, настраивайте космические темы и приватность в профиле.',
        now
      );
    }
  }
}

async function sendVerificationEmail(email: string, code: string): Promise<'smtp' | 'preview'> {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;

  if (!host || !user || !pass || !from) {
    return 'preview';
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"Вико Мессенджер" <${from}>`,
    to: email,
    subject: `Код входа в Вико: ${code}`,
    text: `Ваш код подтверждения для входа в мессенджер Вико: ${code}\nКод действует 10 минут.`,
    html: `
      <div style="font-family: sans-serif; background: #090713; color: #f5f3ff; padding: 32px; border-radius: 16px;">
        <h2 style="margin: 0 0 12px; color: #c4b5fd;">Вико — Космический мессенджер</h2>
        <p style="margin: 0 0 20px; color: #cbd5e1;">Введите этот код для подтверждения почты:</p>
        <div style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #ffffff; background: #1e1638; padding: 16px 24px; border-radius: 12px; display: inline-block;">
          ${code}
        </div>
        <p style="margin: 20px 0 0; font-size: 13px; color: #94a3b8;">Код действует 10 минут. Если вы не запрашивали вход, просто проигнорируйте это письмо.</p>
      </div>
    `,
  });

  return 'smtp';
}

interface AuthedRequest extends Request {
  authUser?: DbUserRow;
  authSessionId?: string;
}

function authenticateToken(token: string): { user: DbUserRow; sessionId: string } | null {
  if (!token || token.length < 20) return null;
  const tokenHash = sha256(token);
  const now = Date.now();
  const session = db
    .prepare('SELECT id, user_id, expires_at FROM sessions WHERE token_hash = ? LIMIT 1')
    .get(tokenHash) as { id: string; user_id: string; expires_at: number } | undefined;

  if (!session || session.expires_at < now) {
    return null;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(session.user_id) as
    | DbUserRow
    | undefined;
  if (!user) return null;

  db.prepare('UPDATE sessions SET last_active_at = ? WHERE id = ?').run(now, session.id);
  return { user, sessionId: session.id };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const authResult = authenticateToken(token);
  if (!authResult) {
    res.status(401).json({ error: 'Требуется авторизация в Вико' });
    return;
  }
  req.authUser = authResult.user;
  req.authSessionId = authResult.sessionId;
  next();
}

function detectDeviceLabel(userAgent: string | undefined): string {
  const ua = (userAgent || '').toLowerCase();
  if (ua.includes('iphone') || ua.includes('ipad')) return 'iOS · Мобильный веб / Приложение';
  if (ua.includes('android')) return 'Android · Мобильный веб / Приложение';
  if (ua.includes('macintosh') || ua.includes('mac os')) return 'macOS · Десктоп / Браузер';
  if (ua.includes('windows')) return 'Windows · Десктоп / Браузер';
  if (ua.includes('linux')) return 'Linux · Десктоп / Браузер';
  return 'Веб-клиент Вико';
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'viko-messenger' });
});

// 1. Auth: Request 6-digit verification code by email
app.post('/api/auth/request-code', async (req: Request, res: Response) => {
  try {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(emailRaw)) {
      res.status(400).json({ error: 'Введите корректный адрес электронной почты' });
      return;
    }

    const now = Date.now();
    const tenMinAgo = now - 10 * 60 * 1000;
    const recentCount = db
      .prepare('SELECT COUNT(*) as cnt FROM email_codes WHERE email = ? AND created_at > ?')
      .get(emailRaw, tenMinAgo) as { cnt: number };

    if (recentCount.cnt >= 5) {
      res.status(429).json({ error: 'Слишком много запросов. Повторите через несколько минут.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashCode(code, salt);
    const id = `otp_${crypto.randomUUID()}`;

    db.prepare(`
      INSERT INTO email_codes (id, email, code_hash, salt, attempts, expires_at, used, created_at)
      VALUES (?, ?, ?, ?, 0, ?, 0, ?)
    `).run(id, emailRaw, codeHash, salt, now + 10 * 60 * 1000, now);

    const deliveryMode = await sendVerificationEmail(emailRaw, code);
    const existingUser = db.prepare('SELECT username FROM users WHERE email = ?').get(emailRaw) as
      | { username: string | null }
      | undefined;

    res.json({
      ok: true,
      email: emailRaw,
      isNewAccount: !existingUser || !existingUser.username,
      deliveryMode,
      ...(deliveryMode === 'preview' ? { previewCode: code } : {}),
    });
  } catch (err) {
    console.error('request-code error:', err);
    res.status(500).json({ error: 'Не удалось отправить код на почту' });
  }
});

// 2. Auth: Verify 6-digit code & create session
app.post('/api/auth/verify-code', (req: Request, res: Response) => {
  const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const codeRaw = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';

  if (!isValidEmail(emailRaw) || codeRaw.length !== 6) {
    res.status(400).json({ error: 'Укажите почту и 6-значный код из письма' });
    return;
  }

  const now = Date.now();
  const otpRow = db
    .prepare(`
      SELECT * FROM email_codes
      WHERE email = ? AND used = 0 AND expires_at > ?
      ORDER BY created_at DESC
      LIMIT 1
    `)
    .get(emailRaw, now) as
    | {
        id: string;
        code_hash: string;
        salt: string;
        attempts: number;
      }
    | undefined;

  if (!otpRow) {
    res.status(400).json({ error: 'Код устарел или не найден. Запросите новый код.' });
    return;
  }

  if (otpRow.attempts >= 5) {
    res.status(429).json({ error: 'Превышено число попыток. Запросите новый код.' });
    return;
  }

  const expectedBuf = Buffer.from(otpRow.code_hash, 'hex');
  const candidateBuf = Buffer.from(hashCode(codeRaw, otpRow.salt), 'hex');

  if (expectedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(expectedBuf, candidateBuf)) {
    db.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?').run(otpRow.id);
    res.status(400).json({ error: 'Неверный код подтверждения' });
    return;
  }

  db.prepare('UPDATE email_codes SET used = 1 WHERE id = ?').run(otpRow.id);

  let user = db.prepare('SELECT * FROM users WHERE email = ? LIMIT 1').get(emailRaw) as
    | DbUserRow
    | undefined;

  if (!user) {
    const newId = `user_${crypto.randomUUID()}`;
    const defaultAvatar = '/src/assets/images/viko_avatar_cosmonaut_1797139415974.jpg';
    db.prepare(`
      INSERT INTO users (
        id, email, username, display_name, bio, avatar_url, avatar_frame,
        theme, bubble_style, wallpaper_enabled, privacy_online, privacy_searchable,
        privacy_messages, privacy_read_receipts, premium_until, last_seen, created_at
      ) VALUES (?, ?, NULL, '', '', ?, 'none', 'obsidian', 'airy', 1, 'everyone', 1, 'everyone', 1, 0, ?, ?)
    `).run(newId, emailRaw, defaultAvatar, now, now);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(newId) as unknown as DbUserRow;
  } else {
    db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, user.id);
    user.last_seen = now;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const sessionId = `sess_${crypto.randomUUID()}`;
  const expiresAt = now + 30 * 24 * 60 * 60 * 1000;
  const deviceLabel = detectDeviceLabel(req.headers['user-agent']);

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, device_label, created_at, last_active_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(sessionId, user.id, tokenHash, deviceLabel, now, now, expiresAt);

  if (user.username) {
    ensureUserStarterChats(user.id);
  }

  res.json({
    token: rawToken,
    user: serializeSelf(user),
    needsOnboarding: !user.username,
  });
});

// 3. Check username availability
app.get('/api/users/check-username', requireAuth, (req: AuthedRequest, res: Response) => {
  const raw = typeof req.query.username === 'string' ? req.query.username : '';
  const username = normalizeUsername(raw);

  if (!isValidUsername(username)) {
    res.json({
      available: false,
      reason: 'Ник должен содержать 3–24 символа: латиница, цифры или _',
    });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? AND id != ? LIMIT 1')
    .get(username, req.authUser!.id) as { id: string } | undefined;

  res.json({
    available: !existing,
    username,
    reason: existing ? 'Этот @username уже занят другим космонавтом' : null,
  });
});

// 4. Complete onboarding (username, displayName, avatar)
app.post('/api/auth/onboarding', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const username = normalizeUsername(typeof req.body?.username === 'string' ? req.body.username : '');
  const displayName =
    typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 48) : '';
  const avatarUrl =
    typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : user.avatar_url;

  if (!isValidUsername(username)) {
    res.status(400).json({ error: 'Никнейм должен быть от 3 до 24 символов (a-z, 0-9, _)' });
    return;
  }
  if (!displayName || displayName.length < 2) {
    res.status(400).json({ error: 'Укажите отображаемое имя (минимум 2 символа)' });
    return;
  }
  if (!isValidAvatarUrl(avatarUrl)) {
    res.status(400).json({ error: 'Недопустимый формат аватарки' });
    return;
  }

  const taken = db
    .prepare('SELECT id FROM users WHERE username = ? AND id != ? LIMIT 1')
    .get(username, user.id) as { id: string } | undefined;

  if (taken) {
    res.status(409).json({ error: 'Этот @username уже занят' });
    return;
  }

  db.prepare(`
    UPDATE users
    SET username = ?, display_name = ?, avatar_url = ?, last_seen = ?
    WHERE id = ?
  `).run(username, displayName, avatarUrl, Date.now(), user.id);

  ensureUserStarterChats(user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
  res.json({ user: serializeSelf(updated) });
});

// 5. Current user profile & settings update
app.get('/api/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: serializeSelf(req.authUser!) });
});

app.patch('/api/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const body = req.body || {};

  let nextUsername = user.username;
  if (typeof body.username === 'string') {
    const normalized = normalizeUsername(body.username);
    if (!isValidUsername(normalized)) {
      res.status(400).json({ error: 'Никнейм должен быть от 3 до 24 символов (a-z, 0-9, _)' });
      return;
    }
    const taken = db
      .prepare('SELECT id FROM users WHERE username = ? AND id != ? LIMIT 1')
      .get(normalized, user.id) as { id: string } | undefined;
    if (taken) {
      res.status(409).json({ error: 'Этот @username уже занят' });
      return;
    }
    nextUsername = normalized;
  }

  const nextDisplayName =
    typeof body.displayName === 'string'
      ? body.displayName.trim().slice(0, 48) || user.display_name
      : user.display_name;

  const nextBio =
    typeof body.bio === 'string' ? body.bio.trim().slice(0, 160) : user.bio;

  const nextAvatarUrl =
    typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : user.avatar_url;
  if (!isValidAvatarUrl(nextAvatarUrl)) {
    res.status(400).json({ error: 'Аватарка должна быть PNG, JPEG или WebP до 180 КБ' });
    return;
  }

  const isPremium = user.premium_until > Date.now();
  const nextAvatarFrame =
    typeof body.avatarFrame === 'string' && VALID_FRAMES.has(body.avatarFrame)
      ? body.avatarFrame === 'none' || isPremium
        ? body.avatarFrame
        : user.avatar_frame
      : user.avatar_frame;

  const nextTheme =
    typeof body.theme === 'string' && VALID_THEMES.has(body.theme)
      ? body.theme === 'eclipse' && !isPremium
        ? user.theme
        : body.theme
      : user.theme;

  const nextBubbleStyle =
    typeof body.bubbleStyle === 'string' && VALID_BUBBLES.has(body.bubbleStyle)
      ? body.bubbleStyle
      : user.bubble_style;

  const nextWallpaperEnabled =
    typeof body.wallpaperEnabled === 'boolean'
      ? body.wallpaperEnabled
        ? 1
        : 0
      : user.wallpaper_enabled;

  const nextPrivacyOnline =
    typeof body.privacyOnline === 'string' && VALID_PRIVACY_ONLINE.has(body.privacyOnline)
      ? body.privacyOnline
      : user.privacy_online;

  const nextPrivacySearchable =
    typeof body.privacySearchable === 'boolean'
      ? body.privacySearchable
        ? 1
        : 0
      : user.privacy_searchable;

  const nextPrivacyMessages =
    typeof body.privacyMessages === 'string' && VALID_PRIVACY_MESSAGES.has(body.privacyMessages)
      ? body.privacyMessages
      : user.privacy_messages;

  const nextPrivacyReadReceipts =
    typeof body.privacyReadReceipts === 'boolean'
      ? body.privacyReadReceipts
        ? 1
        : 0
      : user.privacy_read_receipts;

  db.prepare(`
    UPDATE users SET
      username = ?,
      display_name = ?,
      bio = ?,
      avatar_url = ?,
      avatar_frame = ?,
      theme = ?,
      bubble_style = ?,
      wallpaper_enabled = ?,
      privacy_online = ?,
      privacy_searchable = ?,
      privacy_messages = ?,
      privacy_read_receipts = ?
    WHERE id = ?
  `).run(
    nextUsername,
    nextDisplayName,
    nextBio,
    nextAvatarUrl,
    nextAvatarFrame,
    nextTheme,
    nextBubbleStyle,
    nextWallpaperEnabled,
    nextPrivacyOnline,
    nextPrivacySearchable,
    nextPrivacyMessages,
    nextPrivacyReadReceipts,
    user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as DbUserRow;
  res.json({ user: serializeSelf(updated) });
});

// 6. Active sessions & logout
app.get('/api/sessions', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(`
      SELECT id, device_label, created_at, last_active_at
      FROM sessions
      WHERE user_id = ? AND expires_at > ?
      ORDER BY last_active_at DESC
    `)
    .all(req.authUser!.id, Date.now()) as {
    id: string;
    device_label: string;
    created_at: number;
    last_active_at: number;
  }[];

  res.json({
    sessions: rows.map((r) => ({
      id: r.id,
      deviceLabel: r.device_label,
      createdAt: r.created_at,
      lastActiveAt: r.last_active_at,
      isCurrent: r.id === req.authSessionId,
    })),
  });
});

app.delete('/api/sessions/:sessionId', requireAuth, (req: AuthedRequest, res: Response) => {
  const targetId = String(req.params.sessionId || '');
  db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(targetId, req.authUser!.id);
  res.json({ ok: true });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(req.authSessionId!);
  res.json({ ok: true });
});

// 7. Search users by @username or display name
app.get('/api/users/search', requireAuth, (req: AuthedRequest, res: Response) => {
  const qRaw = typeof req.query.q === 'string' ? req.query.q.trim().replace(/^@+/, '').toLowerCase() : '';
  const me = req.authUser!;

  let rows: DbUserRow[];
  if (!qRaw) {
    rows = db
      .prepare(`
        SELECT * FROM users
        WHERE id != ? AND username IS NOT NULL AND privacy_searchable = 1
        ORDER BY premium_until DESC, last_seen DESC
        LIMIT 20
      `)
      .all(me.id) as unknown as DbUserRow[];
  } else {
    const pattern = `%${qRaw}%`;
    rows = db
      .prepare(`
        SELECT * FROM users
        WHERE id != ? AND username IS NOT NULL AND privacy_searchable = 1
          AND (LOWER(username) LIKE ? OR LOWER(display_name) LIKE ?)
        ORDER BY
          CASE WHEN LOWER(username) = ? THEN 0 WHEN LOWER(username) LIKE ? THEN 1 ELSE 2 END,
          premium_until DESC
        LIMIT 25
      `)
      .all(me.id, pattern, pattern, qRaw, `${qRaw}%`) as unknown as DbUserRow[];
  }

  res.json({
    users: rows.map((u) => serializePublicUser(u, false)),
  });
});

// 8. List user's chats
app.get('/api/chats', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const memberships = db
    .prepare(`
      SELECT c.id, c.type, c.title, c.updated_at,
             cm.is_pinned, cm.is_muted, cm.is_blocked, cm.wallpaper, cm.last_read_at
      FROM chats c
      JOIN chat_members cm ON cm.chat_id = c.id
      WHERE cm.user_id = ?
      ORDER BY cm.is_pinned DESC, c.updated_at DESC
    `)
    .all(me.id) as {
    id: string;
    type: 'saved' | 'direct';
    title: string;
    updated_at: number;
    is_pinned: number;
    is_muted: number;
    is_blocked: number;
    wallpaper: string;
    last_read_at: number;
  }[];

  const chats = memberships.map((m) => {
    let peer: ReturnType<typeof serializePublicUser> | null = null;
    let title = m.title || 'Чат';

    if (m.type === 'direct') {
      const peerRow = db
        .prepare(`
          SELECT u.* FROM users u
          JOIN chat_members cm ON cm.user_id = u.id
          WHERE cm.chat_id = ? AND u.id != ?
          LIMIT 1
        `)
        .get(m.id, me.id) as DbUserRow | undefined;
      if (peerRow) {
        peer = serializePublicUser(peerRow, true);
        title = peer.displayName;
      }
    } else {
      title = 'Избранное';
    }

    const lastMsgRow = db
      .prepare(`
        SELECT m.*, u.username as sender_username, u.display_name as sender_display_name,
               u.avatar_url as sender_avatar_url, u.premium_until as sender_premium_until
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        WHERE m.chat_id = ?
        ORDER BY m.created_at DESC
        LIMIT 1
      `)
      .get(m.id) as DbMessageRow | undefined;

    const unreadRow = db
      .prepare(`
        SELECT COUNT(*) as cnt FROM messages
        WHERE chat_id = ? AND sender_id != ? AND created_at > ? AND deleted_at = 0
      `)
      .get(m.id, me.id, m.last_read_at) as { cnt: number };

    return {
      id: m.id,
      type: m.type,
      title,
      peer,
      isPinned: Boolean(m.is_pinned),
      isMuted: Boolean(m.is_muted),
      isBlocked: Boolean(m.is_blocked),
      wallpaper: m.wallpaper,
      lastReadAt: m.last_read_at,
      unreadCount: unreadRow.cnt,
      lastMessage: lastMsgRow ? serializeMessage(lastMsgRow) : null,
      updatedAt: m.updated_at,
    };
  });

  res.json({ chats });
});

// 9. Open or create direct chat by peerId or username
app.post('/api/chats/direct', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  if (!me.username) {
    res.status(400).json({ error: 'Сначала выберите ваш @username' });
    return;
  }

  const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
  const peerUsername =
    typeof req.body?.username === 'string' ? normalizeUsername(req.body.username) : '';

  const peer = peerId
    ? (db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(peerId) as DbUserRow | undefined)
    : (db.prepare('SELECT * FROM users WHERE username = ? LIMIT 1').get(peerUsername) as
        | DbUserRow
        | undefined);

  if (!peer || !peer.username) {
    res.status(404).json({ error: 'Пользователь не найден' });
    return;
  }

  if (peer.id === me.id) {
    const saved = db
      .prepare(`
        SELECT c.id FROM chats c
        JOIN chat_members cm ON cm.chat_id = c.id
        WHERE c.type = 'saved' AND cm.user_id = ?
        LIMIT 1
      `)
      .get(me.id) as { id: string } | undefined;
    res.json({ chatId: saved?.id || '' });
    return;
  }

  const existing = db
    .prepare(`
      SELECT c.id FROM chats c
      JOIN chat_members cm1 ON cm1.chat_id = c.id AND cm1.user_id = ?
      JOIN chat_members cm2 ON cm2.chat_id = c.id AND cm2.user_id = ?
      WHERE c.type = 'direct'
      LIMIT 1
    `)
    .get(me.id, peer.id) as { id: string } | undefined;

  if (existing) {
    res.json({ chatId: existing.id });
    return;
  }

  const now = Date.now();
  const chatId = `chat_${crypto.randomUUID()}`;
  db.prepare('INSERT INTO chats (id, type, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
    chatId,
    'direct',
    '',
    now,
    now
  );
  db.prepare(
    'INSERT INTO chat_members (chat_id, user_id, is_pinned, is_muted, is_blocked, wallpaper, last_read_at) VALUES (?, ?, 0, 0, 0, ?, ?)'
  ).run(chatId, me.id, 'inherit', now);
  db.prepare(
    'INSERT INTO chat_members (chat_id, user_id, is_pinned, is_muted, is_blocked, wallpaper, last_read_at) VALUES (?, ?, 0, 0, 0, ?, 0)'
  ).run(chatId, peer.id, 'inherit');

  broadcastToUsers([me.id, peer.id], { type: 'chat:refresh' });
  res.json({ chatId });
});

// 10. Chat messages
app.get('/api/chats/:chatId/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const chatId = String(req.params.chatId || '');

  const membership = db
    .prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?')
    .get(chatId, me.id);
  if (!membership) {
    res.status(403).json({ error: 'Нет доступа к этому чату' });
    return;
  }

  const rows = db
    .prepare(`
      SELECT m.*, u.username as sender_username, u.display_name as sender_display_name,
             u.avatar_url as sender_avatar_url, u.premium_until as sender_premium_until
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.chat_id = ?
      ORDER BY m.created_at ASC
      LIMIT 200
    `)
    .all(chatId) as unknown as DbMessageRow[];

  const now = Date.now();
  db.prepare('UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?').run(
    now,
    chatId,
    me.id
  );

  const memberIds = getChatMemberIds(chatId).filter((id) => id !== me.id);
  if (me.privacy_read_receipts && memberIds.length > 0) {
    broadcastToUsers(memberIds, {
      type: 'chat:read',
      chatId,
      userId: me.id,
      readAt: now,
    });
  }

  res.json({ messages: rows.map(serializeMessage) });
});

// 11. Send message
app.post('/api/chats/:chatId/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const chatId = String(req.params.chatId || '');

  const myMember = db
    .prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?')
    .get(chatId, me.id) as { is_blocked: number } | undefined;

  if (!myMember) {
    res.status(403).json({ error: 'Нет доступа к этому чату' });
    return;
  }
  if (myMember.is_blocked) {
    res.status(403).json({ error: 'Чат заблокирован. Разблокируйте пользователя в настройках чата.' });
    return;
  }

  const otherBlocked = db
    .prepare('SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id != ? AND is_blocked = 1 LIMIT 1')
    .get(chatId, me.id);
  if (otherBlocked) {
    res.status(403).json({ error: 'Собеседник ограничил получение сообщений' });
    return;
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const attachmentUrl = typeof req.body?.attachmentUrl === 'string' ? req.body.attachmentUrl.trim() : '';
  const attachmentType =
    typeof req.body?.attachmentType === 'string' ? req.body.attachmentType.trim() : '';
  const replyToId = typeof req.body?.replyToId === 'string' ? req.body.replyToId.trim() : null;

  if (!text && !attachmentUrl) {
    res.status(400).json({ error: 'Сообщение не может быть пустым' });
    return;
  }

  const maxChars = me.premium_until > Date.now() ? 4000 : 1000;
  if (text.length > maxChars) {
    res.status(400).json({
      error: `Превышен лимит длины (${maxChars} симв.). В Вико Премиум доступно до 4 000 символов.`,
    });
    return;
  }

  if (!isValidAttachment(attachmentUrl, attachmentType)) {
    res.status(400).json({ error: 'Неподдерживаемое вложение' });
    return;
  }

  if (replyToId) {
    const exists = db
      .prepare('SELECT 1 FROM messages WHERE id = ? AND chat_id = ?')
      .get(replyToId, chatId);
    if (!exists) {
      res.status(400).json({ error: 'Сообщение для ответа не найдено' });
      return;
    }
  }

  const now = Date.now();
  const msgId = `msg_${crypto.randomUUID()}`;
  db.prepare(`
    INSERT INTO messages (id, chat_id, sender_id, text, reply_to_id, attachment_url, attachment_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(msgId, chatId, me.id, text, replyToId, attachmentUrl, attachmentType, now);

  db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now, chatId);
  db.prepare('UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?').run(
    now,
    chatId,
    me.id
  );

  const message = getMessageById(msgId);
  const memberIds = getChatMemberIds(chatId);
  if (message) {
    broadcastToUsers(memberIds, { type: 'message:new', message });
  }
  res.json({ message });
});

// 12. Edit, react, pin, delete message
app.patch('/api/chats/:chatId/messages/:messageId', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const chatId = String(req.params.chatId || '');
  const messageId = String(req.params.messageId || '');

  const membership = db
    .prepare('SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?')
    .get(chatId, me.id);
  if (!membership) {
    res.status(403).json({ error: 'Нет доступа к чату' });
    return;
  }

  const msgRow = db
    .prepare('SELECT * FROM messages WHERE id = ? AND chat_id = ?')
    .get(messageId, chatId) as DbMessageRow | undefined;
  if (!msgRow || msgRow.deleted_at) {
    res.status(404).json({ error: 'Сообщение не найдено' });
    return;
  }

  const body = req.body || {};

  if (typeof body.text === 'string') {
    if (msgRow.sender_id !== me.id) {
      res.status(403).json({ error: 'Можно редактировать только свои сообщения' });
      return;
    }
    const nextText = body.text.trim();
    const maxChars = me.premium_until > Date.now() ? 4000 : 1000;
    if (!nextText || nextText.length > maxChars) {
      res.status(400).json({ error: `Текст должен быть от 1 до ${maxChars} символов` });
      return;
    }
    db.prepare('UPDATE messages SET text = ?, edited_at = ? WHERE id = ?').run(
      nextText,
      Date.now(),
      messageId
    );
  }

  if (typeof body.isPinned === 'boolean') {
    db.prepare('UPDATE messages SET is_pinned = ? WHERE id = ?').run(
      body.isPinned ? 1 : 0,
      messageId
    );
  }

  if (typeof body.reaction === 'string' && body.reaction.trim().length <= 8) {
    const emoji = body.reaction.trim();
    let reactions: Record<string, string[]> = {};
    try {
      reactions = JSON.parse(msgRow.reactions_json || '{}') as Record<string, string[]>;
    } catch {
      reactions = {};
    }
    const current = new Set(reactions[emoji] || []);
    if (current.has(me.id)) {
      current.delete(me.id);
    } else {
      current.add(me.id);
    }
    if (current.size === 0) {
      delete reactions[emoji];
    } else {
      reactions[emoji] = Array.from(current);
    }
    db.prepare('UPDATE messages SET reactions_json = ? WHERE id = ?').run(
      JSON.stringify(reactions),
      messageId
    );
  }

  const updated = getMessageById(messageId);
  if (updated) {
    broadcastToUsers(getChatMemberIds(chatId), { type: 'message:updated', message: updated });
  }
  res.json({ message: updated });
});

app.delete('/api/chats/:chatId/messages/:messageId', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const chatId = String(req.params.chatId || '');
  const messageId = String(req.params.messageId || '');

  const msgRow = db
    .prepare('SELECT sender_id FROM messages WHERE id = ? AND chat_id = ?')
    .get(messageId, chatId) as { sender_id: string } | undefined;

  if (!msgRow) {
    res.status(404).json({ error: 'Сообщение не найдено' });
    return;
  }
  if (msgRow.sender_id !== me.id) {
    res.status(403).json({ error: 'Удалять можно только свои сообщения' });
    return;
  }

  db.prepare('UPDATE messages SET deleted_at = ?, text = ?, attachment_url = ?, is_pinned = 0 WHERE id = ?').run(
    Date.now(),
    '',
    '',
    messageId
  );
  const updated = getMessageById(messageId);
  broadcastToUsers(getChatMemberIds(chatId), {
    type: 'message:updated',
    message: updated,
  });
  res.json({ ok: true });
});

// 13. Chat settings (pin, mute, block, wallpaper, clear history)
app.patch('/api/chats/:chatId/settings', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const chatId = String(req.params.chatId || '');

  const member = db
    .prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?')
    .get(chatId, me.id) as
    | {
        is_pinned: number;
        is_muted: number;
        is_blocked: number;
        wallpaper: string;
      }
    | undefined;

  if (!member) {
    res.status(403).json({ error: 'Нет доступа к чату' });
    return;
  }

  const body = req.body || {};
  let nextPinned = member.is_pinned;
  if (typeof body.isPinned === 'boolean') {
    if (body.isPinned && !member.is_pinned) {
      const pinnedCount = db
        .prepare('SELECT COUNT(*) as cnt FROM chat_members WHERE user_id = ? AND is_pinned = 1')
        .get(me.id) as { cnt: number };
      const limit = me.premium_until > Date.now() ? 10 : 3;
      if (pinnedCount.cnt >= limit) {
        res.status(400).json({
          error: `Максимум закреплённых чатов: ${limit}. В Вико Премиум можно закрепить до 10 чатов.`,
        });
        return;
      }
    }
    nextPinned = body.isPinned ? 1 : 0;
  }

  const nextMuted = typeof body.isMuted === 'boolean' ? (body.isMuted ? 1 : 0) : member.is_muted;
  const nextBlocked =
    typeof body.isBlocked === 'boolean' ? (body.isBlocked ? 1 : 0) : member.is_blocked;
  const nextWallpaper =
    typeof body.wallpaper === 'string' && VALID_WALLPAPERS.has(body.wallpaper)
      ? body.wallpaper
      : member.wallpaper;

  db.prepare(`
    UPDATE chat_members
    SET is_pinned = ?, is_muted = ?, is_blocked = ?, wallpaper = ?
    WHERE chat_id = ? AND user_id = ?
  `).run(nextPinned, nextMuted, nextBlocked, nextWallpaper, chatId, me.id);

  res.json({
    ok: true,
    settings: {
      isPinned: Boolean(nextPinned),
      isMuted: Boolean(nextMuted),
      isBlocked: Boolean(nextBlocked),
      wallpaper: nextWallpaper,
    },
  });
});

app.post('/api/chats/:chatId/clear', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const chatId = String(req.params.chatId || '');
  const member = db
    .prepare('SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?')
    .get(chatId, me.id);
  if (!member) {
    res.status(403).json({ error: 'Нет доступа к чату' });
    return;
  }

  db.prepare('DELETE FROM messages WHERE chat_id = ?').run(chatId);
  broadcastToUsers(getChatMemberIds(chatId), { type: 'chat:refresh' });
  res.json({ ok: true });
});

// 14. Viko Premium (350 RUB / week)
app.get('/api/subscription', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const payments = db
    .prepare(`
      SELECT id, plan_name, amount_rub, period_days, status, created_at
      FROM payments
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 12
    `)
    .all(me.id) as {
    id: string;
    plan_name: string;
    amount_rub: number;
    period_days: number;
    status: string;
    created_at: number;
  }[];

  res.json({
    isPremium: me.premium_until > Date.now(),
    premiumUntil: me.premium_until,
    priceRub: 350,
    periodDays: 7,
    payments: payments.map((p) => ({
      id: p.id,
      planName: p.plan_name,
      amountRub: p.amount_rub,
      periodDays: p.period_days,
      status: p.status,
      createdAt: p.created_at,
    })),
  });
});

app.post('/api/subscription/activate', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  const now = Date.now();
  const base = me.premium_until > now ? me.premium_until : now;
  const nextUntil = base + 7 * 24 * 60 * 60 * 1000;
  const paymentId = `pay_${crypto.randomUUID()}`;

  db.prepare('UPDATE users SET premium_until = ? WHERE id = ?').run(nextUntil, me.id);
  db.prepare(`
    INSERT INTO payments (id, user_id, plan_name, amount_rub, period_days, status, created_at)
    VALUES (?, ?, ?, 350, 7, 'Оплачено', ?)
  `).run(paymentId, me.id, 'Вико Премиум (7 дней)', now);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(me.id) as unknown as DbUserRow;
  res.json({
    user: serializeSelf(updated),
    isPremium: true,
    premiumUntil: nextUntil,
  });
});

app.post('/api/subscription/cancel', requireAuth, (req: AuthedRequest, res: Response) => {
  const me = req.authUser!;
  db.prepare(`UPDATE users SET premium_until = 0, avatar_frame = 'none' WHERE id = ?`).run(me.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(me.id) as unknown as DbUserRow;
  res.json({
    user: serializeSelf(updated),
    isPremium: false,
    premiumUntil: 0,
  });
});

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    let authedUserId: string | null = null;

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(String(raw)) as {
          type?: string;
          token?: string;
          chatId?: string;
          isTyping?: boolean;
        };

        if (data.type === 'auth') {
          const authRes = authenticateToken(data.token || '');
          if (!authRes) {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Unauthorized' }));
            ws.close();
            return;
          }
          authedUserId = authRes.user.id;
          let set = onlineSockets.get(authedUserId);
          if (!set) {
            set = new Set();
            onlineSockets.set(authedUserId, set);
          }
          set.add(ws);
          db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), authedUserId);
          ws.send(JSON.stringify({ type: 'auth:ok', userId: authedUserId }));
          broadcastPresence(authedUserId, true);
          return;
        }

        if (!authedUserId) return;

        if (data.type === 'chat:typing' && typeof data.chatId === 'string') {
          const member = db
            .prepare('SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?')
            .get(data.chatId, authedUserId);
          if (!member) return;
          const peers = getChatMemberIds(data.chatId).filter((id) => id !== authedUserId);
          broadcastToUsers(peers, {
            type: 'chat:typing',
            chatId: data.chatId,
            userId: authedUserId,
            isTyping: Boolean(data.isTyping),
          });
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      if (!authedUserId) return;
      const set = onlineSockets.get(authedUserId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          onlineSockets.delete(authedUserId);
          db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), authedUserId);
          broadcastPresence(authedUserId, false);
        }
      }
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Viko Messenger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Viko server:', err);
  process.exit(1);
});
