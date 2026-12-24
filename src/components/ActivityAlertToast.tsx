import { AlertTriangle, Bell, X } from 'lucide-react';
import { formatActivityType, type ActivityEventRecord } from '../lib/activity.ts';

export interface ActivityAlertItem {
  id: string;
  event: ActivityEventRecord;
}

interface ActivityAlertToastProps {
  alerts: ActivityAlertItem[];
  onDismiss: (id: string) => void;
  onInspectStudent: (participantId: number) => void;
}

export function ActivityAlertToast({
  alerts,
  onDismiss,
  onInspectStudent,
}: ActivityAlertToastProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      data-testid="teacher-activity-alerts"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-[min(340px,calc(100vw-2rem))]"
    >
      {alerts.slice(0, 4).map((alert) => {
        const label = formatActivityType(alert.event.eventType);
        const isHigh =
          alert.event.eventType === 'tab_switch' ||
          alert.event.eventType === 'fullscreen_exit';
        return (
          <div
            key={alert.id}
            role="status"
            className={`gaming-card-strong p-3.5 flex items-start gap-3 border shadow-xl ${
              isHigh
                ? 'border-rose-400/60 dark:border-rose-400/50'
                : 'border-amber-400/60 dark:border-amber-400/50'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isHigh
                  ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                  : 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
              }`}
            >
              {isHigh ? <AlertTriangle className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </div>
            <button
              type="button"
              onClick={() => {
                onInspectStudent(alert.event.participantId);
                onDismiss(alert.id);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                {alert.event.studentName} · {label}
              </div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-indigo-200/80 mt-0.5 truncate">
                {alert.event.details || 'Click to inspect activity timeline'}
              </div>
            </button>
            <button
              type="button"
              aria-label="Dismiss alert"
              onClick={() => onDismiss(alert.id)}
              className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-indigo-200/60 dark:hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
