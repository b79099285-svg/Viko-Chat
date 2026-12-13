import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  MessageSquare,
  Orbit,
  Pin,
  Search,
  Settings,
  Sparkles,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { ChatView } from './components/ChatView';
import { PremiumModal } from './components/PremiumModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { apiFetch, formatLastSeen, formatTime } from './lib/api';
import type {
  ChatMessage,
  ChatSummary,
  PublicUser,
  UserProfile,
  WsIncomingEvent,
} from './types';

type SidebarMode = 'chats' | 'people';

export default function App() {
  const isOnline = useOnlineStatus();

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [foundUsers, setFoundUsers] = useState<PublicUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const [typingByChat, setTypingByChat] = useState<Record<string, boolean>>({});
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');

  const [settingsTab, setSettingsTab] = useState<'profile' | 'theme' | 'privacy' | 'apps' | null>(
    null
  );
  const [showPremium, setShowPremium] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  activeChatIdRef.current = activeChatId;

  // Sync cosmic theme to <html>
  useEffect(() => {
    const theme = user?.theme || 'obsidian';
    document.documentElement.setAttribute('data-viko-theme', theme);
    if (theme === 'lunar') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }, [user?.theme]);

  const loadChats = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ chats: ChatSummary[] }>('/api/chats', { token });
      setChats(res.chats);
      if (!activeChatIdRef.current && res.chats.length > 0) {
        setActiveChatId(res.chats[0].id);
      }
    } catch {
      // ignore
    }
  }, [token]);

  const loadMessages = useCallback(
    async (chatId: string) => {
      if (!token) return;
      setLoadingMessages(true);
      try {
        const res = await apiFetch<{ messages: ChatMessage[] }>(`/api/chats/${chatId}/messages`, {
          token,
        });
        setMessagesByChat((prev) => ({ ...prev, [chatId]: res.messages }));
        setChats((prev) =>
          prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
        );
      } catch {
        // ignore
      } finally {
        setLoadingMessages(false);
      }
    },
    [token]
  );

  // Initial load after auth
  useEffect(() => {
    if (!token || !user?.username) return;
    loadChats();
  }, [token, user?.username, loadChats]);

  // Load messages when activeChatId changes
  useEffect(() => {
    if (!token || !activeChatId) return;
    loadMessages(activeChatId);
  }, [token, activeChatId, loadMessages]);

  // WebSocket real-time connection
  useEffect(() => {
    if (!token || !user?.username) return;

    let closedByUser = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token }));
      };

      ws.onmessage = (ev) => {
        try {
          const event = JSON.parse(String(ev.data)) as WsIncomingEvent;

          if (event.type === 'message:new') {
            const msg = event.message;
            setMessagesByChat((prev) => {
              const list = prev[msg.chatId] || [];
              if (list.some((m) => m.id === msg.id)) return prev;
              return { ...prev, [msg.chatId]: [...list, msg] };
            });
            loadChats();
          } else if (event.type === 'message:updated') {
            const msg = event.message;
            setMessagesByChat((prev) => {
              const list = prev[msg.chatId] || [];
              return {
                ...prev,
                [msg.chatId]: list.map((m) => (m.id === msg.id ? msg : m)),
              };
            });
            loadChats();
          } else if (event.type === 'chat:typing') {
            setTypingByChat((prev) => ({ ...prev, [event.chatId]: event.isTyping }));
          } else if (event.type === 'chat:read') {
            setChats((prev) =>
              prev.map((c) =>
                c.id === event.chatId
                  ? { ...c, lastReadAt: Math.max(c.lastReadAt, event.readAt) }
                  : c
              )
            );
          } else if (event.type === 'presence:update') {
            setChats((prev) =>
              prev.map((c) =>
                c.peer && c.peer.id === event.userId
                  ? {
                      ...c,
                      peer: {
                        ...c.peer,
                        isOnline: event.isOnline,
                        lastSeen: event.lastSeen,
                      },
                    }
                  : c
              )
            );
            setFoundUsers((prev) =>
              prev.map((u) =>
                u.id === event.userId
                  ? { ...u, isOnline: event.isOnline, lastSeen: event.lastSeen }
                  : u
              )
            );
          } else if (event.type === 'chat:refresh') {
            loadChats();
            if (activeChatIdRef.current) {
              loadMessages(activeChatIdRef.current);
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [token, user?.username, loadChats, loadMessages]);

  // Search users by @username
  useEffect(() => {
    if (!token || !user?.username) return;
    if (sidebarMode !== 'people' && !searchQuery.trim()) {
      setFoundUsers([]);
      return;
    }

    setSearchingUsers(true);
    const id = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ users: PublicUser[] }>(
          `/api/users/search?q=${encodeURIComponent(searchQuery.trim())}`,
          { token }
        );
        setFoundUsers(res.users);
      } catch {
        setFoundUsers([]);
      } finally {
        setSearchingUsers(false);
      }
    }, 220);

    return () => window.clearTimeout(id);
  }, [searchQuery, sidebarMode, token, user?.username]);

  const sendTyping = useCallback((chatId: string, isTyping: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:typing', chatId, isTyping }));
    }
  }, []);

  const handleOpenDirectChat = async (peerId: string) => {
    if (!token) return;
    try {
      const res = await apiFetch<{ chatId: string }>('/api/chats/direct', {
        method: 'POST',
        token,
        body: { peerId },
      });
      await loadChats();
      setActiveChatId(res.chatId);
      setSidebarMode('chats');
      setSearchQuery('');
      setMobileView('chat');
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    if (token) {
      await apiFetch('/api/auth/logout', { method: 'POST', token }).catch(() => {});
    }
    wsRef.current?.close();
    setToken(null);
    setUser(null);
    setChats([]);
    setMessagesByChat({});
    setActiveChatId(null);
    setSettingsTab(null);
    setShowPremium(false);
  };

  const filteredChats = useMemo(() => {
    if (!searchQuery.trim()) return chats;
    const q = searchQuery.trim().replace(/^@+/, '').toLowerCase();
    return chats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.peer?.username && c.peer.username.toLowerCase().includes(q))
    );
  }, [chats, searchQuery]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  if (!token || !user || !user.username) {
    return (
      <AuthScreen
        initialNeedsOnboarding={Boolean(token && user && !user.username)}
        initialToken={token}
        initialUser={user}
        onAuthenticated={(nextToken, nextUser) => {
          setToken(nextToken);
          setUser(nextUser);
        }}
      />
    );
  }

  const totalUnread = chats.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--viko-bg)] text-[var(--viko-text)] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-[72px] shrink-0 flex-col items-center justify-between py-4 border-r border-[var(--viko-border)] bg-[var(--viko-surface)]">
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarMode('chats')}
            className="w-11 h-11 rounded-2xl bg-[var(--viko-accent-soft)] border border-[var(--viko-border-strong)] flex items-center justify-center text-violet-400 cursor-pointer"
            title="Вико Мессенджер"
          >
            <Orbit className="w-6 h-6" />
          </button>

          <div className="w-8 h-px bg-[var(--viko-border)] my-1" />

          <button
            type="button"
            onClick={() => setSidebarMode('chats')}
            className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              sidebarMode === 'chats'
                ? 'bg-[var(--viko-accent)] text-white'
                : 'text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] hover:text-[var(--viko-text)]'
            }`}
            title="Чаты"
          >
            <MessageSquare className="w-5 h-5" />
            {totalUnread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-500 text-white text-[10px] font-mono-nums font-bold flex items-center justify-center">
                {totalUnread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarMode('people')}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              sidebarMode === 'people'
                ? 'bg-[var(--viko-accent)] text-white'
                : 'text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] hover:text-[var(--viko-text)]'
            }`}
            title="Найти людей по @username"
          >
            <UserPlus className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowPremium(true)}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              user.isPremium
                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                : 'text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] hover:text-[var(--viko-text)]'
            }`}
            title="Вико Премиум · 350 ₽/нед"
          >
            <Crown className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsTab('profile')}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] hover:text-[var(--viko-text)] transition-colors cursor-pointer"
            title="Настройки"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSettingsTab('profile')}
          className="cursor-pointer rounded-full"
          title={`${user.displayName} (@${user.username})`}
        >
          <Avatar
            src={user.avatarUrl}
            name={user.displayName}
            size="sm"
            frame={user.avatarFrame}
            isOnline={true}
            showOnline={true}
          />
        </button>
      </aside>

      {/* Chats & @username Search Sidebar */}
      <aside
        className={`w-full lg:w-[340px] xl:w-[360px] shrink-0 border-r border-[var(--viko-border)] bg-[var(--viko-surface)] flex flex-col h-full ${
          mobileView === 'chat' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Top Sidebar Header */}
        <div className="px-4 h-16 border-b border-[var(--viko-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Orbit className="w-5 h-5 text-violet-400 lg:hidden shrink-0" />
            <h1 className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              {sidebarMode === 'people' ? 'Поиск по @username' : 'Вико'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton
              compact
              onOpenPlatformGuide={() => setSettingsTab('apps')}
            />
            <button
              type="button"
              onClick={() => setSettingsTab('theme')}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] hover:text-[var(--viko-text)] cursor-pointer lg:hidden"
              aria-label="Настройки"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search Input + Mode Switch */}
        <div className="p-3 border-b border-[var(--viko-border)] space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--viko-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                sidebarMode === 'people'
                  ? 'Введите @username или имя...'
                  : 'Поиск чатов или @username...'
              }
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--viko-surface-elevated)]">
            <button
              type="button"
              onClick={() => setSidebarMode('chats')}
              className={`h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                sidebarMode === 'chats'
                  ? 'bg-[var(--viko-surface)] text-[var(--viko-text)] shadow-sm'
                  : 'text-[var(--viko-text-muted)] hover:text-[var(--viko-text)]'
              }`}
            >
              Мои чаты
            </button>
            <button
              type="button"
              onClick={() => setSidebarMode('people')}
              className={`h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                sidebarMode === 'people'
                  ? 'bg-[var(--viko-surface)] text-[var(--viko-text)] shadow-sm'
                  : 'text-[var(--viko-text-muted)] hover:text-[var(--viko-text)]'
              }`}
            >
              Люди по @нику
            </button>
          </div>
        </div>

        {/* List Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--viko-border)]/50 pb-20 lg:pb-2">
          {sidebarMode === 'chats' && (
            <>
              {filteredChats.map((c) => {
                const selected = c.id === activeChatId;
                const isTyping = Boolean(typingByChat[c.id]);
                const lastPreview = isTyping
                  ? 'Печатает...'
                  : c.lastMessage
                  ? c.lastMessage.deletedAt
                    ? 'Сообщение удалено'
                    : c.lastMessage.attachmentType === 'sticker'
                    ? `${c.lastMessage.attachmentUrl} ${c.lastMessage.text}`
                    : c.lastMessage.attachmentType === 'image' && !c.lastMessage.text
                    ? 'Изображение'
                    : c.lastMessage.text
                  : 'Нет сообщений';

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveChatId(c.id);
                      setMobileView('chat');
                    }}
                    className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--viko-accent-soft)]'
                        : 'hover:bg-[var(--viko-surface-hover)]'
                    }`}
                  >
                    <Avatar
                      src={c.peer?.avatarUrl}
                      name={c.title}
                      size="md"
                      frame={c.peer?.avatarFrame || 'none'}
                      isSaved={c.type === 'saved'}
                      showOnline={c.type === 'direct'}
                      isOnline={Boolean(c.peer?.isOnline)}
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-sm truncate">{c.title}</span>
                          {c.peer?.isPremium && (
                            <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                          )}
                          {c.isPinned && (
                            <Pin className="w-3 h-3 text-[var(--viko-text-muted)] shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] font-mono-nums text-[var(--viko-text-muted)] shrink-0">
                          {c.lastMessage ? formatTime(c.lastMessage.createdAt) : ''}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={`text-xs truncate ${
                            isTyping
                              ? 'text-[var(--viko-accent-text)] font-medium'
                              : 'text-[var(--viko-text-muted)]'
                          }`}
                        >
                          {lastPreview}
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--viko-accent)] text-white text-[11px] font-mono-nums font-semibold flex items-center justify-center shrink-0">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Global Username Results when typing in Chats search */}
              {searchQuery.trim() && foundUsers.length > 0 && (
                <div className="pt-2">
                  <div className="px-4 py-2 text-xs font-semibold text-[var(--viko-text-muted)]">
                    Найдено по @username
                  </div>
                  {foundUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleOpenDirectChat(u.id)}
                      className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-[var(--viko-surface-hover)] cursor-pointer"
                    >
                      <Avatar
                        src={u.avatarUrl}
                        name={u.displayName}
                        size="md"
                        frame={u.avatarFrame}
                        showOnline={true}
                        isOnline={u.isOnline}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm truncate">{u.displayName}</span>
                          {u.isPremium && <Sparkles className="w-3.5 h-3.5 text-violet-400" />}
                        </div>
                        <div className="text-xs font-mono-nums text-[var(--viko-accent-text)]">
                          @{u.username}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-[var(--viko-accent-text)]">
                        Написать
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {filteredChats.length === 0 && !searchQuery.trim() && (
                <div className="p-8 text-center text-sm text-[var(--viko-text-muted)]">
                  Перейдите во вкладку «Люди по @нику», чтобы найти собеседников.
                </div>
              )}
            </>
          )}

          {sidebarMode === 'people' && (
            <div>
              {searchingUsers ? (
                <div className="p-4 space-y-3">
                  <div className="h-14 rounded-xl bg-[var(--viko-surface-elevated)] animate-pulse" />
                  <div className="h-14 rounded-xl bg-[var(--viko-surface-elevated)] animate-pulse" />
                </div>
              ) : foundUsers.length === 0 ? (
                <div className="p-8 text-center text-sm text-[var(--viko-text-muted)]">
                  Пользователи с таким @username не найдены
                </div>
              ) : (
                foundUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleOpenDirectChat(u.id)}
                    className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[var(--viko-surface-hover)] cursor-pointer"
                  >
                    <Avatar
                      src={u.avatarUrl}
                      name={u.displayName}
                      size="md"
                      frame={u.avatarFrame}
                      showOnline={true}
                      isOnline={u.isOnline}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm truncate">{u.displayName}</span>
                        {u.isPremium && <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />}
                      </div>
                      <div className="text-xs text-[var(--viko-text-muted)] truncate">
                        <span className="font-mono-nums text-[var(--viko-accent-text)]">
                          @{u.username}
                        </span>
                        <span> · </span>
                        <span>{formatLastSeen(u.lastSeen, u.isOnline)}</span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Mobile Bottom Tab Bar (Thumb Zone) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[var(--viko-border)] bg-[var(--viko-surface)]/95 backdrop-blur-md grid grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => setSidebarMode('chats')}
            className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
              sidebarMode === 'chats'
                ? 'text-[var(--viko-accent-text)]'
                : 'text-[var(--viko-text-muted)]'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-[10px] font-medium">Чаты</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarMode('people')}
            className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
              sidebarMode === 'people'
                ? 'text-[var(--viko-accent-text)]'
                : 'text-[var(--viko-text-muted)]'
            }`}
          >
            <UserPlus className="w-5 h-5" />
            <span className="text-[10px] font-medium">Поиск</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPremium(true)}
            className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
              user.isPremium ? 'text-amber-400' : 'text-[var(--viko-text-muted)]'
            }`}
          >
            <Crown className="w-5 h-5" />
            <span className="text-[10px] font-medium">Премиум</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsTab('profile')}
            className="h-full flex flex-col items-center justify-center gap-1 text-[var(--viko-text-muted)] cursor-pointer"
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-medium">Профиль</span>
          </button>
        </nav>
      </aside>

      {/* Main Active Chat Area */}
      <main
        className={`flex-1 min-w-0 h-full ${
          mobileView === 'list' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {activeChat ? (
          <ChatView
            token={token}
            currentUser={user}
            chat={activeChat}
            messages={messagesByChat[activeChat.id] || []}
            loadingMessages={loadingMessages}
            peerIsTyping={Boolean(typingByChat[activeChat.id])}
            onSendTyping={sendTyping}
            onBackMobile={() => setMobileView('list')}
            onMessagesChanged={() => {
              loadMessages(activeChat.id);
              loadChats();
            }}
            onChatSettingsChanged={() => loadChats()}
            onOpenPremium={() => setShowPremium(true)}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center viko-starfield">
            <div className="w-16 h-16 rounded-3xl bg-[var(--viko-accent-soft)] border border-[var(--viko-border-strong)] flex items-center justify-center text-violet-400 mb-4">
              <Orbit className="w-8 h-8" />
            </div>
            <h2 className="font-display text-xl font-bold">Выберите чат или найдите друга</h2>
            <p className="mt-2 text-sm text-[var(--viko-text-muted)] max-w-sm">
              Нажмите на диалог слева или перейдите во вкладку «Люди по @нику», чтобы начать переписку в Вико.
            </p>
          </div>
        )}
      </main>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-medium flex items-center gap-2 shadow-lg">
          <WifiOff className="w-4 h-4" />
          <span>Нет подключения к сети</span>
        </div>
      )}

      {/* Settings Modal */}
      {settingsTab && (
        <SettingsModal
          token={token}
          user={user}
          initialTab={settingsTab}
          onClose={() => setSettingsTab(null)}
          onUserUpdated={(updated) => setUser(updated)}
          onOpenPremium={() => {
            setSettingsTab(null);
            setShowPremium(true);
          }}
          onLogout={handleLogout}
        />
      )}

      {/* Viko Premium Modal */}
      {showPremium && (
        <PremiumModal
          token={token}
          user={user}
          onClose={() => setShowPremium(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}
    </div>
  );
}
