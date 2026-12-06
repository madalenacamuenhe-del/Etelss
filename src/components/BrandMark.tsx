import React from 'react';

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const textSize =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-xl';
  const iconSize = size === 'lg' ? 32 : size === 'sm' ? 22 : 26;

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="8"
          fill="#121216"
          stroke="#D4AF37"
          strokeWidth="1.5"
        />
        <path
          d="M10 11.5H21.5M10 18H19M10 24.5H21.5"
          stroke="#F5F5F7"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M25.5 13V23M20.5 18H30.5"
          stroke="#DC2626"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
      <span className={`font-display font-bold tracking-tight text-[#F5F5F7] ${textSize}`}>
        ESTUDA<span className="text-[#D4AF37]">+</span>
      </span>
    </span>
  );
}

export function StudentAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'lg'
      ? 'w-16 h-16 text-lg'
      : size === 'sm'
        ? 'w-8 h-8 text-xs'
        : 'w-10 h-10 text-sm';

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`Foto de ${name}`}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-xl object-cover border border-[#D4AF37]/40 shrink-0 bg-[#16161B]`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#1C1917] via-[#121216] to-[#2B0B0E] text-[#D4AF37] font-display font-semibold flex items-center justify-center shrink-0`}
      aria-label={`Avatar de ${name}`}
    >
      {initials || 'E+'}
    </div>
  );
}
