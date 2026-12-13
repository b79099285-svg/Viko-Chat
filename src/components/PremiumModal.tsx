import React, { useEffect, useState } from 'react';
import { Check, Crown, Shield, Sparkles, X } from 'lucide-react';
import { apiFetch, formatDateRu } from '../lib/api';
import type { PaymentRecord, UserProfile } from '../types';

interface PremiumModalProps {
  token: string;
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
}

export const PremiumModal: React.FC<PremiumModalProps> = ({
  token,
  user,
  onClose,
  onUserUpdated,
}) => {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSubscription = async () => {
    try {
      const res = await apiFetch<{ payments: PaymentRecord[] }>('/api/subscription', { token });
      setPayments(res.payments);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSubscription();
  }, [token]);

  const handleActivate = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/subscription/activate', {
        method: 'POST',
        token,
      });
      onUserUpdated(res.user);
      await loadSubscription();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка подключения подписки');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async () => {
    setError(null);
    setCancelling(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/subscription/cancel', {
        method: 'POST',
        token,
      });
      onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отключить подписку');
    } finally {
      setCancelling(false);
    }
  };

  const features = [
    {
      title: 'Длинные сообщения до 4 000 символов',
      desc: 'В 4 раза больше объёма текста по сравнению со стандартным лимитом в 1 000 символов.',
    },
    {
      title: 'До 10 закреплённых чатов',
      desc: 'Держите все важные переписки и каналы наверху списка (вместо 3 на базовом тарифе).',
    },
    {
      title: 'Космические рамки и тема «Звёздное затмение»',
      desc: 'Эксклюзивное ночное оформление, светящиеся рамки аватарок и значок созвездия у ника.',
    },
    {
      title: 'Невидимость и расширенные настройки',
      desc: 'Полноценный контроль статуса присутствия и приоритетная синхронизация на ПК и телефоне.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] rounded-3xl border border-[var(--viko-border-strong)] bg-[var(--viko-surface)] text-[var(--viko-text)] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-[var(--viko-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-violet-400" />
            <h2 className="font-display text-lg font-bold">Вико Премиум</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--viko-surface-hover)] cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Pricing Hero Card */}
          <div className="p-6 rounded-2xl border border-[var(--viko-border-strong)] bg-gradient-to-br from-violet-950/80 via-[#191233] to-[#0f0a21] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <div className="text-xs font-medium text-violet-300">
                Недельная подписка на все устройства
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono-nums text-3xl font-bold">350 ₽</span>
                <span className="text-sm text-violet-200">/ неделя</span>
              </div>
              <div className="mt-2 text-xs text-slate-300">
                {user.isPremium
                  ? `Подписка активна до ${formatDateRu(user.premiumUntil)}`
                  : 'Отмена в любой момент в один клик · без привязки номера'}
              </div>
            </div>

            <div className="flex flex-col gap-2 shrink-0">
              <button
                type="button"
                disabled={loading}
                onClick={handleActivate}
                className="px-5 h-12 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Оформляем...'
                    : user.isPremium
                    ? 'Продлить на 7 дней (+350 ₽)'
                    : 'Подключить за 350 ₽ / нед'}
                </span>
              </button>
              {user.isPremium && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="text-xs text-slate-300 hover:text-white underline cursor-pointer"
                >
                  {cancelling ? 'Отключение...' : 'Отменить подписку'}
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          {/* Comparison / Features */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Что даёт Вико Премиум</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {features.map((f) => (
                <div
                  key={f.title}
                  className="p-4 rounded-2xl border border-[var(--viko-border)] bg-[var(--viko-surface-elevated)] space-y-1.5"
                >
                  <div className="flex items-start gap-2 text-sm font-semibold">
                    <Check className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                    <span>{f.title}</span>
                  </div>
                  <p className="text-xs text-[var(--viko-text-muted)] leading-relaxed pl-6">
                    {f.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Payment History */}
          {payments.length > 0 && (
            <div className="pt-4 border-t border-[var(--viko-border)]">
              <h3 className="text-sm font-semibold mb-3">История операций</h3>
              <div className="rounded-2xl border border-[var(--viko-border)] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--viko-surface-elevated)] text-[var(--viko-text-muted)]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Тариф</th>
                      <th className="px-4 py-2.5 font-medium">Дата</th>
                      <th className="px-4 py-2.5 font-medium text-right">Сумма</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--viko-border)]">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-medium">{p.planName}</td>
                        <td className="px-4 py-2.5 text-[var(--viko-text-muted)] font-mono-nums">
                          {formatDateRu(p.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-nums font-semibold">
                          {p.amountRub} ₽
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-[var(--viko-text-muted)]">
            <Shield className="w-4 h-4 text-violet-400 shrink-0" />
            <span>Подписка привязывается к вашей учётной записи и работает на ПК, в вебе и на телефоне.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
