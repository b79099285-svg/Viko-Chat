import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Mail, Orbit, ShieldCheck, Upload, UserCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { COSMIC_AVATARS, NEBULA_BG_URL } from '../types';
import type { UserProfile } from '../types';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  initialNeedsOnboarding?: boolean;
  initialToken?: string | null;
  initialUser?: UserProfile | null;
  onAuthenticated: (token: string, user: UserProfile) => void;
}

type AuthStep = 'email' | 'code' | 'onboarding';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialNeedsOnboarding = false,
  initialToken = null,
  initialUser = null,
  onAuthenticated,
}) => {
  const [step, setStep] = useState<AuthStep>(initialNeedsOnboarding ? 'onboarding' : 'email');
  const [email, setEmail] = useState(initialUser?.email || '');
  const [code, setCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'smtp' | 'preview'>('preview');
  const [resendTimer, setResendTimer] = useState(0);

  const [sessionToken, setSessionToken] = useState<string | null>(initialToken);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>(COSMIC_AVATARS[0].url);
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason: string | null;
  }>({ checking: false, available: null, reason: null });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setTimeout(() => setResendTimer((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendTimer]);

  useEffect(() => {
    if (step !== 'onboarding' || !sessionToken) return;
    const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
    if (!cleaned) {
      setUsernameStatus({ checking: false, available: null, reason: null });
      return;
    }
    setUsernameStatus((s) => ({ ...s, checking: true }));
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{
          available: boolean;
          reason: string | null;
        }>(`/api/users/check-username?username=${encodeURIComponent(cleaned)}`, {
          token: sessionToken,
        });
        setUsernameStatus({
          checking: false,
          available: res.available,
          reason: res.reason,
        });
      } catch {
        setUsernameStatus({ checking: false, available: null, reason: null });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [username, step, sessionToken]);

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      setError('Введите электронную почту');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        email: string;
        deliveryMode: 'smtp' | 'preview';
        previewCode?: string;
      }>('/api/auth/request-code', {
        method: 'POST',
        body: { email: cleanedEmail },
      });
      setEmail(res.email);
      setDeliveryMode(res.deliveryMode);
      setPreviewCode(res.previewCode || null);
      setCode('');
      setResendTimer(45);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить код');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError('Введите 6-значный код из письма');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        user: UserProfile;
        needsOnboarding: boolean;
      }>('/api/auth/verify-code', {
        method: 'POST',
        body: { email, code: digits },
      });
      setSessionToken(res.token);
      if (res.needsOnboarding) {
        setStep('onboarding');
      } else {
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неверный код');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/onboarding', {
        method: 'POST',
        token: sessionToken,
        body: {
          username: username.trim().replace(/^@+/, '').toLowerCase(),
          displayName: displayName.trim(),
          avatarUrl,
        },
      });
      onAuthenticated(sessionToken, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения профиля');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/webp', 0.85);
        setAvatarUrl(dataUrl);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="min-h-screen w-full bg-[var(--viko-bg)] text-[var(--viko-text)] viko-starfield flex flex-col">
      {/* Top Bar Contract: 1-line brand wordmark — concise nav links — 1 primary install action */}
      <header className="w-full border-b border-[var(--viko-border)] bg-[var(--viko-surface)]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <Orbit className="w-6 h-6 text-violet-400 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight">Вико</span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[var(--viko-text-muted)]">
            <span className="whitespace-nowrap shrink-0">Почта вместо номера</span>
            <span className="whitespace-nowrap shrink-0">Поиск по @username</span>
            <span className="whitespace-nowrap shrink-0">ПК · Веб · Телефон</span>
            <span className="whitespace-nowrap shrink-0">Премиум 350 ₽/нед</span>
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Showcase Column */}
          <section className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-[var(--viko-border)] bg-[var(--viko-surface)] min-h-[340px] lg:min-h-[580px] flex flex-col justify-between p-8 sm:p-10">
            <img
              src={NEBULA_BG_URL}
              alt="Космическая туманность Вико"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090713] via-[#090713]/70 to-[#090713]/35 pointer-events-none" />

            <div className="relative z-10">
              <p className="text-xs font-medium text-violet-300 tracking-wide">
                Космический мессенджер · Версия для ПК, браузера и телефона
              </p>
              <h1
                className="mt-4 font-display font-bold text-white leading-tight max-w-xl"
                style={{ fontSize: 'clamp(1.85rem, 3.4vw, 3rem)', textWrap: 'balance' }}
              >
                Свободное общение в глубоком космосе без привязки телефона
              </h1>
              <p className="mt-4 text-base text-slate-200 max-w-lg leading-relaxed">
                Регистрация за минуту по коду из письма. Придумайте уникальный @username, находите друзей по нику и настраивайте каждую деталь — от приватности до космических тем.
              </p>
            </div>

            <div className="relative z-10 pt-8 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
              <div>
                <div className="font-semibold text-white">Без номера</div>
                <div className="mt-1 text-slate-300">Только почта и 6-значный код подтверждения</div>
              </div>
              <div>
                <div className="font-semibold text-white">Все устройства</div>
                <div className="mt-1 text-slate-300">Десктоп, мобильный веб и приложение на экран</div>
              </div>
              <div>
                <div className="font-semibold text-white">Вико Премиум</div>
                <div className="mt-1 text-slate-300 font-mono-nums">350 ₽ / неделя · темы и рамки</div>
              </div>
            </div>
          </section>

          {/* Right Auth Form Column */}
          <section className="lg:col-span-5 rounded-3xl border border-[var(--viko-border)] bg-[var(--viko-surface)] p-6 sm:p-8 flex flex-col justify-center">
            {step === 'email' && (
              <form onSubmit={handleRequestCode} className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Вход в Вико</h2>
                  <p className="mt-1.5 text-sm text-[var(--viko-text-muted)]">
                    Укажите электронную почту — мы отправим 6-значный код подтверждения. Телефон не нужен.
                  </p>
                </div>

                <div>
                  <label htmlFor="viko-email" className="block text-sm font-medium mb-2">
                    Электронная почта
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--viko-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="viko-email"
                      type="email"
                      autoFocus
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full h-12 pl-10 pr-4 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-sm"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Отправка кода...' : 'Получить код на почту'}
                </button>

                <div className="pt-4 border-t border-[var(--viko-border)] flex items-center gap-2.5 text-xs text-[var(--viko-text-muted)]">
                  <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0" />
                  <span>Почта скрыта от других пользователей по умолчанию</span>
                </div>
              </form>
            )}

            {step === 'code' && (
              <form onSubmit={handleVerifyCode} className="space-y-5">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-sm text-[var(--viko-text-muted)] hover:text-[var(--viko-text)] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Изменить почту</span>
                </button>

                <div>
                  <h2 className="font-display text-2xl font-bold">Введите код</h2>
                  <p className="mt-1.5 text-sm text-[var(--viko-text-muted)]">
                    {deliveryMode === 'smtp'
                      ? `Мы отправили 6-значный код на ${email}.`
                      : `Письмо сформировано для ${email}.`}
                  </p>
                </div>

                {previewCode && (
                  <div className="p-4 rounded-2xl bg-[var(--viko-accent-soft)] border border-[var(--viko-border-strong)]">
                    <div className="text-xs font-medium text-[var(--viko-accent-text)]">
                      Входящее письмо (предпросмотр без SMTP)
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-3">
                      <span className="font-mono-nums text-2xl font-bold tracking-widest text-[var(--viko-text)]">
                        {previewCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCode(previewCode)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--viko-accent)] text-white text-xs font-medium hover:bg-[var(--viko-accent-hover)] cursor-pointer whitespace-nowrap"
                      >
                        Вставить код
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="viko-code" className="block text-sm font-medium mb-2">
                    6-значный код подтверждения
                  </label>
                  <input
                    id="viko-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full h-14 px-4 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-center font-mono-nums text-2xl tracking-[0.4em]"
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="w-full h-12 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Проверка...' : 'Подтвердить и войти'}
                </button>

                <div className="text-center">
                  {resendTimer > 0 ? (
                    <span className="text-xs text-[var(--viko-text-muted)] font-mono-nums">
                      Повторная отправка через {resendTimer} сек
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRequestCode()}
                      className="text-xs font-medium text-[var(--viko-accent-text)] hover:underline cursor-pointer"
                    >
                      Отправить код повторно
                    </button>
                  )}
                </div>
              </form>
            )}

            {step === 'onboarding' && (
              <form onSubmit={handleCompleteOnboarding} className="space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-bold">Создайте профиль</h2>
                  <p className="mt-1.5 text-sm text-[var(--viko-text-muted)]">
                    Придумайте ник и уникальный @username — по нему вас смогут находить другие люди.
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <Avatar src={avatarUrl} name={displayName || 'Вико'} size="xl" />
                  <div className="flex-1 space-y-2">
                    <div className="text-xs font-medium text-[var(--viko-text-muted)]">
                      Космическая аватарка
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {COSMIC_AVATARS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setAvatarUrl(item.url)}
                          title={item.label}
                          className={`w-10 h-10 rounded-full overflow-hidden border-2 transition-transform cursor-pointer ${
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
                      <label
                        title="Загрузить своё фото"
                        className="w-10 h-10 rounded-full border border-[var(--viko-border-strong)] bg-[var(--viko-surface-elevated)] flex items-center justify-center cursor-pointer hover:bg-[var(--viko-surface-hover)]"
                      >
                        <Upload className="w-4 h-4 text-[var(--viko-accent-text)]" />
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

                <div>
                  <label htmlFor="viko-displayname" className="block text-sm font-medium mb-1.5">
                    Отображаемое имя
                  </label>
                  <input
                    id="viko-displayname"
                    type="text"
                    required
                    maxLength={48}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Например: Артём Космос"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="viko-username" className="block text-sm font-medium mb-1.5">
                    Уникальный @username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--viko-text-muted)] font-mono-nums text-sm">
                      @
                    </span>
                    <input
                      id="viko-username"
                      type="text"
                      required
                      maxLength={24}
                      value={username}
                      onChange={(e) =>
                        setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                      }
                      placeholder="artem_orbit"
                      className="w-full h-11 pl-8 pr-10 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)] focus:border-[var(--viko-accent)] focus:outline-none font-mono-nums text-sm"
                    />
                    {usernameStatus.available === true && (
                      <Check className="w-4 h-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  <div className="mt-1.5 text-xs min-h-[18px]">
                    {usernameStatus.checking && (
                      <span className="text-[var(--viko-text-muted)]">Проверяем доступность...</span>
                    )}
                    {!usernameStatus.checking && usernameStatus.available === true && (
                      <span className="text-emerald-400">Ник свободен</span>
                    )}
                    {!usernameStatus.checking && usernameStatus.available === false && (
                      <span className="text-rose-400">{usernameStatus.reason}</span>
                    )}
                    {!usernameStatus.checking && usernameStatus.available === null && (
                      <span className="text-[var(--viko-text-muted)]">
                        Латинские буквы, цифры и подчёркивание (3–24 симв.)
                      </span>
                    )}
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || usernameStatus.available === false}
                  className="w-full h-12 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{loading ? 'Сохраняем...' : 'Войти в мессенджер'}</span>
                </button>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
