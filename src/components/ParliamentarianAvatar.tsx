'use client';

import Image from 'next/image';
import { useState } from 'react';

interface ParliamentarianAvatarProps {
  nome: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  muted?: boolean;
}

function getInitials(nome: string): string {
  const parts = nome
    .trim()
    .split(/\s+/)
    .filter(
      (p) =>
        p.length > 2 &&
        !['de', 'da', 'do', 'dos', 'das'].includes(p.toLowerCase())
    );
  if (parts.length === 0) return nome.slice(0, 2).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-16 w-16 text-lg',
};

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 32,
  md: 36,
  lg: 64,
};

export function ParliamentarianAvatar({
  nome,
  avatarUrl,
  size = 'md',
  muted = false,
}: ParliamentarianAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const sizeClass = SIZE_CLASSES[size];
  const px = SIZE_PX[size];

  if (avatarUrl && !imgError) {
    return (
      <Image
        src={avatarUrl}
        alt={`Foto oficial de ${nome}`}
        width={px}
        height={px}
        sizes={`${px}px`}
        loading="lazy"
        onError={() => setImgError(true)}
        className={`${sizeClass} shrink-0 rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] object-cover object-top dark:border-[#273649] dark:bg-[#1D2A3A] ${
          muted ? 'opacity-65 grayscale' : ''
        }`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-sm border border-[#DDD6C7] bg-[#E8EDF2] font-mono font-medium select-none dark:border-[#273649] dark:bg-[#1D2A3A] ${
        muted ? 'text-[#94A3B8]' : 'text-[#57606A] dark:text-[#94A3B8]'
      }`}
    >
      {getInitials(nome)}
    </div>
  );
}
