export type ThemeId = 'obsidian' | 'nebula' | 'lunar' | 'eclipse';
export type BubbleStyle = 'airy' | 'compact';
export type PrivacyOnline = 'everyone' | 'contacts' | 'nobody';
export type PrivacyMessages = 'everyone' | 'contacts';
export type AvatarFrame = 'none' | 'nebula' | 'stardust' | 'eclipse';
export type ChatWallpaper = 'inherit' | 'nebula' | 'void' | 'stars';

export interface UserProfile {
  id: string;
  email?: string;
  username: string | null;
  displayName: string;
  bio: string;
  avatarUrl: string;
  avatarFrame: AvatarFrame;
  theme: ThemeId;
  bubbleStyle: BubbleStyle;
  wallpaperEnabled: boolean;
  privacyOnline: PrivacyOnline;
  privacySearchable: boolean;
  privacyMessages: PrivacyMessages;
  privacyReadReceipts: boolean;
  isPremium: boolean;
  premiumUntil: number;
  lastSeen: number;
  isOnline?: boolean;
  createdAt: number;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  avatarFrame: AvatarFrame;
  isPremium: boolean;
  lastSeen: number;
  isOnline: boolean;
  privacyOnline: PrivacyOnline;
  privacyMessages: PrivacyMessages;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarUrl: string;
  senderIsPremium: boolean;
  text: string;
  replyToId: string | null;
  replyPreview?: {
    id: string;
    senderDisplayName: string;
    text: string;
  } | null;
  attachmentUrl: string;
  attachmentType: '' | 'image' | 'sticker';
  reactions: Record<string, string[]>;
  isPinned: boolean;
  editedAt: number;
  deletedAt: number;
  createdAt: number;
}

export interface ChatSummary {
  id: string;
  type: 'saved' | 'direct';
  title: string;
  peer: PublicUser | null;
  isPinned: boolean;
  isMuted: boolean;
  isBlocked: boolean;
  wallpaper: ChatWallpaper;
  lastReadAt: number;
  unreadCount: number;
  lastMessage: ChatMessage | null;
  updatedAt: number;
}

export interface SessionInfo {
  id: string;
  deviceLabel: string;
  createdAt: number;
  lastActiveAt: number;
  isCurrent: boolean;
}

export interface PaymentRecord {
  id: string;
  planName: string;
  amountRub: number;
  periodDays: number;
  status: string;
  createdAt: number;
}

export type WsIncomingEvent =
  | { type: 'auth:ok'; userId: string }
  | { type: 'auth:error'; error: string }
  | { type: 'message:new'; message: ChatMessage }
  | { type: 'message:updated'; message: ChatMessage }
  | { type: 'message:deleted'; chatId: string; messageId: string }
  | { type: 'chat:typing'; chatId: string; userId: string; isTyping: boolean }
  | { type: 'chat:read'; chatId: string; userId: string; readAt: number }
  | { type: 'presence:update'; userId: string; isOnline: boolean; lastSeen: number }
  | { type: 'chat:refresh' };

export const COSMIC_AVATARS = [
  {
    id: 'cosmonaut',
    label: 'Космонавт',
    url: '/src/assets/images/viko_avatar_cosmonaut_1797139415974.jpg',
  },
  {
    id: 'exoplanet',
    label: 'Экзопланета',
    url: '/src/assets/images/viko_avatar_exoplanet_1797139413435.jpg',
  },
  {
    id: 'fox',
    label: 'Звёздный лис',
    url: '/src/assets/images/viko_avatar_starlight_fox_1797139414133.jpg',
  },
  {
    id: 'orb',
    label: 'Аметист',
    url: '/src/assets/images/viko_avatar_amethyst_orb_1797139415455.jpg',
  },
] as const;

export const NEBULA_BG_URL = '/src/assets/images/viko_cosmic_nebula_1797139413294.jpg';

export const COSMIC_STICKERS = [
  { id: 'orbit', label: 'На орбите', symbol: '🪐' },
  { id: 'comet', label: 'Комета', symbol: '☄️' },
  { id: 'galaxy', label: 'Галактика', symbol: '🌌' },
  { id: 'rocket', label: 'Старт', symbol: '🚀' },
  { id: 'crescent', label: 'Полумесяц', symbol: '🌙' },
  { id: 'sparkles', label: 'Сияние', symbol: '✨' },
  { id: 'crystal', label: 'Аметист', symbol: '🔮' },
  { id: 'satellite', label: 'Сигнал', symbol: '🛰️' },
] as const;
