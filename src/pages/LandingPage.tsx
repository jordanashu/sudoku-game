import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileDown,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { MotionReveal } from '../components/GameMotion.tsx';
import { HowToPlayCard, HowToPlayModal } from '../components/HowToPlaySudoku.tsx';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const FEATURES = [
  {
    icon: Users,
    title: 'Real-Time Multiplayer Rooms',
    description:
      'Host 50–100+ students solving the same 9×9 puzzle simultaneously on their own independent boards with instant progress sync.',
    accent: 'from-violet-500 to-indigo-500',
  },
  {
    icon: ShieldCheck,
    title: 'No Login Required',
    description:
      'Teachers create rooms and students join with a 6-digit code or short link—no accounts, no passwords, no email verification.',
    accent: 'from-sky-500 to-blue-600',
  },
  {
    icon: Clock,
    title: 'Customizable Game Timer',
    description:
      'Pick 5, 10, 15, 20, or 30 minutes—or any custom timer. Server timestamps keep every student locked to the exact same clock.',
    accent: 'from-indigo-500 to-purple-600',
  },
  {
    icon: Trophy,
    title: 'Live Classroom Leaderboard',
    description:
      'Watch rankings update live as students progress. Toggle leaderboard visibility anytime for either open competition or calm focus.',
    accent: 'from-amber-400 to-orange-500',
  },
  {
    icon: Zap,
    title: 'Automatic Winner Selection',
    description:
      'As soon as the first student solves the grid correctly, the match ends automatically and crowns Gold, Silver, and Bronze podiums.',
    accent: 'from-emerald-400 to-teal-500',
  },
  {
    icon: FileDown,
    title: 'Downloadable Reports',
    description:
      'Export clean school-ready performance reports as PDF, Excel (.xlsx), or CSV with summary counts and full student rankings.',
    accent: 'from-fuchsia-500 to-violet-600',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Create a Room',
    description:
      'Set difficulty, duration, and room options in seconds. Share the 6-digit code, short link, QR code, or WhatsApp invite.',
    accent: 'from-violet-500 to-indigo-500',
  },
  {
    step: '02',
    title: 'Students Join Live',
    description:
      'Students enter their name and room code to gather in the waiting lobby until you launch the countdown.',
    accent: 'from-indigo-500 to-sky-500',
  },
  {
    step: '03',
    title: 'Monitor, Rank & Export',
    description:
      'Track completion in real time, celebrate the top three podium winners, and download formatted PDF, Excel, or CSV reports.',
    accent: 'from-sky-500 to-emerald-400',
  },
];

// Curated showcase mini-grid (9x9) with highlighted matching '7' and glowing row/column
const PREVIEW_CELLS: Array<number | ''> = [
  5, 3, '', '', 7, '', '', '', '',
  6, '', '', 1, 9, 5, '', '', '',
  '', 9, 8, '', '', '', '', 6, '',
  8, '', '', '', 6, '', '', '', 3,
  4, '', '', 8, '', 3, '', '', 1,
  7, '', '', '', 2, '', '', '', 6,
  '', 6, '', '', '', '', 2, 8, '',
  '', '', '', 4, 1, 9, '', '', 5,
  '', '', '', '', 8, '', '', 7, 9,
];

const PREVIEW_SELECTED = 4; // Value 7 at row 0, col 4

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [showRulesModal, setShowRulesModal] = useState(false);

  const handleLetsPlay = () => {
    const target = document.getElementById('play-modes');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      onNavigate('/solo');
    }
  };

  return (
    <MotionReveal className="space-y-20 sm:space-y-28 pb-20">
      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 lg:pt-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full border border-indigo-300/80 dark:border-violet-400/35 bg-white/75 dark:bg-violet-500/[0.14] text-xs font-extrabold tracking-wide text-indigo-700 dark:text-violet-200 backdrop-blur-md shadow-[0_4px_20px_-6px_rgba(124,58,237,0.35)]">
              <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-sky-300 shrink-0" />
              <span>LIVE MULTIPLAYER CLASSROOM ARENA</span>
            </div>

            <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.06] text-slate-900 dark:text-white [text-wrap:balance]">
              Challenge Your Brain.{' '}
              <span className="gaming-glow-text">Compete With Your Class!</span>
            </h1>

            <p className="mt-5 text-base sm:text-lg font-medium text-slate-700 dark:text-indigo-100/80 leading-relaxed max-w-xl">
              Launch timed multiplayer Sudoku battles in seconds—no login required.
              Share a 6-digit room code, race 50–100+ classmates in real time, crown
              podium winners automatically, and export school-ready reports.
            </p>

            <div className="mt-8 flex flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/create')}
                className="gaming-btn-primary px-5 py-3.5 rounded-2xl text-sm sm:text-base whitespace-nowrap"
              >
                <span>Create Room</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/join')}
                className="gaming-btn-secondary px-5 py-3.5 rounded-2xl text-sm sm:text-base whitespace-nowrap"
              >
                <Play className="w-4 h-4 shrink-0 text-violet-600 dark:text-sky-300" />
                <span>Join Game</span>
              </button>
              <button
                type="button"
                data-testid="hero-play-solo-btn"
                onClick={() => onNavigate('/solo')}
                className="gaming-btn-emerald px-5 py-3.5 rounded-2xl text-sm sm:text-base whitespace-nowrap"
              >
                <User className="w-4 h-4 shrink-0" />
                <span>Play Solo</span>
              </button>
            </div>

            <div className="mt-4">
              <button
                type="button"
                data-testid="hero-how-to-play-btn"
                onClick={() => setShowRulesModal(true)}
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-indigo-700 dark:text-sky-300 hover:text-violet-600 dark:hover:text-white transition-colors"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>New to Sudoku? View Basic Rules</span>
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-indigo-200/70 dark:border-white/[0.12] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm font-bold text-slate-600 dark:text-indigo-200/75">
              <span className="inline-flex items-center gap-2 tabular-nums whitespace-nowrap">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-sky-400" />
                50–100+ students per room
              </span>
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-violet-400" />
                Instant 6-digit join link
              </span>
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-emerald-400" />
                PDF, Excel &amp; CSV reports
              </span>
            </div>
          </div>

          {/* Right-side Glowing Interactive Sudoku Showcase Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[460px]">
              {/* Soft electric aura behind preview card */}
              <div
                aria-hidden="true"
                className="absolute -inset-4 rounded-[2.2rem] bg-gradient-to-tr from-violet-600/30 via-indigo-500/20 to-sky-400/30 blur-2xl"
              />

              <div className="relative gaming-card-strong p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-sky-300">
                      Live Match Preview
                    </div>
                    <div className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      Room #482915 · Medium
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600/15 to-sky-500/15 dark:from-violet-500/25 dark:to-sky-500/20 border border-indigo-300/60 dark:border-violet-400/30 font-mono text-sm font-extrabold tabular-nums text-indigo-800 dark:text-sky-200">
                    08:42
                  </div>
                </div>

                {/* Stylized 9x9 glowing showcase grid */}
                <div
                  aria-label="Preview of multiplayer Sudoku grid highlighting matching number 7"
                  className="grid grid-cols-9 rounded-2xl overflow-hidden border-2 border-indigo-500/60 dark:border-violet-400/50 bg-white/95 dark:bg-[#0d0b24]/95 shadow-[0_0_32px_-8px_rgba(99,102,241,0.55)] select-none"
                >
                  {PREVIEW_CELLS.map((val, idx) => {
                    const row = Math.floor(idx / 9);
                    const col = idx % 9;
                    const isSelected = idx === PREVIEW_SELECTED;
                    const isMatch = val === 7 && !isSelected;
                    const isCross = !isSelected && (row === 0 || col === 4);
                    const rightBorder =
                      col === 2 || col === 5
                        ? 'border-r-2 border-r-indigo-500/60 dark:border-r-violet-400/55'
                        : col === 8
                          ? ''
                          : 'border-r border-r-indigo-200/70 dark:border-r-white/[0.08]';
                    const bottomBorder =
                      row === 2 || row === 5
                        ? 'border-b-2 border-b-indigo-500/60 dark:border-b-violet-400/55'
                        : row === 8
                          ? ''
                          : 'border-b border-b-indigo-200/70 dark:border-b-white/[0.08]';

                    let bg = '';
                    if (isSelected) {
                      bg = 'bg-violet-500/25 dark:bg-violet-500/35 ring-2 ring-inset ring-sky-400';
                    } else if (isMatch) {
                      bg = 'bg-indigo-500/18 dark:bg-sky-400/22';
                    } else if (isCross) {
                      bg = 'bg-emerald-500/[0.10] dark:bg-emerald-400/[0.12]';
                    }

                    return (
                      <div
                        key={idx}
                        className={`aspect-square flex items-center justify-center font-mono text-sm sm:text-base tabular-nums ${bg} ${rightBorder} ${bottomBorder} ${
                          isSelected || isMatch
                            ? 'font-extrabold text-indigo-950 dark:text-white'
                            : 'font-bold text-slate-700 dark:text-indigo-200/85'
                        }`}
                      >
                        {val}
                      </div>
                    );
                  })}
                </div>

                {/* Live leaderboard teaser strip */}
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {[
                    { rank: '🥇 1st', name: 'Aarav K.', score: '96 pts', tone: 'border-amber-400/40 bg-amber-400/[0.10]' },
                    { rank: '🥈 2nd', name: 'Maya S.', score: '91 pts', tone: 'border-slate-300/60 dark:border-slate-400/30 bg-slate-400/[0.08]' },
                    { rank: '🥉 3rd', name: 'Liam R.', score: '88 pts', tone: 'border-orange-400/40 bg-orange-400/[0.08]' },
                  ].map((item) => (
                    <div
                      key={item.rank}
                      className={`rounded-xl border px-2.5 py-2 text-center ${item.tone}`}
                    >
                      <div className="text-[11px] font-extrabold text-slate-700 dark:text-indigo-100/90">
                        {item.rank}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="font-mono text-[11px] font-bold text-indigo-600 dark:text-sky-300 tabular-nums">
                        {item.score}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Ways to Play */}
      <section
        id="play-modes"
        className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-24"
        aria-label="Choose game mode"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="gaming-card gaming-card-hover p-6 text-left flex flex-col gap-3 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-violet-600 dark:text-sky-300">
                Teacher
              </div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                Create Room
              </h2>
            </div>
            <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/75 leading-relaxed flex-1">
              Host a live classroom competition with unique randomized puzzles, shared timer, and downloadable reports.
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-violet-600 dark:text-sky-300 pt-1">
              Launch Room <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/join')}
            className="gaming-card gaming-card-hover p-6 text-left flex flex-col gap-3 group"
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <Play className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-indigo-600 dark:text-sky-300">
                Student
              </div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                Join Game
              </h2>
            </div>
            <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/75 leading-relaxed flex-1">
              Enter your teacher&apos;s 6-digit room code or invite link to compete live on your own unique Sudoku board.
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-indigo-600 dark:text-sky-300 pt-1">
              Enter Code <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </button>

          <button
            type="button"
            data-testid="card-play-solo"
            onClick={() => onNavigate('/solo')}
            className="gaming-card gaming-card-hover p-6 text-left flex flex-col gap-3 group border-emerald-400/35 dark:border-emerald-400/30"
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-300">
                Individual Practice
              </div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                Play Solo
              </h2>
            </div>
            <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/75 leading-relaxed flex-1">
              Pick any difficulty and timer—or Unlimited mode—to practice independently with local progress saving.
            </p>
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-600 dark:text-emerald-300 pt-1">
              Start Practice <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </button>
        </div>
      </section>

      {/* How to Play Sudoku – Basic Rules */}
      <HowToPlayCard
        onPlayClick={handleLetsPlay}
        onOpenPopup={() => setShowRulesModal(true)}
      />

      {/* Platform Features */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="max-w-2xl">
          <span className="text-xs font-extrabold uppercase tracking-[0.18em] text-violet-600 dark:text-sky-300">
            Platform Power
          </span>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Everything needed to run a classroom challenge
          </h2>
          <p className="mt-3 text-base font-medium text-slate-600 dark:text-indigo-100/75">
            Designed for instant adoption on classroom smartboards, laptops, tablets, and phones.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(({ icon: Icon, title, description, accent }) => (
            <div
              key={title}
              className="gaming-card gaming-card-hover p-6 flex flex-col gap-3.5 group"
            >
              <div
                className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${accent} text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-200`}
              >
                <Icon className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/75 leading-relaxed">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="gaming-card-strong p-8 sm:p-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-[0.18em] text-violet-600 dark:text-sky-300">
                Quick Start
              </span>
              <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                Ready to play in three steps
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="gaming-btn-primary px-6 py-3 rounded-xl text-sm whitespace-nowrap"
            >
              <span>Launch a Room</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-indigo-200/70 dark:border-white/[0.10] bg-indigo-50/50 dark:bg-white/[0.04] p-6 space-y-3 hover:-translate-y-1 transition-transform duration-200"
              >
                <span
                  className={`inline-flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br ${item.accent} font-mono text-sm font-extrabold text-white shadow-md tabular-nums`}
                >
                  {item.step}
                </span>
                <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm font-medium text-slate-600 dark:text-indigo-100/75 leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <HowToPlayModal
        open={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        onPlayClick={handleLetsPlay}
      />
    </MotionReveal>
  );
}
