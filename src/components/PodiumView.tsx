import { Award, CheckCircle2, Clock } from 'lucide-react';
import { capitalize, formatDuration } from '../lib/format.ts';
import type { LeaderboardEntry } from '../lib/types.ts';

interface PodiumViewProps {
  results: LeaderboardEntry[];
  showHeroBackdrop?: boolean;
}

export function PodiumView({ results, showHeroBackdrop = true }: PodiumViewProps) {
  const first = results[0];
  const second = results[1];
  const third = results[2];

  const slots = [
    { entry: second, rank: 2, medal: '🥈', label: 'Silver Medal', height: 'min-h-[140px]', tone: 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100' },
    { entry: first, rank: 1, medal: '🥇', label: 'Gold Medal', height: 'min-h-[180px]', tone: 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-600/70 text-slate-900 dark:text-slate-100' },
    { entry: third, rank: 3, medal: '🥉', label: 'Bronze Medal', height: 'min-h-[120px]', tone: 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700/70 text-slate-900 dark:text-slate-100' },
  ];

  return (
    <div className="space-y-8">
      {results.length > 0 && (
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {showHeroBackdrop && (
            <div className="relative h-40 sm:h-48 w-full overflow-hidden bg-slate-900">
              <img
                src="/src/assets/images/classroom_podium_trophy_1797866923195.jpg"
                alt="Gold, silver, and bronze winner podium blocks"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent flex flex-col justify-end p-6">
                <div className="flex items-center gap-2 text-amber-300 text-sm font-medium">
                  <Award className="w-4 h-4" />
                  <span>Top Three Winners</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                  Classroom Challenge Podium
                </h2>
              </div>
            </div>
          )}

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            {slots.map(({ entry, rank, medal, label, height, tone }) => (
              <div
                key={rank}
                className={`flex flex-col justify-between rounded-xl border p-5 transition-transform duration-200 ${height} ${tone} ${
                  rank === 1 ? 'md:order-2' : rank === 2 ? 'md:order-1' : 'md:order-3'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {medal} #{rank} · {label}
                  </span>
                </div>
                {entry ? (
                  <div className="mt-4">
                    <div className="font-display text-xl font-bold truncate">
                      {entry.studentName}
                    </div>
                    {entry.className && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {entry.className}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <span>Score: {entry.score}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDuration(entry.completionTimeSec)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.accuracy}% acc</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                    Position open
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Ranked Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Full Leaderboard
          </h3>
          <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {results.length} {results.length === 1 ? 'participant' : 'participants'}
          </span>
        </div>

        {results.length === 0 ? (
          <div className="p-10 text-center text-slate-500 dark:text-slate-400">
            No participants recorded in this room yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Rank</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Completion Time</th>
                  <th className="py-3 px-4 text-right">Mistakes</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-6 text-right">Final Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {results.map((row) => (
                  <tr
                    key={row.participantId}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-6 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {row.rank === 1
                        ? '🥇 1'
                        : row.rank === 2
                          ? '🥈 2'
                          : row.rank === 3
                            ? '🥉 3'
                            : row.rank}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {row.studentName}
                      </div>
                      {row.className && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {row.className}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          row.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {row.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 shrink-0" />
                        )}
                        <span>{capitalize(row.status)}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDuration(row.completionTimeSec)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.totalMistakes}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.accuracy}%
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
                      {row.score}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
