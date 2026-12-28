import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const TOAST_EVENT = 'salbeau-admin-toast';

export function notifyAdminToast(message, type = 'info') {
  const text = String(message ?? '').trim();
  if (!text) return;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message: text, type } }));
  }
}

export function installNonBlockingAdminAlert() {
  if (typeof window === 'undefined' || window.__salbeauToastAlertInstalled) return;
  window.__salbeauToastAlertInstalled = true;
  window.alert = (msg) => {
    const text = String(msg ?? '').trim();
    const isErr = /error|failed|invalid|denied|cannot|required|missing|duplicate/i.test(text);
    const isSuccess = /success|saved|downloaded|updated|completed/i.test(text) && !isErr;
    notifyAdminToast(text, isErr ? 'error' : isSuccess ? 'success' : 'info');
  };
}

export default function AdminToastViewport() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const handler = (e) => {
      const { message, type } = e.detail || {};
      if (!message) return;
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type: type || 'info' }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    };
    window.addEventListener(TOAST_EVENT, handler);
    return () => window.removeEventListener(TOAST_EVENT, handler);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3 sm:px-0">
      {toasts.map((t) => {
        const isErr = t.type === 'error';
        const isSuccess = t.type === 'success';
        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-2xl border shadow-xl backdrop-blur-md text-xs font-bold animate-fade-in ${
              isErr
                ? 'bg-rose-50/95 border-rose-200 text-rose-900'
                : isSuccess
                  ? 'bg-emerald-50/95 border-emerald-200 text-emerald-900'
                  : 'bg-white/95 border-pink-200 text-gray-900'
            }`}
          >
            {isErr ? (
              <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
            ) : isSuccess ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Info size={16} className="text-[#D81B60] shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="p-0.5 rounded-lg hover:bg-black/5 text-gray-400 hover:text-gray-700 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
