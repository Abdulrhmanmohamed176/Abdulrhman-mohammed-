import React from 'react';
import { X, AlertTriangle, CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
      <div>
        <h1 className="text-xl font-bold text-slate-950 tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
  title,
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1557b0] hover:bg-[#0f3f82] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557b0]/40 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
  title,
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40 ${className}`}
    >
      {children}
    </button>
  );
}

export function SuccessButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#15803d] hover:bg-[#166534] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function FormField({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-semibold text-slate-800">
        {label}
        {required && <span className="text-red-600 mr-1">*</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full px-3 py-2 text-sm bg-white text-slate-950 border border-slate-300 rounded-md focus:outline-none focus:border-[#1557b0] focus:ring-1 focus:ring-[#1557b0] transition-colors placeholder:text-slate-400';

export function Modal({
  open,
  onClose,
  title,
  size = 'lg',
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  if (!open) return null;
  const maxWidthMap = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    '2xl': 'max-w-6xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 no-print"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthMap[size]} max-h-[92vh] flex flex-col bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-base font-bold text-slate-950">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50/70">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialogHost() {
  const { confirmDialog, closeConfirm } = useMimar();
  if (!confirmDialog) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 no-print">
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden">
        <div className="p-5 flex items-start gap-3">
          <div
            className={`p-2 rounded-md shrink-0 ${
              confirmDialog.variant === 'danger' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-[#1557b0]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-950">{confirmDialog.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{confirmDialog.message}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-200">
          <SecondaryButton onClick={closeConfirm}>
            {confirmDialog.cancelLabel || 'إلغاء'}
          </SecondaryButton>
          {confirmDialog.variant === 'danger' ? (
            <DangerButton
              onClick={() => {
                confirmDialog.onConfirm();
                closeConfirm();
              }}
            >
              {confirmDialog.confirmLabel || 'تأكيد'}
            </DangerButton>
          ) : (
            <PrimaryButton
              onClick={() => {
                confirmDialog.onConfirm();
                closeConfirm();
              }}
            >
              {confirmDialog.confirmLabel || 'تأكيد'}
            </PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useMimar();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[80] flex flex-col gap-2 max-w-sm no-print">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803d] shrink-0" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#1557b0] shrink-0" />
          );

        const borderClass =
          t.type === 'success'
            ? 'border-green-200 bg-white'
            : t.type === 'error'
              ? 'border-red-200 bg-white'
              : t.type === 'warning'
                ? 'border-amber-200 bg-white'
                : 'border-slate-200 bg-white';

        return (
          <div
            key={t.id}
            className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-md border shadow-lg text-sm text-slate-900 ${borderClass}`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 leading-snug">{t.message}</div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="إخفاء الإشعار"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ProgressBar({
  value,
  planned,
  height = 'h-2',
}: {
  value: number;
  planned?: number;
  height?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value || 0));
  const fillClass = clamped >= 100 ? 'bg-[#15803d]' : 'bg-[#1557b0]';
  return (
    <div className={`relative w-full ${height} bg-slate-100 rounded-sm overflow-hidden`}>
      <div className={`h-full ${fillClass} transition-all duration-200`} style={{ width: `${clamped}%` }} />
      {planned !== undefined && planned > 0 && planned <= 100 && (
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-slate-900/70"
          style={{ right: `${Math.min(100, Math.max(0, planned))}%` }}
          title={`المخطط: ${planned}%`}
        />
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-slate-300 rounded-lg bg-slate-50/40">
      <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[#1557b0] mb-4">
        {icon}
      </div>
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 max-w-md leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatusText({
  label,
  tone = 'slate',
}: {
  label: string;
  tone?: 'blue' | 'green' | 'red' | 'amber' | 'slate';
}) {
  const map = {
    blue: 'text-[#1557b0]',
    green: 'text-[#15803d]',
    red: 'text-red-700',
    amber: 'text-amber-700',
    slate: 'text-slate-600',
  };
  return <span className={`text-xs font-semibold ${map[tone]}`}>{label}</span>;
}

export function StatCell({
  label,
  value,
  subtext,
  tone = 'slate',
  onClick,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'slate' | 'blue' | 'green' | 'red' | 'amber';
  onClick?: () => void;
}) {
  const valTone = {
    slate: 'text-slate-950',
    blue: 'text-[#1557b0]',
    green: 'text-[#15803d]',
    red: 'text-red-700',
    amber: 'text-amber-700',
  };

  const Component = onClick ? 'button' : 'div';
  return (
    <Component
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-right p-4 bg-white border border-slate-200 rounded-md transition-colors ${
        onClick ? 'cursor-pointer hover:border-[#1557b0] hover:bg-blue-50/20' : ''
      }`}
    >
      <div className="text-xs font-medium text-slate-600">{label}</div>
      <div className={`mt-1.5 text-2xl font-bold tabular-nums leading-none ${valTone[tone]}`}>
        {value}
      </div>
      {subtext && <div className="mt-2 text-[11px] text-slate-500">{subtext}</div>}
    </Component>
  );
}
