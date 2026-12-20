import { cn } from '@/utils/cn';

export function CivicLogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#102A2B" />
      <path
        d="M18 7.5c-4.55 0-8.25 3.65-8.25 8.15 0 5.65 6.82 11.43 7.72 12.17a.84.84 0 0 0 1.06 0c.9-.74 7.72-6.52 7.72-12.17 0-4.5-3.7-8.15-8.25-8.15Z"
        stroke="#2DD4BF"
        strokeWidth="2"
        fill="#0F766E"
        fillOpacity="0.3"
      />
      <path
        d="M13.5 15.5h9M18 11v9"
        stroke="#CCFBF1"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <circle cx="18" cy="15.5" r="2.25" fill="#F0FDFA" />
      <path
        d="M23.7 8.4a7.5 7.5 0 0 1 2.9 2.9"
        stroke="#5EEAD4"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M25.8 6a10.6 10.6 0 0 1 3.7 3.8"
        stroke="#5EEAD4"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeOpacity="0.6"
      />
    </svg>
  );
}

export function CivicLogo({
  darkText = false,
  compact = false,
  className,
}: {
  darkText?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <CivicLogoMark className="h-7 w-7 shrink-0" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              'font-heading text-[15px] font-bold tracking-tight',
              darkText ? 'text-text-primary' : 'text-nav-text'
            )}
          >
            CivicSense
          </span>
          <span
            className={cn(
              'text-[10px] font-medium tracking-[0.04em] uppercase mt-0.5',
              darkText ? 'text-text-secondary' : 'text-nav-muted'
            )}
          >
            Pune · Demo
          </span>
        </span>
      )}
    </span>
  );
}
