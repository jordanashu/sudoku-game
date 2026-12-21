import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowLeft, Loader2, LogOut, Trophy } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { capitalize, formatDuration } from '../lib/format.ts';

interface HistoryRoom {
  id: number;
  roomCode: string;
  gameTitle: string;
  className: string;
  difficulty: string;
  gameStatus: string;
  durationSeconds: number;
  createdAt: string;
  endedAt: string | null;
}

interface TeacherHistoryPageProps {
  onNavigate: (path: string) => void;
}

export function TeacherHistoryPage({ onNavigate }: TeacherHistoryPageProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [rooms, setRooms] = useState<HistoryRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
      .catch(() => setError('Could not load saved rooms.'))
      .finally(() => setLoading(false));
  }, [user]);

  async function handleSignIn() {
    setError('');
    try {
      await signInWithGoogle();
    } catch {
      setError('Sign-in was cancelled or blocked. You can still create rooms without signing in.');
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-slate-100">
              Saved Classroom History
            </h1>
            <p className="mt-1 text-slate-600 dark:text-slate-400 text-sm">
              Completely optional. Sign in with Google only if you want to bookmark past rooms across devices.
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {!authReady ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
        </div>
      ) : !user ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 text-center space-y-5">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            Access your past room leaderboards
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Teachers and students never need an account to create or join games. Signing in here simply links future rooms you create to your personal history list.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
            >
              Sign in with Google (Optional)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Create Room Without Login
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
          <p className="text-slate-600 dark:text-slate-400">
            No saved rooms linked to {user.email} yet.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Create Your First Room
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {rooms.map((r) => (
            <div
              key={r.id}
              className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {r.gameTitle}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                  <span className="font-mono font-semibold">{r.roomCode}</span>
                  {r.className && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{r.className}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{capitalize(r.difficulty)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(r.durationSeconds)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{capitalize(r.gameStatus)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(`/results/${r.roomCode}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>View Results</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
