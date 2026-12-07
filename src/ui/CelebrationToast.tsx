import { useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';

export interface CelebrationToastData {
  id: number;
  title: string;
  detail?: string;
}

export interface CelebrationToastProps {
  toast: CelebrationToastData | null;
  onDismiss: () => void;
  durationMs?: number;
}

export function CelebrationToast({
  toast,
  onDismiss,
  durationMs = 4500
}: CelebrationToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  return (
    <div className="celebration-toast-wrap" role="status" aria-live="polite" aria-atomic="true">
      <div key={toast.id} className="celebration-toast">
        <span className="celebration-toast-icon" aria-hidden="true">
          <Sparkles size={15} />
        </span>
        <div className="celebration-toast-copy">
          <div className="celebration-toast-title">{toast.title}</div>
          {toast.detail && <div className="celebration-toast-detail">{toast.detail}</div>}
        </div>
        <button
          type="button"
          className="celebration-toast-close"
          aria-label="Dismiss celebration notice"
          onClick={onDismiss}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
