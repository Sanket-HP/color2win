import { useId } from 'react';

export type AppLogoSize = 'sm' | 'md' | 'lg';

interface AppLogoProps {
  size?: AppLogoSize;
  showText?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_MAP: Record<
  AppLogoSize,
  {
    iconPx: string;
    titleClass: string;
    subtitleClass: string;
    gapClass: string;
  }
> = {
  sm: {
    iconPx: 'h-8 w-8',
    titleClass: 'text-base font-extrabold tracking-tight',
    subtitleClass: 'text-[10px]',
    gapClass: 'gap-2',
  },
  md: {
    iconPx: 'h-10 w-10',
    titleClass: 'text-lg font-extrabold tracking-tight',
    subtitleClass: 'text-[11px]',
    gapClass: 'gap-2.5',
  },
  lg: {
    iconPx: 'h-14 w-14',
    titleClass: 'text-2xl font-extrabold tracking-tight',
    subtitleClass: 'text-xs',
    gapClass: 'gap-3',
  },
};

export function AppLogo({
  size = 'md',
  showText = false,
  subtitle,
  className = '',
}: AppLogoProps) {
  const uid = useId().replace(/:/g, '');
  const dims = SIZE_MAP[size];

  const bgId = `c2w-bg-${uid}`;
  const borderId = `c2w-border-${uid}`;
  const greenId = `c2w-green-${uid}`;
  const violetId = `c2w-violet-${uid}`;
  const redId = `c2w-red-${uid}`;
  const twoId = `c2w-two-${uid}`;

  return (
    <div className={`inline-flex items-center ${dims.gapClass} ${className}`}>
      <svg
        viewBox="0 0 512 512"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${dims.iconPx} shrink-0 drop-shadow-[0_4px_14px_rgba(16,185,129,0.22)]`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={bgId} cx="50%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#172033" />
            <stop offset="65%" stopColor="#0B0F19" />
            <stop offset="100%" stopColor="#070A12" />
          </radialGradient>
          <linearGradient id={borderId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id={greenId} x1="18%" y1="75%" x2="48%" y2="18%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="100%" stopColor="#34D399" />
          </linearGradient>
          <linearGradient id={violetId} x1="52%" y1="18%" x2="84%" y2="75%">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id={redId} x1="25%" y1="80%" x2="78%" y2="80%">
            <stop offset="0%" stopColor="#F87171" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <linearGradient id={twoId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="60%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        <rect x="16" y="16" width="480" height="480" rx="112" fill={`url(#${bgId})`} />
        <rect
          x="20"
          y="20"
          width="472"
          height="472"
          rx="108"
          stroke={`url(#${borderId})`}
          strokeWidth="4"
        />

        <path
          d="M 105.8 316.7 A 162 162 0 0 1 233.5 95.6 L 243.5 166.9 A 90 90 0 0 0 172.6 289.7 Z"
          fill={`url(#${greenId})`}
        />
        <path
          d="M 278.5 95.6 A 162 162 0 0 1 406.2 316.7 L 339.4 289.7 A 90 90 0 0 0 268.5 166.9 Z"
          fill={`url(#${violetId})`}
        />
        <path
          d="M 383.7 355.7 A 162 162 0 0 1 128.3 355.7 L 185.1 311.4 A 90 90 0 0 0 326.9 311.4 Z"
          fill={`url(#${redId})`}
        />

        <circle
          cx="256"
          cy="256"
          r="76"
          fill="#0B0F19"
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="4"
        />
        <path
          d="M 228 232 C 228 214 241 203 257 203 C 274 203 286 213 286 229 C 286 242 278 251 263 263 L 243 279 L 287 279 L 287 297 L 222 297 L 222 282 L 253 256 C 263 247 268 240 268 231 C 268 224 263 219 256 219 C 249 219 245 224 245 232 Z"
          fill={`url(#${twoId})`}
        />
        <path
          d="M 256 66 L 261.5 82.5 L 278 88 L 261.5 93.5 L 256 110 L 250.5 93.5 L 234 88 L 250.5 82.5 Z"
          fill="#FDE68A"
        />
      </svg>

      {showText && (
        <div className="min-w-0 leading-tight">
          <div className={`${dims.titleClass} text-white`}>
            Color
            <span className="bg-gradient-to-r from-emerald-400 via-violet-400 to-rose-400 bg-clip-text text-transparent">
              2
            </span>
            Win
          </div>
          {subtitle && (
            <p className={`${dims.subtitleClass} mt-0.5 text-zinc-400`}>
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
