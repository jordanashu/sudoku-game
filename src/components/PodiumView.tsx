import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Award, CheckCircle2, Clock } from 'lucide-react';
import { capitalize, formatDuration } from '../lib/format.ts';
import type { LeaderboardEntry } from '../lib/types.ts';
import { prefersReducedMotion } from './GameMotion.tsx';
import { BorderBeam } from './MagicUi.tsx';

gsap.registerPlugin(useGSAP);

interface PodiumViewProps {
  results: LeaderboardEntry[];
  showHeroBackdrop?: boolean;
}

export function PodiumView({ results, showHeroBackdrop = true }: PodiumViewProps) {
  const podiumRef = useRef<HTMLDivElement | null>(null);
  const first = results[0];
  const second = results[1];
  const third = results[2];

  useGSAP(
    () => {
      if (!podiumRef.current || prefersReducedMotion() || results.length === 0) return;
      const cards = podiumRef.current.querySelectorAll('.podium-card');
      if (cards.length > 0) {
        gsap.fromTo(
          cards,
          { y: 28, opacity: 0, scale: 0.94 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.52,
            stagger: 0.12,
            ease: 'back.out(1.6)',
            clearProps: 'transform,opacity',
          },
        );
      }
      const rows = podiumRef.current.querySelectorAll('.leaderboard-row');
      if (rows.length > 0) {
        gsap.fromTo(
          rows,
          { x: -12, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.32,
            stagger: 0.045,
            delay: 0.25,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          },
        );
      }
    },
    { scope: podiumRef, dependencies: [results.length] },
  );

  const slots = [
    {
      entry: second,
      rank: 2,
      medal: '🥈',
      label: 'Silver Medal',
      height: 'min-h-[155px]',
      tone: 'border-slate-300 dark:border-slate-400/45 bg-gradient-to-b from-slate-100/95 to-slate-200/80 dark:from-slate-500/20 dark:to-slate-800/40 shadow-[0_12px_30px_-14px_rgba(148,163,184,0.45)]',
      badge: 'text-slate-700 dark:text-slate-200',
    },
    {
      entry: first,
      rank: 1,
      medal: '🥇',
      label: 'Gold Champion',
      height: 'min-h-[200px]',
      tone: 'border-amber-400 dark:border-amber-400/65 bg-gradient-to-b from-amber-50 to-amber-100/90 dark:from-amber-400/22 dark:to-orange-600/18 shadow-[0_16px_42px_-12px_rgba(245,158,11,0.55)]',
      badge: 'text-amber-700 dark:text-amber-300',
    },
    {
      entry: third,
      rank: 3,
      medal: '🥉',
      label: 'Bronze Medal',
      height: 'min-h-[140px]',
      tone: 'border-orange-300 dark:border-orange-400/45 bg-gradient-to-b from-orange-50 to-amber-100/70 dark:from-orange-500/18 dark:to-amber-900/25 shadow-[0_12px_28px_-14px_rgba(249,115,22,0.42)]',
      badge: 'text-orange-700 dark:text-orange-300',
    },
  ];

  return (
    <div ref={podiumRef} className="space-y-8">
      {results.length > 0 && (
        <div className="relative gaming-card-strong overflow-hidden">
          <BorderBeam durationSec={10} />
          {showHeroBackdrop && (
            <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-[#140f32]">
              <img
                src="/src/assets/images/classroom_podium_trophy_1797866923195.jpg"
                alt="Gold, silver, and bronze winner podium blocks"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-70"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0f0b28] via-[#1f134d]/55 to-transparent flex flex-col justify-end p-6 sm:p-8">
                <div className="flex items-center gap-2 text-amber-300 text-xs sm:text-sm font-extrabold uppercase tracking-widest">
                  <Award className="w-4 h-4" />
                  <span>Top Three Winners</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-1">
                  Classroom Challenge Podium
                </h2>
              </div>
            </div>
          )}

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            {slots.map(({ entry, rank, medal, label, height, tone, badge }) => (
              <div
                key={rank}
                className={`podium-card flex flex-col justify-between rounded-2xl border-2 p-5 hover:-translate-y-1.5 transition-all duration-200 backdrop-blur-md ${height} ${tone} ${
                  rank === 1 ? 'md:order-2' : rank === 2 ? 'md:order-1' : 'md:order-3'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs sm:text-sm font-extrabold uppercase tracking-wide ${badge}`}>
                    {medal} #{rank} • {label}
                  </span>
                </div>
                {entry ? (
                  <div className="mt-4">
                    <div className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
                      {entry.studentName}
                    </div>
                    {entry.className && (
                      <div className="text-xs font-bold text-slate-600 dark:text-indigo-200/80 mt-0.5">
                        {entry.className}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-mono font-bold tabular-nums text-slate-800 dark:text-indigo-100">
                      <span>{entry.score} pts</span>
                      <span aria-hidden="true">•</span>
                      <span>{formatDuration(entry.completionTimeSec)}</span>
                      <span aria-hidden="true">•</span>
                      <span>{entry.accuracy}% acc</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-sm font-bold text-slate-500 dark:text-indigo-200/50">
                    Position open
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Ranked Table */}
      <div className="gaming-card overflow-hidden">
        <div className="px-6 py-4 border-b border-indigo-200/70 dark:border-white/[0.10] flex items-center justify-between">
          <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Full Leaderboard
          </h3>
          <span className="text-sm font-bold text-violet-600 dark:text-sky-300 tabular-nums">
            {results.length} {results.length === 1 ? 'participant' : 'participants'}
          </span>
        </div>

        {results.length === 0 ? (
          <div className="p-10 text-center font-medium text-slate-500 dark:text-indigo-200/70">
            No participants recorded in this room yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-indigo-200/70 dark:border-white/[0.10] text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-indigo-200/70 bg-indigo-50/50 dark:bg-white/[0.03]">
                  <th className="py-3.5 px-6">Rank</th>
                  <th className="py-3.5 px-4">Student Name</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Completion Time</th>
                  <th className="py-3.5 px-4 text-right">Mistakes</th>
                  <th className="py-3.5 px-4 text-right">Accuracy</th>
                  <th className="py-3.5 px-6 text-right">Final Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-100/80 dark:divide-white/[0.06] text-sm">
                {results.map((row) => (
                  <tr
                    key={row.participantId}
                    className="leaderboard-row hover:bg-indigo-50/70 dark:hover:bg-violet-500/[0.08] transition-colors"
                  >
                    <td className="py-3.5 px-6 font-mono font-extrabold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {row.rank === 1
                        ? '🥇 1'
                        : row.rank === 2
                          ? '🥈 2'
                          : row.rank === 3
                            ? '🥉 3'
                            : row.rank}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {row.studentName}
                      </div>
                      {row.className && (
                        <div className="text-xs font-medium text-slate-500 dark:text-indigo-200/65">
                          {row.className}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 font-bold ${
                          row.status === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-amber-600 dark:text-amber-300'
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
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                      {formatDuration(row.completionTimeSec)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                      {row.totalMistakes}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-700 dark:text-indigo-100">
                      {row.accuracy}%
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-extrabold tabular-nums text-violet-700 dark:text-sky-300">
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
