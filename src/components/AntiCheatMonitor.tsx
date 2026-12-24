import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  formatActivityDurationMs,
  formatActivityType,
  formatReviewStatusLabel,
  type ActivityReviewStatus,
  type ActivitySeverity,
  type ParticipantActivitySummary,
} from '../lib/activity.ts';
import { capitalize } from '../lib/format.ts';
import {
  downloadAntiCheatExcelReport,
  downloadAntiCheatPdfReport,
} from '../lib/reports.ts';
import type { PublicRoomSummary } from '../lib/types.ts';

interface AntiCheatMonitorProps {
  room: PublicRoomSummary;
  summaries: ParticipantActivitySummary[];
  teacherToken: string;
  selectedParticipantId: number | null;
  onSelectParticipantId: (id: number | null) => void;
  onReviewUpdated: (summary: ParticipantActivitySummary) => void;
}

function severityDotClass(severity: ActivitySeverity): string {
  if (severity === 'review') return 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.75)]';
  if (severity === 'minor') return 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]';
  return 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]';
}

function severityTextClass(severity: ActivitySeverity): string {
  if (severity === 'review') return 'text-rose-600 dark:text-rose-300';
  if (severity === 'minor') return 'text-amber-600 dark:text-amber-300';
  return 'text-emerald-600 dark:text-emerald-300';
}

function formatTimeShort(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function AntiCheatMonitor({
  room,
  summaries,
  teacherToken,
  selectedParticipantId,
  onSelectParticipantId,
  onReviewUpdated,
}: AntiCheatMonitorProps) {
  const [updatingReview, setUpdatingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const selected =
    selectedParticipantId !== null
      ? summaries.find((s) => s.participantId === selectedParticipantId) ?? null
      : null;

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSelectParticipantId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, onSelectParticipantId]);

  const normalCount = summaries.filter((s) => s.severity === 'normal').length;
  const minorCount = summaries.filter((s) => s.severity === 'minor').length;
  const reviewCount = summaries.filter((s) => s.severity === 'review').length;
  const inFullscreenCount = summaries.filter((s) => s.inFullscreen).length;

  const sorted = summaries.slice().sort((a, b) => {
    if (b.totalSuspiciousCount !== a.totalSuspiciousCount) {
      return b.totalSuspiciousCount - a.totalSuspiciousCount;
    }
    return a.studentName.localeCompare(b.studentName);
  });

  async function handleReviewChange(participantId: number, nextStatus: ActivityReviewStatus) {
    setUpdatingReview(true);
    setReviewError('');
    try {
      const res = await fetch(
        `/api/rooms/${room.roomCode}/activity/${participantId}/review`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${teacherToken}`,
          },
          body: JSON.stringify({ reviewStatus: nextStatus }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Could not update review status.');
        return;
      }
      if (data.summary) {
        onReviewUpdated(data.summary as ParticipantActivitySummary);
      }
    } catch {
      setReviewError('Network error while saving review status.');
    } finally {
      setUpdatingReview(false);
    }
  }

  return (
    <section
      data-testid="anti-cheat-monitor"
      className="gaming-card overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-indigo-200/70 dark:border-white/[0.10] flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-violet-600 dark:text-sky-300 shrink-0" />
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Anti-Cheating Monitor
            </h2>
          </div>
          <p className="text-xs font-medium text-slate-500 dark:text-indigo-200/70 mt-0.5">
            Live student activity indicators for teacher review only — click any student for timestamps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadAntiCheatPdfReport(room, sorted)}
            className="gaming-btn-secondary px-3 py-2 rounded-xl text-xs whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Activity PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadAntiCheatExcelReport(room, sorted)}
            className="gaming-btn-secondary px-3 py-2 rounded-xl text-xs whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Activity Excel</span>
          </button>
        </div>
      </div>

      {/* Color-Coded Summary Row */}
      <div className="px-6 py-3 border-b border-indigo-200/60 dark:border-white/[0.08] bg-indigo-50/40 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Normal: <span className="font-mono tabular-nums">{normalCount}</span>
          </span>
          <span className="inline-flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" aria-hidden="true" />
            Minor: <span className="font-mono tabular-nums">{minorCount}</span>
          </span>
          <span className="inline-flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" aria-hidden="true" />
            Review: <span className="font-mono tabular-nums">{reviewCount}</span>
          </span>
          {room.fullscreenMode && (
            <span
              data-testid="monitor-fullscreen-count"
              className="inline-flex items-center gap-2 text-indigo-700 dark:text-sky-300"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" aria-hidden="true" />
              In Fullscreen:{' '}
              <span className="font-mono tabular-nums">
                {inFullscreenCount}/{summaries.length}
              </span>
            </span>
          )}
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-indigo-200/65">
          Active checks:{' '}
          {[
            room.monitorRightClick && 'Right-Click',
            room.monitorTabSwitch && 'Tab Switch',
            room.monitorWindowFocus && 'Focus',
            room.monitorWindowResize && 'Resize',
            room.fullscreenMode && 'Fullscreen',
          ]
            .filter(Boolean)
            .join(', ') || 'None'}
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="p-10 text-center">
          <ShieldCheck className="w-8 h-8 mx-auto text-emerald-500/70 mb-2" />
          <p className="font-display font-bold text-slate-800 dark:text-white">
            No participants to monitor yet
          </p>
          <p className="text-xs font-medium text-slate-500 dark:text-indigo-200/70 mt-1">
            Activity events will appear here in real time once students join and start playing.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-indigo-200/70 dark:border-white/[0.10] text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-indigo-200/70 bg-indigo-50/50 dark:bg-white/[0.03]">
                <th className="py-3 px-5">Student</th>
                <th className="py-3 px-3">Room / Status</th>
                <th className="py-3 px-3">Latest Activity</th>
                <th className="py-3 px-2.5 text-center">Right Click</th>
                <th className="py-3 px-2.5 text-center">Tab Switch</th>
                <th className="py-3 px-2.5 text-center">Focus Lost</th>
                <th className="py-3 px-2.5 text-center">Resize</th>
                <th className="py-3 px-2.5 text-center">Fullscreen</th>
                <th className="py-3 px-3 text-center">Count</th>
                <th className="py-3 px-3">Last Seen</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-100/80 dark:divide-white/[0.06] text-xs sm:text-sm">
              {sorted.map((row) => (
                <tr
                  key={row.participantId}
                  className="hover:bg-indigo-50/70 dark:hover:bg-violet-500/[0.08] transition-colors"
                >
                  <td className="py-3 px-5">
                    <button
                      type="button"
                      onClick={() => onSelectParticipantId(row.participantId)}
                      className="text-left group"
                    >
                      <span className="font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-sky-300 underline decoration-indigo-300/60 dark:decoration-white/25 underline-offset-2 transition-colors">
                        {row.studentName}
                      </span>
                      {row.className && (
                        <span className="block text-[11px] font-medium text-slate-500 dark:text-indigo-200/65">
                          {row.className}
                        </span>
                      )}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-xs whitespace-nowrap">
                    <span className="font-mono font-bold text-slate-700 dark:text-indigo-100">
                      {row.roomCode}
                    </span>
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-indigo-200/65">
                      {capitalize(row.participantStatus)}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-700 dark:text-indigo-100 whitespace-nowrap">
                    {row.lastActivityLabel}
                  </td>
                  <td className="py-3 px-2.5 text-center font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                    {row.rightClickCount}
                  </td>
                  <td className="py-3 px-2.5 text-center font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                    {row.tabSwitchCount}
                  </td>
                  <td className="py-3 px-2.5 text-center font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                    {row.focusLostCount}
                  </td>
                  <td className="py-3 px-2.5 text-center font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                    {row.windowResizeCount}
                  </td>
                  <td className="py-3 px-2.5 text-center whitespace-nowrap">
                    <div className="font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                      {row.fullscreenExitCount}
                    </div>
                    {room.fullscreenMode && (
                      <div
                        className={`inline-flex items-center gap-1 text-[10px] font-bold mt-0.5 ${
                          row.inFullscreen
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-slate-500 dark:text-indigo-200/60'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            row.inFullscreen ? 'bg-emerald-400' : 'bg-slate-400 dark:bg-indigo-300/40'
                          }`}
                          aria-hidden="true"
                        />
                        {row.inFullscreen ? 'In FS' : 'Not FS'}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center font-mono font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {row.totalSuspiciousCount}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 dark:text-indigo-200/75 whitespace-nowrap">
                    {formatTimeShort(row.lastActivityAt)}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 font-extrabold text-xs ${severityTextClass(row.severity)}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${severityDotClass(row.severity)}`}
                        aria-hidden="true"
                      />
                      {formatReviewStatusLabel(row.severity, row.reviewStatus)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Fairness & Privacy Footer */}
      <div className="px-6 py-3 border-t border-indigo-200/60 dark:border-white/[0.08] bg-indigo-50/30 dark:bg-white/[0.02] text-[11px] font-medium text-slate-500 dark:text-indigo-200/65">
        Browser events can occur from notifications, accessibility tools, or connectivity hiccups. Treat logged events as indicators for teacher review, never proof of cheating.
      </div>

      {/* Student Activity History Modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Activity history for ${selected.studentName}`}
          data-testid="student-activity-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          onClick={() => onSelectParticipantId(null)}
        >
          <div
            className="gaming-card-strong w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-indigo-200/70 dark:border-white/[0.10] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  {selected.studentName}
                </h3>
                <p className="text-xs font-medium text-slate-500 dark:text-indigo-200/70">
                  Room {selected.roomCode} · {selected.totalSuspiciousCount}{' '}
                  {selected.totalSuspiciousCount === 1 ? 'event logged' : 'events logged'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close activity history"
                onClick={() => onSelectParticipantId(null)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-indigo-200/70 dark:hover:text-white hover:bg-indigo-100/60 dark:hover:bg-white/[0.08] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Review Status Control */}
            <div className="px-6 py-3.5 border-b border-indigo-200/60 dark:border-white/[0.08] bg-indigo-50/40 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-700 dark:text-indigo-100">
                Teacher Review Status
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['auto', 'normal', 'review', 'cleared'] as ActivityReviewStatus[]).map(
                  (status) => {
                    const active = selected.reviewStatus === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        disabled={updatingReview}
                        onClick={() => void handleReviewChange(selected.participantId, status)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          active
                            ? 'border-transparent bg-gradient-to-r from-violet-600 to-sky-500 text-white'
                            : 'border-indigo-200 dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-indigo-100 hover:border-violet-400/60'
                        }`}
                      >
                        {capitalize(status)}
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            {reviewError && (
              <div className="px-6 py-2 text-xs font-bold text-rose-600 dark:text-rose-300 bg-rose-500/10">
                {reviewError}
              </div>
            )}

            {/* Event Timeline */}
            <div className="p-6 overflow-y-auto space-y-3 flex-1">
              {selected.events.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
                  <p className="font-display font-bold text-slate-800 dark:text-white">
                    No suspicious events recorded
                  </p>
                  <p className="text-xs font-medium text-slate-500 dark:text-indigo-200/70">
                    This participant has remained on the Sudoku game interface with no flagged events.
                  </p>
                </div>
              ) : (
                selected.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-indigo-200/60 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03] px-4 py-3 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatActivityType(ev.eventType)}
                      </div>
                      {ev.details && (
                        <div className="text-xs font-medium text-slate-600 dark:text-indigo-200/75 mt-0.5">
                          {ev.details}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-violet-700 dark:text-sky-300">
                        <Clock className="w-3 h-3" />
                        {formatTimeShort(ev.createdAt)}
                      </div>
                      {ev.durationMs !== null && ev.durationMs > 0 && (
                        <div className="text-[11px] font-mono font-semibold text-slate-500 dark:text-indigo-200/65">
                          Duration: {formatActivityDurationMs(ev.durationMs)}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
