import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useUiText } from '../UiLocale';

export interface ToastProps {
  message: string;
  description?: string;
  type?: 'success' | 'emergency' | 'info' | 'warning';
  onDismiss?: () => void;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export const Toast: React.FC<ToastProps> = ({
  message,
  description,
  type = 'success',
  onDismiss,
  actionText,
  onAction,
  className = '',
}) => {
  const text = useUiText();
  const typeConfig = {
    success: {
      icon: <CheckCircle2 className="w-5 h-5 text-accent" />,
      border: 'border-stroke-active',
      bg: 'bg-app-card',
    },
    emergency: {
      icon: <AlertCircle className="w-5 h-5 text-emergency-500" />,
      border: 'border-emergency-600',
      bg: 'bg-app-card',
    },
    warning: {
      icon: <AlertTriangle className="w-5 h-5 text-warning" />,
      border: 'border-warning-line',
      bg: 'bg-app-card',
    },
    info: {
      icon: <Info className="w-5 h-5 text-content-primary" />,
      border: 'border-stroke-active',
      bg: 'bg-app-card',
    },
  }[type];

  return (
    <div
      role="status"
      className={`inline-flex items-center gap-3 p-3.5 sm:p-4 rounded-lg shadow-3 border-l-4 ${typeConfig.border} ${typeConfig.bg} border border-stroke-subtle min-w-[300px] max-w-md ${className}`}
    >
      <div className="shrink-0">{typeConfig.icon}</div>

      <div className="flex flex-col text-left flex-1 min-w-0">
        <span className="text-sm font-semibold text-content-primary">{message}</span>
        {description && <span className="text-xs text-content-secondary mt-0.5">{description}</span>}
      </div>

      {actionText && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-[48px] text-sm font-bold text-accent hover:underline px-2 cursor-pointer"
        >
          {actionText}
        </button>
      )}

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="-my-2 -mr-2 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-content-secondary hover:text-content-primary hover:bg-app-elevated"
          aria-label={text('বন্ধ করুন', 'Close')}
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
