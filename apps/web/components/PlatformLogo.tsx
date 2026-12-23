import type { Platform } from '@/lib/types';

export const PLATFORM_NAME: Record<Platform, string> = {
  youtube: 'YouTube',
  bilibili: 'Bilibili',
  facebook: 'Facebook',
  tiktok: 'TikTok',
};

const NOTE = 'M13 3h3c.3 2.3 1.8 3.8 4 4v3c-1.5 0-2.9-.4-4-1.200V15a6 6 0 1 1-6-6c.3 0 .7 0 1 .1v3.100a3 3 0 1 0 2 2.800z';

/** Small inline marks, so the page needs no image files. */
export function PlatformLogo({ platform, size = 22 }: { platform: Platform; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable="false">
      {platform === 'youtube' && (
        <>
          <rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#ff0033" />
          <path d="M10 8.500l6 3.500-6 3.500z" fill="#fff" />
        </>
      )}
      {platform === 'bilibili' && (
        <g fill="none" stroke="#00aeec" strokeWidth="2" strokeLinecap="round">
          <rect x="2.500" y="6.500" width="19" height="14" rx="4" />
          <path d="M7 2.500l3 4M17 2.500l-3 4M7.500 12v2M16.500 12v2" />
        </g>
      )}
      {platform === 'facebook' && (
        <>
          <circle cx="12" cy="12" r="11" fill="#1877f2" />
          <path d="M13.200 22.900v-8h2.600l.5-3h-3.100V9.900c0-1 .5-1.700 1.900-1.700h1.300V5.500c-.6-.1-1.300-.2-2.100-.2-2.500 0-4 1.500-4 4.100v2.500H7.700v3h2.600v8z" fill="#fff" />
        </>
      )}
      {platform === 'tiktok' && (
        <>
          <path d={NOTE} fill="#25f4ee" transform="translate(-1 -.6)" />
          <path d={NOTE} fill="#fe2c55" transform="translate(1 .6)" />
          <path d={NOTE} fill="#fff" />
        </>
      )}
    </svg>
  );
}
