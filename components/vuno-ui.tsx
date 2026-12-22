'use client';

import {useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode} from 'react';
import {Search, X} from 'lucide-react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'filled' | 'outline' | 'ghost';
  destructive?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = 'outline',
  destructive = false,
  icon,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const tone = destructive ? 'danger' : variant === 'filled' ? 'primary' : variant === 'ghost' ? 'quiet' : 'secondary';
  return (
    <button type={type} className={`vuno-button ${tone} ${className}`.trim()} {...props}>
      {icon}
      {children}
    </button>
  );
}

type SearchFieldProps = {
  'aria-label'?: string;
  placeholder?: string;
  value: string;
  onValueChange: (value: string) => void;
};

export function SearchField({value, onValueChange, ...props}: SearchFieldProps) {
  return (
    <label className="search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={event => onValueChange(event.target.value)}
        {...props}
      />
    </label>
  );
}

type Segment = {value: string; label: string};
type SegmentedControlProps = {
  items: Segment[];
  value: string;
  onValueChange: (value: string) => void;
  'aria-label'?: string;
};

export function SegmentedControl({items, value, onValueChange, ...props}: SegmentedControlProps) {
  return (
    <div className="segmented-control" role="group" {...props}>
      {items.map(item => (
        <button
          key={item.value}
          type="button"
          className={value === item.value ? 'selected' : ''}
          aria-pressed={value === item.value}
          onClick={() => onValueChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

type ModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  children: ReactNode;
};

export function Modal({open, onOpenChange, title, children}: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = window.requestAnimationFrame(() => dialogRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        onKeyDown={event => {
          if (event.key !== 'Tab') return;
          const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          );
          if (!focusable?.length) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="dialog-title">
          {title ? <h2 id={titleId}>{title}</h2> : <span />}
          <button type="button" className="modal-close" aria-label="بستن پنجره" onClick={() => onOpenChange(false)}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

type ProgressProps = {
  value?: number;
  max?: number;
  'aria-label'?: string;
};

export function Progress({value, max = 100, ...props}: ProgressProps) {
  return <progress className="vuno-progress" value={value} max={max} {...props} />;
}
