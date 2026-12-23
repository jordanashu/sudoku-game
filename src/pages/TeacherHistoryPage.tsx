import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { MotionReveal } from '../components/GameMotion.tsx';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { capitalize, formatDuration } from '../lib/format.ts';
import {
  downloadCsvReport,
  downloadExcelReport,
  downloadPdfReport,
} from '../lib/reports.ts';
import type { ResultsRoomPayload, TeacherHistoryItem } from '../lib/types.ts';

interface TeacherHistoryPageProps {
  onNavigate: (path: string) => void;
}

type TabKey = 'overview' | 'active' | 'history';

function formatCompetitionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name || email || 'T').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function TeacherHistoryPage({ onNavigate }: TeacherHistoryPageProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [rooms, setRooms] = useState<TeacherHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('history');
  const [downloadMenuCode, setDownloadMenuCode] = useState<string | null>(null);
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeacherHistoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ message: string; undoCode?: string } | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setRooms([]);
      return;
    }
    setLoading(true);
    setError('');
    authFetch('/api/teacher/history')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) setError(data.error || 'Could not load room history.');
        else setRooms(data.rooms ?? []);
      })
      .catch(() => setError('Could not load saved classroom history.'))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 6500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const activeRooms = useMemo(
    () => rooms.filter((r) => r.gameStatus === 'waiting' || r.gameStatus === 'active' || r.gameStatus === 'paused'),
    [rooms],
  );
  const completedRooms = useMemo(
    () => rooms.filter((r) => r.gameStatus === 'ended' || r.gameStatus === 'closed'),
    [rooms],
  );
  const totalStudentsServed = useMemo(
    () => rooms.reduce((sum, r) => sum + r.totalParticipants, 0),
    [rooms],
  );

  const visibleRooms =
    activeTab === 'active'
      ? activeRooms
      : activeTab === 'history'
        ? completedRooms
        : rooms;

  async function handleSignIn() {
    setError('');
    try {
      await signInWithGoogle();
    } catch {
      setError('Sign-in was cancelled or blocked. You can still create rooms without signing in.');
    }
  }

  async function handleDownload(roomCode: string, format: 'pdf' | 'xlsx' | 'csv') {
    setDownloadingCode(roomCode);
    setDownloadMenuCode(null);
    setError('');
    try {
      const res = await fetch(`/api/rooms/${roomCode}/results`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not fetch report data.');
        return;
      }
      const payload = data as ResultsRoomPayload;
      if (format === 'pdf') downloadPdfReport(payload.room, payload.results);
      else if (format === 'xlsx') downloadExcelReport(payload.room, payload.results);
      else downloadCsvReport(payload.room, payload.results);
      setToast({ message: `Downloaded ${format.toUpperCase()} report for room ${roomCode}.` });
    } catch {
      setError('Network error while preparing report.');
    } finally {
      setDownloadingCode(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      const res = await authFetch(`/api/teacher/history/${deleteTarget.roomCode}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not delete classroom game history.');
        return;
      }
      const removed = deleteTarget;
      setRooms((prev) => prev.filter((r) => r.roomCode !== removed.roomCode));
      setDeleteTarget(null);
      setToast({
        message: `Deleted "${removed.gameTitle}" (${removed.roomCode}) from classroom history.`,
        undoCode: removed.roomCode,
      });
    } catch {
      setError('Network error while deleting classroom game history.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleUndoDelete(roomCode: string) {
    setError('');
    try {
      const res = await authFetch(`/api/teacher/history/${roomCode}/restore`, {
        method: 'POST',
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Could not restore classroom game history.');
        return;
      }
      const listRes = await authFetch('/api/teacher/history');
      if (listRes.ok) {
        const data = await listRes.json();
        setRooms(data.rooms ?? []);
      }
      setToast({ message: `Restored room ${roomCode} to classroom history.` });
    } catch {
      setError('Network error while restoring room history.');
    }
  }

  return (
    <MotionReveal className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-indigo-200/80 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        {user && (
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="gaming-btn-primary px-5 py-2.5 rounded-xl text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Room</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-700 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm font-bold text-emerald-900 dark:text-emerald-200 backdrop-blur-md"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 dark:text-emerald-300" />
            <span>{toast.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {toast.undoCode && (
              <button
                type="button"
                onClick={() => void handleUndoDelete(toast.undoCode!)}
                className="gaming-btn-emerald px-3 py-1.5 rounded-lg text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo Delete</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
              className="p-1 text-emerald-700 dark:text-emerald-300 hover:opacity-75"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {!authReady ? (
        <div className="py-20 flex justify-center">
          <div className="gaming-loader-ring" aria-hidden="true" />
        </div>
      ) : !user ? (
        <div className="max-w-2xl mx-auto gaming-card-strong p-8 sm:p-12 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-[0_12px_32px_-8px_rgba(99,102,241,0.75)]">
            <LayoutDashboard className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              Teacher Profile &amp;{' '}
              <span className="gaming-glow-text">Classroom History</span>
            </h1>
            <p className="mt-3 text-sm sm:text-base font-medium text-slate-600 dark:text-indigo-100/80 max-w-lg mx-auto leading-relaxed">
              Sign in with Google to manage your private teacher dashboard, view active and completed competitions, download reports, and manage classroom game history. Students never need an account to join.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="gaming-btn-primary px-6 py-3.5 rounded-2xl text-sm sm:text-base"
            >
              Sign in as Teacher with Google
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="gaming-btn-secondary px-6 py-3.5 rounded-2xl text-sm sm:text-base"
            >
              Quick Room Without Login
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Teacher Profile & Navigation Sidebar */}
          <aside className="lg:col-span-3 space-y-4">
            <div className="gaming-card-strong p-6 space-y-5">
              <div className="flex items-center gap-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Teacher profile avatar'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-violet-400/60 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-violet-600 to-sky-500 text-white font-display font-extrabold flex items-center justify-center shrink-0 shadow-lg">
                    {getInitials(user.displayName, user.email)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {user.displayName || 'Classroom Teacher'}
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-indigo-200/70 truncate">
                    {user.email}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/create')}
                className="gaming-btn-primary w-full px-4 py-2.5 rounded-xl text-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Room</span>
              </button>

              <nav aria-label="Teacher dashboard navigation" className="space-y-1.5 pt-2 border-t border-indigo-200/70 dark:border-white/[0.10]">
                {[
                  { key: 'overview' as const, label: 'All Rooms', count: rooms.length, icon: LayoutDashboard },
                  { key: 'active' as const, label: 'Active & Waiting', count: activeRooms.length, icon: Clock },
                  { key: 'history' as const, label: 'Classroom History', count: completedRooms.length, icon: History },
                ].map(({ key, label, count, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                      activeTab === key
                        ? 'bg-gradient-to-r from-violet-600/18 to-sky-500/18 text-violet-800 dark:text-white border border-violet-400/40'
                        : 'text-slate-600 dark:text-indigo-200/75 hover:bg-indigo-50 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </span>
                    <span className="font-mono text-xs font-extrabold tabular-nums">{count}</span>
                  </button>
                ))}
              </nav>

              <button
                type="button"
                onClick={() => void logOut()}
                className="gaming-btn-secondary w-full px-4 py-2 rounded-xl text-sm"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>

          {/* Main Dashboard Content */}
          <div className="lg:col-span-9 space-y-6 min-w-0">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                {activeTab === 'active'
                  ? 'Active & Waiting Rooms'
                  : activeTab === 'overview'
                    ? 'Your Classroom Rooms'
                    : 'Classroom History'}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600 dark:text-indigo-200/75">
                Manage your Sudoku competitions, review top three winners, export reports, and safely remove old records.
              </p>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Total Rooms', value: rooms.length, icon: LayoutDashboard, accent: 'text-violet-600 dark:text-violet-300' },
                { label: 'Active Now', value: activeRooms.length, icon: Clock, accent: 'text-sky-600 dark:text-sky-300' },
                { label: 'Completed', value: completedRooms.length, icon: Trophy, accent: 'text-amber-500 dark:text-amber-300' },
                { label: 'Total Students', value: totalStudentsServed, icon: Users, accent: 'text-emerald-600 dark:text-emerald-300' },
              ].map(({ label, value, icon: Icon, accent }) => (
                <div
                  key={label}
                  className="gaming-card gaming-card-hover p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-indigo-200/70">
                    <span>{label}</span>
                    <Icon className={`w-4 h-4 ${accent}`} />
                  </div>
                  <div className="mt-2 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {/* Rooms / Classroom History List */}
            {loading ? (
              <div className="py-16 flex justify-center">
                <div className="gaming-loader-ring" aria-hidden="true" />
              </div>
            ) : visibleRooms.length === 0 ? (
              <div className="gaming-card p-12 text-center space-y-4">
                <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {activeTab === 'active'
                    ? 'No active or waiting rooms right now.'
                    : activeTab === 'history'
                      ? 'No completed classroom competitions yet.'
                      : 'No classroom competitions linked to your account yet.'}
                </p>
                <p className="text-sm font-medium text-slate-500 dark:text-indigo-200/70">
                  Create a new room while signed in to automatically save its results and winners here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/create')}
                  className="gaming-btn-primary px-5 py-2.5 rounded-xl text-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create New Room</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleRooms.map((r) => (
                  <article
                    key={r.id}
                    data-testid={`history-room-${r.roomCode}`}
                    className="gaming-card gaming-card-hover p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-slate-600 dark:text-indigo-200/75">
                          <span className="font-mono font-extrabold text-violet-600 dark:text-sky-300 text-sm">
                            {r.roomCode}
                          </span>
                          {r.className && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span>{r.className}</span>
                            </>
                          )}
                          <span aria-hidden="true">•</span>
                          <span>{capitalize(r.difficulty)}</span>
                          <span aria-hidden="true">•</span>
                          <span>{formatDuration(r.durationSeconds)}</span>
                          <span aria-hidden="true">•</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{formatCompetitionDate(r.endedAt ?? r.createdAt)}</span>
                          </span>
                        </div>
                        <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                          {r.gameTitle}
                        </h2>
                      </div>

                      <span
                        className={`text-xs font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-lg border ${
                          r.gameStatus === 'active'
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                            : r.gameStatus === 'waiting'
                              ? 'bg-violet-500/15 border-violet-400/40 text-violet-700 dark:text-sky-300'
                              : r.gameStatus === 'paused'
                                ? 'bg-amber-500/15 border-amber-400/40 text-amber-700 dark:text-amber-300'
                                : 'bg-indigo-500/10 border-indigo-300/40 dark:border-white/[0.12] text-slate-700 dark:text-indigo-200'
                        }`}
                      >
                        {capitalize(r.gameStatus)}
                      </span>
                    </div>

                    {/* Participants & Winners Summary Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-3.5 border-y border-indigo-200/70 dark:border-white/[0.08] text-sm">
                      <div>
                        <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/65">Participants</div>
                        <div className="font-mono font-extrabold tabular-nums text-slate-900 dark:text-white">
                          {r.totalParticipants}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/65">Completed</div>
                        <div className="font-mono font-extrabold tabular-nums text-emerald-600 dark:text-emerald-300">
                          {r.completedCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/65">🥇 1st Place</div>
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {r.firstWinner || '--'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/65">🥈 2nd Place</div>
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {r.secondWinner || '--'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-500 dark:text-indigo-200/65">🥉 3rd Place</div>
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {r.thirdWinner || '--'}
                        </div>
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/results/${r.roomCode}`)}
                        className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
                      >
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                        <span>View Results</span>
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          disabled={downloadingCode === r.roomCode}
                          onClick={() =>
                            setDownloadMenuCode((prev) => (prev === r.roomCode ? null : r.roomCode))
                          }
                          className="gaming-btn-secondary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap"
                        >
                          {downloadingCode === r.roomCode ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileDown className="w-3.5 h-3.5" />
                          )}
                          <span>Download Report</span>
                        </button>

                        {downloadMenuCode === r.roomCode && (
                          <div className="absolute right-0 mt-1.5 w-44 rounded-xl border border-indigo-200 dark:border-violet-400/30 bg-white dark:bg-[#171338] shadow-2xl py-1.5 z-20 backdrop-blur-xl">
                            <button
                              type="button"
                              onClick={() => void handleDownload(r.roomCode, 'pdf')}
                              className="w-full px-3.5 py-2 text-left text-xs font-bold text-slate-800 dark:text-indigo-100 hover:bg-indigo-50 dark:hover:bg-violet-500/20 flex items-center gap-2"
                            >
                              <FileText className="w-3.5 h-3.5 text-violet-500 dark:text-sky-300" />
                              <span>PDF Report</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownload(r.roomCode, 'xlsx')}
                              className="w-full px-3.5 py-2 text-left text-xs font-bold text-slate-800 dark:text-indigo-100 hover:bg-indigo-50 dark:hover:bg-violet-500/20 flex items-center gap-2"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-300" />
                              <span>Excel (.xlsx)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownload(r.roomCode, 'csv')}
                              className="w-full px-3.5 py-2 text-left text-xs font-bold text-slate-800 dark:text-indigo-100 hover:bg-indigo-50 dark:hover:bg-violet-500/20 flex items-center gap-2"
                            >
                              <FileDown className="w-3.5 h-3.5 text-sky-500 dark:text-sky-300" />
                              <span>CSV</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-400/45 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-500/15 transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete History</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete History Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-history-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060412]/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md gaming-card-strong p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-500/15 text-rose-500 dark:text-rose-300 flex items-center justify-center shrink-0 border border-rose-400/35">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="delete-history-title"
                  className="font-display text-lg font-extrabold text-slate-900 dark:text-white"
                >
                  Are you sure you want to delete this classroom game history?
                </h2>
                <p className="mt-1.5 text-sm font-medium text-slate-600 dark:text-indigo-200/80">
                  This removes{' '}
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {deleteTarget.gameTitle}
                  </span>{' '}
                  (Room <span className="font-mono font-bold">{deleteTarget.roomCode}</span>) from your classroom history list. Other competitions will not be affected, and you can undo right after deleting.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="gaming-btn-secondary px-4 py-2 rounded-xl text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold disabled:opacity-50 transition-colors"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </MotionReveal>
  );
}
