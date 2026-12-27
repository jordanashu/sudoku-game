import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  Trophy,
} from 'lucide-react';
import { AnimeMascot } from '../components/AnimeMascot.tsx';
import { MotionReveal, WinnerCelebration } from '../components/GameMotion.tsx';
import { AnimatedNumber } from '../components/MagicUi.tsx';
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
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <div className="gaming-loader-ring" aria-hidden="true" />
        <p className="text-sm font-bold text-slate-600 dark:text-indigo-200/80">
          Loading final podium...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="gaming-card-strong p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Results Unavailable
          </h1>
          <p className="text-sm font-bold text-rose-600 dark:text-rose-300">
            {error || 'No results found for this room.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="gaming-btn-primary px-5 py-2.5 rounded-xl text-sm"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  const { room, results, totalParticipants, completedCount, incompleteCount } = data;

  return (
    <MotionReveal className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <WinnerCelebration active={room.endedReason === 'first_completion' && Boolean(room.winnerName)} />

      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-indigo-200/80 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-bold text-violet-600 dark:text-sky-300">
            <span className="font-mono">Room {room.roomCode}</span>
            {room.className && (
              <>
                <span aria-hidden="true">•</span>
                <span>{room.className}</span>
              </>
            )}
            <span aria-hidden="true">•</span>
            <span>{capitalize(room.difficulty)}</span>
            <span aria-hidden="true">•</span>
            <span>{formatDuration(room.durationSeconds)}</span>
          </div>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
            {room.gameTitle}
          </h1>
          {room.endedReason === 'first_completion' && room.winnerName && (
            <p className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-300">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Ended automatically when {room.winnerName} completed the puzzle first.</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="gaming-btn-secondary px-4 py-2 rounded-xl text-sm whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Link Copied' : 'Share Results Link'}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadPdfReport(room, results)}
            className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadExcelReport(room, results)}
            className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCsvReport(room, results)}
            className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Statistics + Mascot */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-4">
          <AnimeMascot
            mood="victory"
            size="sm"
            compact
            message={room.winnerName ? `Cheers to ${room.winnerName}!` : 'Great job, everyone!'}
            className="h-full"
          />
        </div>
        <div className="md:col-span-8 grid grid-cols-3 gap-4">
          <div className="gaming-card p-5 gaming-card-hover">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
              Total Players
            </div>
            <div className="mt-1.5 font-mono text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              <AnimatedNumber value={totalParticipants} />
            </div>
          </div>
          <div className="gaming-card p-5 gaming-card-hover">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
              Completed
            </div>
            <div className="mt-1.5 font-mono text-3xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-300">
              <AnimatedNumber value={completedCount} />
            </div>
          </div>
          <div className="gaming-card p-5 gaming-card-hover">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
              Incomplete
            </div>
            <div className="mt-1.5 font-mono text-3xl font-extrabold tabular-nums text-amber-600 dark:text-amber-300">
              <AnimatedNumber value={incompleteCount} />
            </div>
          </div>
        </div>
      </div>

      <PodiumView results={results} />
    </MotionReveal>
  );
}
