import React, { useState } from 'react';
import { Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenPlatformGuide?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenPlatformGuide,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (onOpenPlatformGuide) {
      onOpenPlatformGuide();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--viko-border-strong)] bg-[var(--viko-accent-soft)] text-[var(--viko-accent-text)] hover:bg-[var(--viko-accent)] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs font-medium min-h-[40px]' : 'px-4 py-2.5 text-sm font-medium min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Установить' : 'Установить на ПК / Телефон'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--viko-border-strong)] bg-[var(--viko-surface)] p-6 text-[var(--viko-text)] shadow-2xl">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-display text-lg font-semibold">Установить Вико</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--viko-text-muted)] hover:bg-[var(--viko-surface-hover)] cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm text-[var(--viko-text-muted)]">
              <div className="p-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)]">
                <div className="flex items-center gap-2 font-medium text-[var(--viko-text)] mb-1">
                  <Monitor className="w-4 h-4 text-violet-400" />
                  <span>Приложение на ПК (Windows / macOS)</span>
                </div>
                <p>
                  В адресной строке Chrome или Edge нажмите значок установки справа и выберите «Установить Вико».
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--viko-surface-elevated)] border border-[var(--viko-border)]">
                <div className="flex items-center gap-2 font-medium text-[var(--viko-text)] mb-1">
                  <Smartphone className="w-4 h-4 text-violet-400" />
                  <span>{isIOS ? 'iPhone и iPad (Safari)' : 'Телефон (Android / iOS)'}</span>
                </div>
                <p>
                  {isIOS
                    ? 'Нажмите «Поделиться» в нижней панели Safari и выберите «На экран „Домой“».'
                    : 'Откройте меню браузера и нажмите «Добавить на главный экран» или «Установить приложение».'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full h-11 rounded-xl bg-[var(--viko-accent)] hover:bg-[var(--viko-accent-hover)] text-white font-medium text-sm transition-colors cursor-pointer"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  );
};
