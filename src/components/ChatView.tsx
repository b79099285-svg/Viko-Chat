import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Edit3,
  Image as ImageIcon,
  MoreVertical,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, formatLastSeen, formatTime } from '../lib/api';
import { COSMIC_STICKERS, NEBULA_BG_URL } from '../types';
import type { ChatMessage, ChatSummary, ChatWallpaper, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface ChatViewProps {
  token: string;
  currentUser: UserProfile;
  chat: ChatSummary;
  messages: ChatMessage[];
  loadingMessages: boolean;
  peerIsTyping: boolean;
  onSendTyping: (chatId: string, isTyping: boolean) => void;
  onBackMobile: () => void;
  onMessagesChanged: () => void;
  onChatSettingsChanged: () => void;
  onOpenPremium: () => void;
}

const REACTION_CHOICES = ['✨', '🚀', '💜', '🪐', '🔥'];

export const ChatView: React.FC<ChatViewProps> = ({
  token,
  currentUser,
  chat,
  messages,
  loadingMessages,
  peerIsTyping,
  onSendTyping,
  onBackMobile,
  onMessagesChanged,
  onChatSettingsChanged,
  onOpenPremium,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showStickers, setShowStickers] = useState(false);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMenuMsgId, setActiveMenuMsgId] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const maxChars = currentUser.isPremium ? 4000 : 1000;

  useEffect(() => {
    setReplyTo(null);
    setEditingMsg(null);
    setError(null);
    setConfirmClear(false);
    setShowSearch(false);
    setSearchTerm('');
    setActiveMenuMsgId(null);
  }, [chat.id]);

  useEffect(() => {
    if (!searchTerm) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, chat.id, searchTerm]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.deletedAt),
    [messages]
  );

  const visibleMessages = useMemo(() => {
    if (!searchTerm.trim()) return messages;
    const q = searchTerm.trim().toLowerCase();
    return messages.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, searchTerm]);

  const effectiveWallpaper: ChatWallpaper =
    chat.wallpaper === 'inherit'
      ? currentUser.wallpaperEnabled
        ? 'stars'
        : 'void'
      : chat.wallpaper;

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!editingMsg && chat.type === 'direct') {
      onSendTyping(chat.id, val.trim().length > 0);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        onSendTyping(chat.id, false);
      }, 2200);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    onSendTyping(chat.id, false);

    try {
      if (editingMsg) {
        await apiFetch(`/api/chats/${chat.id}/messages/${editingMsg.id}`, {
          method: 'PATCH',
          token,
          body: { text: trimmed },
        });
        setEditingMsg(null);
      } else {
        await apiFetch(`/api/chats/${chat.id}/messages`, {
          method: 'POST',
          token,
          body: {
            text: trimmed,
            replyToId: replyTo?.id || null,
          },
        });
        setReplyTo(null);
      }
      setDraft('');
      onMessagesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
    }
  };

  const handleSendSticker = async (symbol: string, label: string) => {
    setShowStickers(false);
    setError(null);
    try {
      await apiFetch(`/api/chats/${chat.id}/messages`, {
        method: 'POST',
        token,
        body: {
          text: label,
          attachmentType: 'sticker',
          attachmentUrl: symbol,
          replyToId: replyTo?.id || null,
        },
      });
      setReplyTo(null);
      onMessagesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить стикер');
    }
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxSide = 960;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/webp', 0.8);
        try {
          await apiFetch(`/api/chats/${chat.id}/messages`, {
            method: 'POST',
            token,
            body: {
              text: draft.trim(),
              attachmentType: 'image',
              attachmentUrl: dataUrl,
              replyToId: replyTo?.id || null,
            },
          });
          setDraft('');
          setReplyTo(null);
          onMessagesChanged();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Не удалось отправить изображение');
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    setActiveMenuMsgId(null);
    try {
      await apiFetch(`/api/chats/${chat.id}/messages/${messageId}`, {
        method: 'PATCH',
        token,
        body: { reaction: emoji },
      });
      onMessagesChanged();
    } catch {
      // ignore
    }
  };

  const handleTogglePinMessage = async (msg: ChatMessage) => {
    setActiveMenuMsgId(null);
    try {
      await apiFetch(`/api/chats/${chat.id}/messages/${msg.id}`, {
        method: 'PATCH',
        token,
        body: { isPinned: !msg.isPinned },
      });
      onMessagesChanged();
    } catch {
      // ignore
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setActiveMenuMsgId(null);
    try {
      await apiFetch(`/api/chats/${chat.id}/messages/${messageId}`, {
        method: 'DELETE',
        token,
      });
      onMessagesChanged();
    } catch {
      // ignore
    }
  };

  const handleUpdateChatSetting = async (patch: {
    isPinned?: boolean;
    isMuted?: boolean;
    isBlocked?: boolean;
    wallpaper?: ChatWallpaper;
  }) => {
    setError(null);
    try {
      await apiFetch(`/api/chats/${chat.id}/settings`, {
        method: 'PATCH',
        token,
        body: patch,
      });
      onChatSettingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления настроек чата');
    }
  };

  const handleClearChat = async () => {
    try {
      await apiFetch(`/api/chats/${chat.id}/clear`, {
        method: 'POST',
        token,
      });
      setConfirmClear(false);
      setShowChatDrawer(false);
      onMessagesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось очистить историю');
    }
  };

  const subtitle =
    chat.type === 'saved'
      ? 'Личное облако заметок'
      : peerIsTyping
      ? 'Печатает...'
      : chat.peer
      ? `${formatLastSeen(chat.peer.lastSeen, chat.peer.isOnline)} · @${chat.peer.username}`
      : 'Прямой чат';

  return (
    <div className="relative flex-1 flex h-full min-w-0 overflow-hidden bg-[var(--viko-bg)]">
      {/* Main Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        {/* Chat Wallpaper Layer */}
        {effectiveWallpaper === 'nebula' && (
          <div className="absolute inset-0 pointer-events-none">
            <img
              src={NEBULA_BG_URL}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-30"
            />
            <div className="absolute inset-0 bg-[var(--viko-bg)]/65" />
          </div>
        )}
        {effectiveWallpaper === 'stars' && (
          <div className="absolute inset-0 pointer-events-none viko-starfield" />
        )}

        {/* Chat Header */}
        <header className="relative z-10 h-16 px-3 sm:px-5 border-b border-[var(--viko-border)] bg-[var(--viko-surface)]/90 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              className="lg:hidden w-11 h-11 -ml-1 rounded-xl flex items-center justify-center hover:bg-[var(--viko-surface-hover)] cursor-pointer shrink-0"
              aria-label="Назад к чатам"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <Avatar
              src={chat.peer?.avatarUrl}
              name={chat.title}
              size="sm"
              frame={chat.peer?.avatarFrame || 'none'}
              isSaved={chat.type === 'saved'}
              showOnline={chat.type === 'direct'}
              isOnline={Boolean(chat.peer?.isOnline)}
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="font-display font-semibold text-sm sm:text-base truncate">
                  {chat.title}
                </h2>
                {chat.peer?.isPremium && (
                  <span title="Вико Премиум" className="inline-flex shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                  </span>
                )}
                {chat.isMuted && (
                  <BellOff className="w-3.5 h-3.5 text-[var(--viko-text-muted)] shrink-0" />
                )}
              </div>
              <p
                className={`text-xs truncate ${
                  peerIsTyping
                    ? 'text-[var(--viko-accent-text)] font-medium'
                    : 'text-[var(--viko-text-muted)]'
                }`}
              >
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowSearch((s) => !s)}
              className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--viko-text-muted)] hover:text-[var(--viko-text)] hover:bg-[var(--viko-surface-hover)] cursor-pointer"
              title="Поиск по сообщениям"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowChatDrawer((s) => !s)}
              className={`w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[var(--viko-surface-hover)] cursor-pointer ${
                showChatDrawer
                  ? 'bg-[var(--viko-accent-soft)] text-[var(--viko-accent-text)]'
                  : 'text-[var(--viko-text-muted)] hover:text-[var(--viko-text)]'
              }`}
              title="Настройки чата"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Search Bar */}
        {showSearch && (
          <div className="relative z-10 px-4 py-2.5 border-b border-[var(--viko-border)] bg-[var(--viko-surface)] flex items-center gap-2">
            <Search className="w-4 h-4 text-[var(--viko-text-muted)] shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Найти сообщение в этом чате..."
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="text-xs text-[var(--viko-text-muted)] hover:text-[var(--viko-text)] cursor-pointer"
              >
                Сбросить
              </button>
            )}
          </div>
        )}

        {/* Pinned Message Banner */}
        {pinnedMessages.length > 0 && (
          <div className="relative z-10 px-4 py-2 border-b border-[var(--viko-border)] bg-[var(--viko-surface)]/95 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 text-xs">
              <Pin className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-[var(--viko-accent-text)] mr-1.5">
                  Закреплено:
                </span>
                <span className="text-[var(--viko-text-muted)] truncate">
                  {pinnedMessages[pinnedMessages.length - 1].text || 'Вложение'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleTogglePinMessage(pinnedMessages[pinnedMessages.length - 1])}
              className="text-xs text-[var(--viko-text-muted)] hover:text-[var(--viko-text)] shrink-0 cursor-pointer"
            >
              Открепить
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div
          className={`relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-5 ${
            currentUser.bubbleStyle === 'compact' ? 'space-y-1.5' : 'space-y-3.5'
          }`}
        >
          {loadingMessages && messages.length === 0 ? (
            <div className="space-y-3 max-w-2xl mx-auto pt-4">
              <div className="h-14 w-64 rounded-2xl bg-[var(--viko-surface-elevated)] animate-pulse" />
              <div className="h-14 w-72 ml-auto rounded-2xl bg-[var(--viko-surface-elevated)] animate-pulse" />
              <div className="h-12 w-56 rounded-2xl bg-[var(--viko-surface-elevated)] animate-pulse" />
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-14 h-14 rounded-2xl bg-[var(--viko-accent-soft)] border border-[var(--viko-border-strong)] flex items-center justify-center text-[var(--viko-accent-text)] mb-3">
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="font-display font-semibold text-base">
                {searchTerm ? 'Совпадений не найдено' : 'Космический канал открыт'}
              </p>
              <p className="mt-1 text-sm text-[var(--viko-text-muted)] max-w-xs">
                {searchTerm
                  ? 'Попробуйте другое слово для поиска по переписке.'
                  : 'Отправьте первое сообщение или космический стикер.'}
              </p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const isOwn = msg.senderId === currentUser.id;
              const isDeleted = Boolean(msg.deletedAt);
              const reactionEntries = Object.entries(msg.reactions || {});

              return (
                <div
                  key={msg.id}
                  className={`group flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}
                >
                  {!isOwn && chat.type !== 'saved' && (
                    <Avatar
                      src={msg.senderAvatarUrl}
                      name={msg.senderDisplayName}
                      size="xs"
                    />
                  )}

                  <div className={`relative max-w-[82%] sm:max-w-[68%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                    <div
                      onClick={() =>
                        !isDeleted &&
                        setActiveMenuMsgId((prev) => (prev === msg.id ? null : msg.id))
                      }
                      className={`rounded-2xl border transition-colors cursor-pointer ${
                        currentUser.bubbleStyle === 'compact' ? 'px-3 py-2' : 'px-4 py-2.5'
                      } ${
                        isDeleted
                          ? 'bg-[var(--viko-surface)] border-[var(--viko-border)] text-[var(--viko-text-muted)] italic'
                          : msg.attachmentType === 'sticker'
                          ? 'bg-transparent border-transparent px-1 py-0'
                          : isOwn
                          ? 'bg-[var(--viko-bubble-own)] border-transparent text-[var(--viko-bubble-own-text)]'
                          : 'bg-[var(--viko-bubble-peer)] border-[var(--viko-border)] text-[var(--viko-bubble-peer-text)]'
                      }`}
                    >
                      {msg.replyPreview && !isDeleted && (
                        <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-black/20 text-xs border border-white/10">
                          <div className="font-semibold opacity-90">
                            {msg.replyPreview.senderDisplayName}
                          </div>
                          <div className="opacity-75 truncate">{msg.replyPreview.text}</div>
                        </div>
                      )}

                      {msg.attachmentType === 'sticker' && msg.attachmentUrl && !isDeleted && (
                        <div className="text-5xl leading-none py-1 select-none">
                          {msg.attachmentUrl}
                        </div>
                      )}

                      {msg.attachmentType === 'image' && msg.attachmentUrl && !isDeleted && (
                        <img
                          src={msg.attachmentUrl}
                          alt="Вложение"
                          referrerPolicy="no-referrer"
                          className="rounded-xl max-h-72 w-auto object-cover mb-1.5 border border-white/10"
                        />
                      )}

                      {(msg.attachmentType !== 'sticker' || isDeleted) && msg.text && (
                        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                          {msg.text}
                        </p>
                      )}

                      <div
                        className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] font-mono-nums ${
                          msg.attachmentType === 'sticker'
                            ? 'text-[var(--viko-text-muted)]'
                            : isOwn
                            ? 'text-white/75'
                            : 'text-[var(--viko-text-muted)]'
                        }`}
                      >
                        {msg.isPinned && <Pin className="w-3 h-3" />}
                        {Boolean(msg.editedAt) && !isDeleted && <span>изм.</span>}
                        <span>{formatTime(msg.createdAt)}</span>
                        {isOwn && !isDeleted && (
                          chat.peer && chat.lastReadAt >= msg.createdAt ? (
                            <CheckCheck className="w-3.5 h-3.5 text-violet-200" />
                          ) : (
                            <Check className="w-3.5 h-3.5 opacity-80" />
                          )
                        )}
                      </div>
                    </div>

                    {/* Reactions Row */}
                    {reactionEntries.length > 0 && !isDeleted && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {reactionEntries.map(([emoji, userIds]) => {
                          const reacted = userIds.includes(currentUser.id);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleToggleReaction(msg.id, emoji)}
                              className={`px-2 py-0.5 rounded-lg text-xs font-mono-nums border cursor-pointer transition-colors ${
                                reacted
                                  ? 'bg-[var(--viko-accent-soft)] border-[var(--viko-border-strong)] text-[var(--viko-accent-text)]'
                                  : 'bg-[var(--viko-surface)] border-[var(--viko-border)] text-[var(--viko-text-muted)]'
                              }`}
                            >
                              {emoji} {userIds.length}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Message Action Popover */}
                    {activeMenuMsgId === msg.id && !isDeleted && (
                      <div
                        className={`mt-1.5 z-20 rounded-2xl border border-[var(--viko-border-strong)] bg-[var(--viko-surface-elevated)] p-2 shadow-xl flex flex-wrap items-center gap-1 ${
                          isOwn ? 'self-end' : 'self-start'
                        }`}
                      >
                        {REACTION_CHOICES.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className="w-8 h-8 rounded-lg hover:bg-[var(--viko-surface-hover)] flex items-center justify-center text-base cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                        <div className="w-px h-5 bg-[var(--viko-border)] mx-0.5" />
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(msg);
                            setEditingMsg(null);
                            setActiveMenuMsgId(null);
                          }}
                          className="px-2.5 h-8 rounded-lg hover:bg-[var(--viko-surface-hover)] text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                          <span>Ответить</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePinMessage(msg)}
                          className="px-2.5 h-8 rounded-lg hover:bg-[var(--viko-surface-hover)] text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          {msg.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          <span>{msg.isPinned ? 'Открепить' : 'Закрепить'}</span>
                        </button>
                        {isOwn && msg.attachmentType !== 'sticker' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsg(msg);
                              setDraft(msg.text);
                              setReplyTo(null);
                              setActiveMenuMsgId(null);
                            }}
                            className="px-2.5 h-8 rounded-lg hover:bg-[var(--viko-surface-hover)] text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Изменить</span>
                          </button>
                        )}
                        {isOwn && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg.id)}
                            className="px-2.5 h-8 rounded-lg hover:bg-rose-500/15 text-rose-400 text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Удалить</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Error Toast */}
        {error && (
          <div className="relative z-10 mx-4 mb-2 px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Composer */}
        <footer className="relative z-10 border-t border-[var(--viko-border)] bg-[var(--viko-surface)]/95 backdrop-blur-md px-3 sm:px-5 py-3 shrink-0">
          {chat.isBlocked ? (
            <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
              <span className="text-[var(--viko-text-muted)]">
                Вы заблокировали сообщения в этом чате
              </span>
              <button
                type="button"
                onClick={() => handleUpdateChatSetting({ isBlocked: false })}
                className="px-3.5 py-2 rounded-xl bg-[var(--viko-accent-soft)] text-[var(--viko-accent-text)] text-xs font-medium hover:bg-[var(--viko-accent)] hover:text-white transition-colors cursor-pointer"
              >
                Разблокировать
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {(replyTo || editingMsg) && (
                <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--viko-accent-text)]">
                      {editingMsg
                        ? 'Редактирование сообщения'
                        : `Ответ для ${replyTo?.senderDisplayName}`}
                    </div>
                    <div className="text-[var(--viko-text-muted)] truncate">
                      {editingMsg ? editingMsg.text : replyTo?.text || 'Вложение'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      if (editingMsg) setDraft('');
                    }}
                    className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--viko-surface-hover)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {showStickers && (
                <div className="p-3 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {COSMIC_STICKERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSendSticker(st.symbol, st.label)}
                      className="flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-[var(--viko-surface-hover)] cursor-pointer"
                    >
                      <span className="text-2xl">{st.symbol}</span>
                      <span className="text-[11px] text-[var(--viko-text-muted)] truncate w-full text-center">
                        {st.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowStickers((s) => !s)}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    showStickers
                      ? 'bg-[var(--viko-accent-soft)] text-[var(--viko-accent-text)]'
                      : 'text-[var(--viko-text-muted)] hover:text-[var(--viko-text)] hover:bg-[var(--viko-surface-hover)]'
                  }`}
                  title="Космические стикеры"
                >
                  <Smile className="w-5 h-5" />
                </button>

                <label
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-[var(--viko-text-muted)] hover:text-[var(--viko-text)] hover:bg-[var(--viko-surface-hover)] cursor-pointer"
                  title="Прикрепить изображение"
                >
                  <ImageIcon className="w-5 h-5" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleUploadImage}
                    className="hidden"
                  />
                </label>

                <div className="flex-1 relative">
                  <textarea
                    rows={1}
                    value={draft}
                    maxLength={maxChars}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    placeholder="Напишите сообщение..."
                    className="w-full min-h-[44px] max-h-32 py-2.5 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-sm resize-none"
                  />
                  {draft.length > maxChars * 0.75 && (
                    <span className="absolute right-3 bottom-1.5 text-[10px] font-mono-nums text-[var(--viko-text-muted)]">
                      {draft.length}/{maxChars}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="w-11 h-11 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  aria-label="Отправить"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </footer>
      </div>

      {/* Chat Settings Slide-Over Drawer */}
      {showChatDrawer && (
        <aside className="absolute inset-y-0 right-0 z-30 w-full sm:w-80 border-l border-[var(--viko-border)] bg-[var(--viko-surface)] flex flex-col shadow-2xl">
          <div className="h-16 px-5 border-b border-[var(--viko-border)] flex items-center justify-between">
            <h3 className="font-display font-semibold text-base">Настройки чата</h3>
            <button
              type="button"
              onClick={() => setShowChatDrawer(false)}
              className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--viko-surface-hover)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Profile Info */}
            <div className="flex flex-col items-center text-center pb-5 border-b border-[var(--viko-border)]">
              <Avatar
                src={chat.peer?.avatarUrl}
                name={chat.title}
                size="xl"
                frame={chat.peer?.avatarFrame || 'none'}
                isSaved={chat.type === 'saved'}
                isPremium={Boolean(chat.peer?.isPremium)}
              />
              <div className="mt-3 font-display font-bold text-lg">{chat.title}</div>
              {chat.peer && (
                <div className="text-xs font-mono-nums text-[var(--viko-accent-text)]">
                  @{chat.peer.username}
                </div>
              )}
              {chat.peer?.bio && (
                <p className="mt-2 text-xs text-[var(--viko-text-muted)] leading-relaxed">
                  {chat.peer.bio}
                </p>
              )}
            </div>

            {/* Chat Toggles */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleUpdateChatSetting({ isPinned: !chat.isPinned })}
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] hover:bg-[var(--viko-surface-hover)] border border-[var(--viko-border)] flex items-center justify-between text-sm cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Pin className="w-4 h-4 text-violet-400" />
                  <span>{chat.isPinned ? 'Открепить чат' : 'Закрепить чат'}</span>
                </span>
                <span className="text-xs text-[var(--viko-text-muted)]">
                  {chat.isPinned ? 'Вкл' : 'Выкл'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateChatSetting({ isMuted: !chat.isMuted })}
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] hover:bg-[var(--viko-surface-hover)] border border-[var(--viko-border)] flex items-center justify-between text-sm cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {chat.isMuted ? (
                    <BellOff className="w-4 h-4 text-violet-400" />
                  ) : (
                    <Bell className="w-4 h-4 text-violet-400" />
                  )}
                  <span>Уведомления</span>
                </span>
                <span className="text-xs text-[var(--viko-text-muted)]">
                  {chat.isMuted ? 'Без звука' : 'Вкл'}
                </span>
              </button>
            </div>

            {/* Per-chat Wallpaper */}
            <div>
              <div className="text-xs font-semibold text-[var(--viko-text-muted)] mb-2.5">
                Фон этого чата
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'inherit', label: 'Как в теме' },
                    { id: 'stars', label: 'Звёздное поле' },
                    { id: 'nebula', label: 'Туманность' },
                    { id: 'void', label: 'Чистый фон' },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleUpdateChatSetting({ wallpaper: w.id })}
                    className={`h-10 px-3 rounded-xl text-xs font-medium border text-left cursor-pointer transition-colors ${
                      chat.wallpaper === w.id
                        ? 'bg-[var(--viko-accent-soft)] border-[var(--viko-border-strong)] text-[var(--viko-accent-text)]'
                        : 'bg-[var(--viko-surface-elevated)] border-[var(--viko-border)] text-[var(--viko-text-muted)] hover:text-[var(--viko-text)]'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {!currentUser.isPremium && (
              <div className="p-3.5 rounded-2xl bg-[var(--viko-accent-soft)] border border-[var(--viko-border-strong)]">
                <div className="text-xs font-semibold text-[var(--viko-accent-text)]">
                  Больше возможностей в Вико Премиум
                </div>
                <p className="mt-1 text-xs text-[var(--viko-text-muted)]">
                  До 10 закреплённых чатов и сообщения до 4 000 символов за 350 ₽/нед.
                </p>
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="mt-2.5 text-xs font-semibold text-[var(--viko-accent-text)] hover:underline cursor-pointer"
                >
                  Открыть Премиум
                </button>
              </div>
            )}

            {/* Danger Actions */}
            <div className="pt-4 border-t border-[var(--viko-border)] space-y-2">
              {chat.type === 'direct' && (
                <button
                  type="button"
                  onClick={() => handleUpdateChatSetting({ isBlocked: !chat.isBlocked })}
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] hover:bg-rose-500/10 border border-[var(--viko-border)] text-rose-400 flex items-center gap-2.5 text-sm cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  <span>{chat.isBlocked ? 'Разблокировать пользователя' : 'Заблокировать чат'}</span>
                </button>
              )}

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] hover:bg-rose-500/10 border border-[var(--viko-border)] text-rose-400 flex items-center gap-2.5 text-sm cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Очистить историю</span>
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <div className="text-xs text-rose-200">Удалить все сообщения в чате?</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleClearChat}
                      className="flex-1 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
                    >
                      Удалить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="flex-1 h-9 rounded-lg bg-[var(--viko-surface)] text-xs cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
