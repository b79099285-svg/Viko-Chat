import React, { useState } from 'react';
import { Bookmark, Sparkles } from 'lucide-react';
import type { AvatarFrame } from '../types';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  frame?: AvatarFrame;
  isOnline?: boolean;
  showOnline?: boolean;
  isSaved?: boolean;
  isPremium?: boolean;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
} as const;

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  frame = 'none',
  isOnline = false,
  showOnline = false,
  isSaved = false,
  isPremium = false,
}) => {
  const [imgError, setImgError] = useState(false);

  const initials = (name || 'В')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'В';

  const frameClass =
    frame === 'nebula'
      ? 'viko-frame-nebula'
      : frame === 'stardust'
      ? 'viko-frame-stardust'
      : frame === 'eclipse'
      ? 'viko-frame-eclipse'
      : '';

  if (isSaved) {
    return (
      <div
        className={`relative shrink-0 rounded-full flex items-center justify-center bg-[var(--viko-accent-soft)] border border-[var(--viko-border-strong)] text-[var(--viko-accent-text)] ${SIZE_MAP[size]}`}
      >
        <Bookmark className="w-4 h-4" />
      </div>
    );
  }

  return (
    <div className="relative shrink-0 inline-flex">
      <div
        className={`rounded-full overflow-hidden flex items-center justify-center font-display font-semibold bg-gradient-to-br from-violet-700 to-indigo-900 text-white border border-[var(--viko-border)] ${SIZE_MAP[size]} ${frameClass}`}
      >
        {src && !imgError ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {showOnline && isOnline && (
        <span
          title="В сети"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[var(--viko-surface)]"
        />
      )}

      {isPremium && size === 'xl' && (
        <span
          title="Вико Премиум"
          className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-violet-600 text-white flex items-center justify-center border-2 border-[var(--viko-surface)]"
        >
          <Sparkles className="w-3 h-3" />
        </span>
      )}
    </div>
  );
};
