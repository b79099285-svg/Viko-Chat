import React, { useEffect, useState } from 'react';
import {
  Check,
  Laptop,
  Lock,
  LogOut,
  Monitor,
  Palette,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { apiFetch, formatDateRu } from '../lib/api';
import { COSMIC_AVATARS } from '../types';
import type {
  AvatarFrame,
  BubbleStyle,
  PrivacyMessages,
  PrivacyOnline,
  SessionInfo,
  ThemeId,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  token: string;
  user: UserProfile;
  initialTab?: 'profile' | 'theme' | 'privacy' | 'apps';
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onOpenPremium: () => void;
  onLogout: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  token,
  user,
  initialTab = 'profile',
  onClose,
  onUserUpdated,
  onOpenPremium,
  onLogout,
}) => {
  const [tab, setTab] = useState<'profile' | 'theme' | 'privacy' | 'apps'>(initialTab);
  const [displayName, setDisplayName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username || '');
  const [bio, setBio] = useState(user.bio);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrame>(user.avatarFrame);

  const [theme, setTheme] = useState<ThemeId>(user.theme);
  const [bubbleStyle, setBubbleStyle] = useState<BubbleStyle>(user.bubbleStyle);
  const [wallpaperEnabled, setWallpaperEnabled] = useState(user.wallpaperEnabled);

  const [privacyOnline, setPrivacyOnline] = useState<PrivacyOnline>(user.privacyOnline);
  const [privacySearchable, setPrivacySearchable] = useState(user.privacySearchable);
  const [privacyMessages, setPrivacyMessages] = useState<PrivacyMessages>(user.privacyMessages);
  const [privacyReadReceipts, setPrivacyReadReceipts] = useState(user.privacyReadReceipts);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tab === 'privacy') {
      apiFetch<{ sessions: SessionInfo[] }>('/api/sessions', { token })
        .then((res) => setSessions(res.sessions))
        .catch(() => {});
    }
  }, [tab, token]);

  const handleSave = async (overrides?: Partial<UserProfile>) => {
    setError(null);
    setSaving(true);
    try {
      const payload = {
        displayName,
        username,
        bio,
        avatarUrl,
        avatarFrame,
        theme,
        bubbleStyle,
        wallpaperEnabled,
        privacyOnline,
        privacySearchable,
        privacyMessages,
        privacyReadReceipts,
        ...overrides,
      };
      const res = await apiFetch<{ user: UserProfile }>('/api/me', {
        method: 'PATCH',
        token,
        body: payload,
      });
      onUserUpdated(res.user);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения настроек');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 256, 256);
        const nextUrl = canvas.toDataURL('image/webp', 0.85);
        setAvatarUrl(nextUrl);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await apiFetch(`/api/sessions/${sessionId}`, { method: 'DELETE', token });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch {
      // ignore
    }
  };

  const themeOptions: { id: ThemeId; name: string; desc: string; swatch: string; premium?: boolean }[] = [
    {
      id: 'obsidian',
      name: 'Космический обсидиан',
      desc: 'Тёмный фиолетовый космос',
      swatch: 'bg-[#090713] border-violet-500',
    },
    {
      id: 'nebula',
      name: 'Фиолетовая туманность',
      desc: 'Глубокий сливовый оттенок',
      swatch: 'bg-[#180f2c] border-purple-400',
    },
    {
      id: 'lunar',
      name: 'Лунный свет',
      desc: 'Светлая лавандовая тема',
      swatch: 'bg-[#f6f4fb] border-violet-600',
    },
    {
      id: 'eclipse',
      name: 'Звёздное затмение',
      desc: 'Ночной индиго с фиолетовым акцентом',
      swatch: 'bg-[#050714] border-indigo-400',
      premium: true,
    },
  ];

  const frameOptions: { id: AvatarFrame; label: string; premium?: boolean }[] = [
    { id: 'none', label: 'Без рамки' },
    { id: 'nebula', label: 'Туманность', premium: true },
    { id: 'stardust', label: 'Звёздная пыль', premium: true },
    { id: 'eclipse', label: 'Затмение', premium: true },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92vh] rounded-3xl border border-[var(--viko-border-strong)] bg-[var(--viko-surface)] text-[var(--viko-text)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--viko-border)] flex items-center justify-between gap-4 shrink-0">
          <h2 className="font-display text-lg font-bold">Настройки Вико</h2>
          <div className="flex items-center gap-2">
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-400 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Сохранено
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--viko-surface-hover)] cursor-pointer"
              aria-label="Закрыть настройки"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2.5 border-b border-[var(--viko-border)] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {(
            [
              { id: 'profile', label: 'Профиль и аватарка', icon: User },
              { id: 'theme', label: 'Тема и чаты', icon: Palette },
              { id: 'privacy', label: 'Приватность', icon: Shield },
              { id: 'apps', label: 'ПК и телефон', icon: Smartphone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 h-10 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--viko-accent)] text-white'
                    : 'text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] hover:text-[var(--viko-text)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <Avatar
                  src={avatarUrl}
                  name={displayName}
                  size="xl"
                  frame={avatarFrame}
                  isPremium={user.isPremium}
                />
                <div className="space-y-2.5 flex-1">
                  <div className="text-sm font-semibold">Выбор космической аватарки</div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {COSMIC_AVATARS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setAvatarUrl(item.url)}
                        title={item.label}
                        className={`w-11 h-11 rounded-full overflow-hidden border-2 cursor-pointer transition-transform ${
                          avatarUrl === item.url
                            ? 'border-[var(--viko-accent)] scale-105'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                    <label className="h-11 px-3.5 rounded-xl border border-[var(--viko-border-strong)] bg-[var(--viko-surface-elevated)] hover:bg-[var(--viko-surface-hover)] flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <Upload className="w-4 h-4 text-[var(--viko-accent-text)]" />
                      <span>Загрузить фото</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleUploadAvatar}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Avatar Frames */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">Космическая рамка аватарки</span>
                  {!user.isPremium && (
                    <button
                      type="button"
                      onClick={onOpenPremium}
                      className="text-xs font-medium text-[var(--viko-accent-text)] hover:underline cursor-pointer"
                    >
                      Доступно в Вико Премиум
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {frameOptions.map((f) => {
                    const locked = f.premium && !user.isPremium;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => (locked ? onOpenPremium() : setAvatarFrame(f.id))}
                        className={`h-11 px-3 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                          avatarFrame === f.id
                            ? 'bg-[var(--viko-accent-soft)] border-[var(--viko-border-strong)] text-[var(--viko-accent-text)]'
                            : 'bg-[var(--viko-surface-elevated)] border-[var(--viko-border)] text-[var(--viko-text-muted)]'
                        }`}
                      >
                        <span>{f.label}</span>
                        {locked && <Lock className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Отображаемое имя</label>
                  <input
                    type="text"
                    maxLength={48}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">@username</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none font-mono-nums text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">О себе</label>
                <textarea
                  rows={2}
                  maxLength={160}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Расскажите о себе или укажите часовой пояс..."
                  className="w-full p-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-sm resize-none"
                />
              </div>

              <div className="text-xs text-[var(--viko-text-muted)]">
                Привязанная почта: <span className="text-[var(--viko-text)]">{user.email}</span> · скрыта от других
              </div>
            </div>
          )}

          {tab === 'theme' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold mb-3">Космическая тема интерфейса</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {themeOptions.map((opt) => {
                    const locked = opt.premium && !user.isPremium;
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          if (locked) {
                            onOpenPremium();
                            return;
                          }
                          setTheme(opt.id);
                          handleSave({ theme: opt.id });
                        }}
                        className={`p-4 rounded-2xl border text-left flex items-center gap-3.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--viko-accent-soft)] border-[var(--viko-border-strong)]'
                            : 'bg-[var(--viko-surface-elevated)] border-[var(--viko-border)] hover:border-[var(--viko-border-strong)]'
                        }`}
                      >
                        <span className={`w-10 h-10 rounded-xl border-2 shrink-0 ${opt.swatch}`} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 font-medium text-sm">
                            <span className="truncate">{opt.name}</span>
                            {locked && <Lock className="w-3.5 h-3.5 text-violet-400 shrink-0" />}
                          </div>
                          <div className="text-xs text-[var(--viko-text-muted)]">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold mb-3">Плотность сообщений в чатах</h3>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { id: 'airy', label: 'Воздушная', desc: 'Комфортные отступы' },
                      { id: 'compact', label: 'Компактная', desc: 'Больше сообщений на экране' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setBubbleStyle(b.id);
                        handleSave({ bubbleStyle: b.id });
                      }}
                      className={`p-3.5 rounded-2xl border text-left cursor-pointer ${
                        bubbleStyle === b.id
                          ? 'bg-[var(--viko-accent-soft)] border-[var(--viko-border-strong)]'
                          : 'bg-[var(--viko-surface-elevated)] border-[var(--viko-border)]'
                      }`}
                    >
                      <div className="text-sm font-medium">{b.label}</div>
                      <div className="text-xs text-[var(--viko-text-muted)]">{b.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !wallpaperEnabled;
                  setWallpaperEnabled(next);
                  handleSave({ wallpaperEnabled: next });
                }}
                className="w-full p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] flex items-center justify-between cursor-pointer"
              >
                <div className="text-left">
                  <div className="text-sm font-medium">Звёздный фон в чатах</div>
                  <div className="text-xs text-[var(--viko-text-muted)]">
                    Лёгкая россыпь звёзд на заднем плане переписок
                  </div>
                </div>
                <span className="text-xs font-semibold text-[var(--viko-accent-text)]">
                  {wallpaperEnabled ? 'Включён' : 'Выключен'}
                </span>
              </button>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold mb-2.5">Кто видит мой статус «В сети»</h3>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'everyone', label: 'Все' },
                      { id: 'contacts', label: 'Собеседники' },
                      { id: 'nobody', label: 'Никто' },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setPrivacyOnline(o.id)}
                      className={`h-11 rounded-xl border text-xs font-medium cursor-pointer ${
                        privacyOnline === o.id
                          ? 'bg-[var(--viko-accent-soft)] border-[var(--viko-border-strong)] text-[var(--viko-accent-text)]'
                          : 'bg-[var(--viko-surface-elevated)] border-[var(--viko-border)] text-[var(--viko-text-muted)]'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setPrivacySearchable((v) => !v)}
                  className="w-full p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium">Поиск по @username</div>
                    <div className="text-xs text-[var(--viko-text-muted)]">
                      Разрешить другим людям находить вас по нику
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[var(--viko-accent-text)]">
                    {privacySearchable ? 'Разрешён' : 'Скрыт'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPrivacyReadReceipts((v) => !v)}
                  className="w-full p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium">Отчёты о прочтении</div>
                    <div className="text-xs text-[var(--viko-text-muted)]">
                      Показывать собеседникам, когда вы прочитали сообщение
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[var(--viko-accent-text)]">
                    {privacyReadReceipts ? 'Вкл' : 'Выкл'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPrivacyMessages((v) => (v === 'everyone' ? 'contacts' : 'everyone'))
                  }
                  className="w-full p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium">Кто может писать первым</div>
                    <div className="text-xs text-[var(--viko-text-muted)]">
                      Ограничение новых входящих диалогов
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[var(--viko-accent-text)]">
                    {privacyMessages === 'everyone' ? 'Все' : 'Только контакты'}
                  </span>
                </button>
              </div>

              {/* Active Sessions */}
              <div className="pt-4 border-t border-[var(--viko-border)]">
                <h3 className="text-sm font-semibold mb-3">Активные устройства и сессии</h3>
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">
                          {s.deviceLabel}
                          {s.isCurrent && (
                            <span className="ml-2 text-xs text-emerald-400">Текущее</span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--viko-text-muted)] font-mono-nums">
                          Вход: {formatDateRu(s.createdAt)}
                        </div>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.id)}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                          title="Завершить сессию"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'apps' && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-base font-semibold">
                  Вико на всех ваших устройствах
                </h3>
                <p className="mt-1 text-sm text-[var(--viko-text-muted)]">
                  Единый аккаунт по почте без номера телефона: переписки синхронизируются мгновенно между ПК, браузером и смартфоном.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] space-y-2">
                  <Monitor className="w-5 h-5 text-violet-400" />
                  <div className="font-semibold text-sm">Приложение на ПК</div>
                  <p className="text-xs text-[var(--viko-text-muted)] leading-relaxed">
                    Отдельное окно для Windows, macOS и Linux с быстрым запуском с рабочего стола.
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] space-y-2">
                  <Laptop className="w-5 h-5 text-violet-400" />
                  <div className="font-semibold text-sm">Веб на ПК и телефоне</div>
                  <p className="text-xs text-[var(--viko-text-muted)] leading-relaxed">
                    Работает прямо в браузере с адаптацией под широкий экран и сенсорное управление.
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] space-y-2">
                  <Smartphone className="w-5 h-5 text-violet-400" />
                  <div className="font-semibold text-sm">Приложение на телефон</div>
                  <p className="text-xs text-[var(--viko-text-muted)] leading-relaxed">
                    Устанавливается на главный экран Android и iPhone (iOS Safari) как нативное приложение.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-[var(--viko-border-strong)] bg-[var(--viko-accent-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-sm text-[var(--viko-accent-text)]">
                    Установить клиент Вико сейчас
                  </div>
                  <div className="text-xs text-[var(--viko-text-muted)]">
                    Работает на ПК и смартфонах без магазинов приложений
                  </div>
                </div>
                <PWAInstallButton />
              </div>

              <div className="p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-sm flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-violet-400" />
                    <span>Вико Премиум</span>
                  </div>
                  <div className="text-xs text-[var(--viko-text-muted)] font-mono-nums">
                    {user.isPremium
                      ? `Активен до ${formatDateRu(user.premiumUntil)}`
                      : '350 ₽ / неделя · темы, рамки и длинные сообщения'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="px-4 h-10 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {user.isPremium ? 'Управлять' : 'Подключить'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[var(--viko-border)] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onLogout}
            className="px-4 h-11 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Выйти</span>
          </button>

          {(tab === 'profile' || tab === 'privacy') && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="px-5 h-11 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Сохраняем...' : 'Сохранить изменения'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
