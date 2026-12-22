import React from 'react';
import { AlertTriangle, LoaderCircle, RefreshCw, type LucideIcon } from 'lucide-react';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const badgeTones: Record<BadgeTone, string> = {
  success: 'border-secondary/30 bg-secondary/10 text-secondary',
  warning: 'border-tertiary/30 bg-tertiary/10 text-tertiary',
  danger: 'border-error/30 bg-error/10 text-error',
  info: 'border-primary/30 bg-primary/10 text-primary-fixed-dim',
  neutral: 'border-white/12 bg-white/5 text-on-surface-variant',
};

export const Badge: React.FC<{
  tone?: BadgeTone;
  children: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
}> = ({ tone = 'neutral', children, icon: Icon, className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none ${badgeTones[tone]} ${className}`}
  >
    {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" />}
    {children}
  </span>
);

export const PageHeader: React.FC<{
  eyebrow?: string;
  title: string;
  description?: string;
  accent?: 'primary' | 'secondary' | 'tertiary';
  children?: React.ReactNode;
}> = ({ eyebrow, title, description, accent = 'secondary', children }) => {
  const accentClass =
    accent === 'primary' ? 'text-primary-fixed-dim' : accent === 'tertiary' ? 'text-tertiary' : 'text-secondary';

  return (
    <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <p className={`eyebrow mb-2 ${accentClass}`}>{eyebrow}</p>}
        <h1 className="text-balance font-headline text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          {title}
        </h1>
        {description && <p className="mt-3 max-w-2xl text-base leading-relaxed text-on-surface-variant">{description}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">{children}</div>}
    </header>
  );
};

export const LoadingState: React.FC<{ label?: string; compact?: boolean }> = ({ label = 'Cargando…', compact = false }) => (
  <div role="status" className={compact ? 'flex items-center gap-3 py-4 text-sm text-on-surface-variant' : 'flex justify-center px-6 py-16'}>
    <LoaderCircle aria-hidden="true" className="h-6 w-6 animate-spin text-primary" />
    <span className={compact ? '' : 'sr-only'}>{label}</span>
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="panel-soft flex flex-col items-center gap-4 rounded-2xl px-6 py-10 text-center">
    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-error/10 text-error">
      <AlertTriangle aria-hidden="true" className="h-5 w-5" />
    </span>
    <p className="max-w-lg text-sm leading-relaxed text-[#ffd7d2]">{message}</p>
    {onRetry && (
      <button type="button" onClick={onRetry} className="btn btn-ghost">
        <RefreshCw aria-hidden="true" className="h-4 w-4" />
        Reintentar
      </button>
    )}
  </div>
);

export const EmptyState: React.FC<{
  icon: LucideIcon;
  title: string;
  description: string;
  children?: React.ReactNode;
  tone?: 'primary' | 'secondary' | 'tertiary';
}> = ({ icon: Icon, title, description, children, tone = 'primary' }) => {
  const iconTone =
    tone === 'secondary' ? 'bg-secondary/10 text-secondary' : tone === 'tertiary' ? 'bg-tertiary/10 text-tertiary' : 'bg-primary/10 text-primary-fixed-dim';
  return (
    <div className="panel-soft flex flex-col items-center rounded-2xl px-6 py-12 text-center">
      <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${iconTone}`}>
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <h2 className="mt-4 text-balance font-headline text-lg font-semibold text-white">{title}</h2>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-on-surface-variant">{description}</p>
      {children && <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row">{children}</div>}
    </div>
  );
};

export const InfoNotice: React.FC<{
  title?: string;
  children: React.ReactNode;
  tone?: 'info' | 'warning' | 'neutral';
  id?: string;
}> = ({ title, children, tone = 'info', id }) => {
  const styles =
    tone === 'warning'
      ? 'border-tertiary/30 bg-tertiary/[0.07] text-tertiary'
      : tone === 'neutral'
        ? 'border-white/10 bg-white/[0.04] text-on-surface-variant'
        : 'border-primary/25 bg-primary/[0.06] text-primary-fixed-dim';
  return (
    <div id={id} className={`rounded-2xl border px-4 py-3.5 text-sm leading-relaxed ${styles}`}>
      {title && <p className="font-semibold text-white">{title}</p>}
      <div className={title ? 'mt-1 text-on-surface-variant' : 'text-on-surface-variant'}>{children}</div>
    </div>
  );
};

export const ProgressBar: React.FC<{ value: number; label: string; tone?: 'primary' | 'secondary' | 'tertiary' }> = ({
  value,
  label,
  tone = 'secondary',
}) => {
  const clamped = Math.min(100, Math.max(0, value));
  const barClass = tone === 'primary' ? 'bg-primary' : tone === 'tertiary' ? 'bg-tertiary' : 'bg-secondary';
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-label={label}
      className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-highest"
    >
      <div
        className={`h-full rounded-full ${barClass} transition-[width] duration-700 ease-out`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
