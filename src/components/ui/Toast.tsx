import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

type Listener = (items: ToastItem[]) => void;

let nextId = 1;
let items: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  const snapshot = [...items];
  listeners.forEach((fn) => fn(snapshot));
}

export function showToast(message: string, kind: ToastKind = 'info', durationMs = 3800) {
  const id = nextId++;
  items = [...items, { id, message, kind }];
  emit();
  if (durationMs > 0) {
    window.setTimeout(() => {
      dismissToast(id);
    }, durationMs);
  }
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export const ToastHost: React.FC = () => {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  if (!list.length) return null;

  return (
    <div className="rs-toast-stack" role="status" aria-live="polite">
      {list.map((t) => {
        const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? AlertCircle : Info;
        const iconColor = t.kind === 'success' ? '#10B981' : t.kind === 'error' ? '#DC4A3D' : '#00A7F2';
        return (
          <div key={t.id} className={`rs-toast is-${t.kind}`}>
            <Icon size={18} color={iconColor} style={{ flexShrink: 0 }} />
            <span>{t.message}</span>
            <button
              type="button"
              className="rs-toast__close"
              onClick={() => dismissToast(t.id)}
              aria-label="بستن پیام"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
