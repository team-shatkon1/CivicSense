import { useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { cn } from '@/utils/cn';

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'Before Repair',
  afterLabel = 'After Repair',
  className,
}: {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
  className?: string;
}) {
  const [position, setPosition] = useState(50);

  return (
    <div className={cn('relative select-none overflow-hidden rounded-lg border border-border bg-surface-muted', className)}>
      <div className="relative aspect-[4/3] w-full">
        <img
          src={afterUrl}
          alt={afterLabel}
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt={beforeLabel}
            className="absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />
        </div>

        {/* Divider line + handle */}
        <div
          className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-white shadow"
          style={{ left: `${position}%` }}
        >
          <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border-strong bg-surface text-text-primary shadow-md">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>

        <span className="absolute left-3 top-3 z-10 rounded-md border border-white/20 bg-[#102A2B]/90 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white shadow-sm backdrop-blur-sm">
          {beforeLabel}
        </span>
        <span className="absolute right-3 top-3 z-10 rounded-md border border-white/20 bg-[#0F766E]/95 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white shadow-sm backdrop-blur-sm">
          {afterLabel}
        </span>

        {/* Accessible range slider spanning full frame */}
        <input
          type="range"
          min={0}
          max={100}
          value={position}
          onChange={(e) => setPosition(Number(e.target.value))}
          aria-label="Compare before and after repair photographs"
          className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
    </div>
  );
}
