import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2, ShieldAlert } from 'lucide-react';
import type { IssueStatus, PriorityLevel } from '@civicsense/shared';
import { cn } from '@/utils/cn';
import { PRIORITY_STYLE, STATUS_STYLE } from '@/utils/format';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99]',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-brand-fg hover:bg-brand-hover shadow-xs',
        secondary: 'bg-surface text-text-primary border border-border hover:bg-surface-muted shadow-xs',
        outline: 'border border-border-strong bg-transparent text-text-primary hover:bg-surface-muted',
        ghost: 'bg-transparent text-text-secondary hover:text-text-primary hover:bg-surface-muted',
        danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs',
        nav: 'bg-nav text-nav-text hover:bg-nav-hover border border-nav-border',
      },
      size: {
        xs: 'h-7 px-2.5 text-[12px]',
        sm: 'h-8 px-3 text-[12.5px]',
        md: 'h-9 px-3.5 text-[13.5px]',
        lg: 'h-11 px-5 text-[14.5px]',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  )
);
Button.displayName = 'Button';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-md border border-border bg-surface px-3 py-1.5 text-[13.5px] text-text-primary placeholder:text-text-secondary/70 transition-colors focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[84px] w-full rounded-md border border-border bg-surface px-3 py-2 text-[13.5px] text-text-primary placeholder:text-text-secondary/70 transition-colors focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20 disabled:opacity-60',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-[13px] text-text-primary transition-colors focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20 disabled:opacity-60',
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

export function Panel({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-lg border border-border bg-surface shadow-xs', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function PriorityBadge({
  level,
  score,
  showScore = false,
  className,
}: {
  level: PriorityLevel;
  score?: number;
  showScore?: boolean;
  className?: string;
}) {
  const st = PRIORITY_STYLE[level] ?? PRIORITY_STYLE.medium;
  const Icon =
    level === 'critical'
      ? ShieldAlert
      : level === 'high'
        ? AlertTriangle
        : level === 'medium'
          ? AlertCircle
          : CheckCircle2;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11.5px] font-medium leading-tight whitespace-nowrap',
        st.badge,
        className
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{st.label}</span>
      {showScore && score !== undefined && (
        <span className="mono-id font-semibold opacity-90">{Math.round(score)}</span>
      )}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: IssueStatus; className?: string }) {
  const st = STATUS_STYLE[status] ?? STATUS_STYLE.reported;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11.5px] font-medium leading-tight whitespace-nowrap',
        st.badge,
        className
      )}
    >
      {st.label}
    </span>
  );
}

export function DemoBadge({ label = 'Demo Data', className }: { label?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border border-border bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-text-secondary',
        className
      )}
    >
      <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-surface-muted', className)} />;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-[15px] font-semibold text-text-primary">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-text-secondary">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
    >
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {message}
      </span>
      {onRetry && (
        <Button size="xs" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
      <div>
        {eyebrow && (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-brand">
            {eyebrow}
          </p>
        )}
        <h1 className="font-heading text-[24px] font-bold leading-tight text-text-primary sm:text-[26px]">
          {title}
        </h1>
        {description && <p className="mt-1 text-[13.5px] text-text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  sublabel,
  accent,
  onClick,
  active,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'critical' | 'high' | 'brand' | 'blue' | 'neutral';
  onClick?: () => void;
  active?: boolean;
}) {
  const accentBar =
    accent === 'critical'
      ? 'border-l-[#DC2626]'
      : accent === 'high'
        ? 'border-l-[#EA580C]'
        : accent === 'brand'
          ? 'border-l-brand'
          : accent === 'blue'
            ? 'border-l-[#2563EB]'
            : 'border-l-border-strong';
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex flex-col items-start border-l-2 bg-surface px-4 py-3 text-left transition-colors',
        accentBar,
        onClick && 'cursor-pointer hover:bg-surface-muted/60',
        active && 'bg-brand-tint/60'
      )}
    >
      <span className="text-[12px] font-medium text-text-secondary">{label}</span>
      <span className="tabular-nums mt-0.5 font-heading text-[28px] font-bold leading-none text-text-primary">
        {value}
      </span>
      {sublabel && <span className="mt-1.5 text-[11.5px] text-text-secondary">{sublabel}</span>}
    </Wrapper>
  );
}
