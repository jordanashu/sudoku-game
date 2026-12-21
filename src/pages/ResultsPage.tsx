import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
} from 'lucide-react';
import { PodiumView } from '../components/PodiumView.tsx';
import { capitalize, formatDuration, resolveShareableOrigin } from '../lib/format.ts';
import {
  downloadCsvReport,
  downloadExcelReport,
  downloadPdfReport,
} from '../lib/reports.ts';
import type { ResultsRoomPayload } from '../lib/types.ts';

interface ResultsPageProps {
  roomCode: string;
  onNavigate: (path: string) => void;
}

export function ResultsPage({ roomCode, onNavigate }: ResultsPageProps) {
  const [data, setData] = useState<ResultsRoomPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/rooms/${roomCode}/results`)
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || 'Could not load results.');
        } else {
          setData(json as ResultsRoomPayload);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Network error while loading leaderboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  async function handleCopyShareLink() {
    const shareUrl = `${resolveShareableOrigin(window.location.origin)}/results/${roomCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Results Unavailable
        </h1>
        <p className="text-sm text-rose-600 dark:text-rose-400">
          {error || 'No results found for this room.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          Return Home
        </button>
      </div>
    );
  }

  const { room, results, totalParticipants, completedCount, incompleteCount } = data;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
            <span>Room {room.roomCode}</span>
            {room.className && (
              <>
                <span aria-hidden="true">·</span>
                <span>{room.className}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{capitalize(room.difficulty)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(room.durationSeconds)}</span>
          </div>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-100">
            {room.gameTitle}
          </h1>
          {room.endedReason === 'first_completion' && room.winnerName && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-300 font-medium">
              Ended automatically when {room.winnerName} completed the puzzle first.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Link Copied' : 'Share Results Link'}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadPdfReport(room, results)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadExcelReport(room, results)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCsvReport(room, results)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-sm text-slate-500 dark:text-slate-400">Total Participants</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {totalParticipants}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-sm text-slate-500 dark:text-slate-400">Completed Games</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {completedCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-sm text-slate-500 dark:text-slate-400">Incomplete</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {incompleteCount}
          </div>
        </div>
      </div>

      <PodiumView results={results} />
    </div>
  );
}
