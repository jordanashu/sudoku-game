import {
  ArrowRight,
  Clock,
  FileDown,
  ShieldCheck,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const FEATURES = [
  {
    icon: Users,
    title: 'Real-Time Multiplayer Rooms',
    description:
      'Host 50–100+ students solving the same 9×9 puzzle simultaneously on their own independent boards with instant progress sync.',
  },
  {
    icon: ShieldCheck,
    title: 'No Login Required',
    description:
      'Teachers create rooms and students join with a 6-digit code or link—no accounts, no passwords, no email verification.',
  },
  {
    icon: Clock,
    title: 'Customizable Game Timer',
    description:
      'Pick 5, 10, 15, 20, or 30 minutes—or any custom timer. Server timestamps keep every student locked to the exact same clock.',
  },
  {
    icon: Trophy,
    title: 'Live Classroom Leaderboard',
    description:
      'Watch rankings update live as students progress. Toggle leaderboard visibility anytime for either open competition or calm focus.',
  },
  {
    icon: Zap,
    title: 'Automatic Winner Selection',
    description:
      'Backend scoring ranks completions first by fastest time, then fewest mistakes, producing fair Gold, Silver, and Bronze podiums.',
  },
  {
    icon: FileDown,
    title: 'Downloadable Reports',
    description:
      'Export clean school-ready performance reports as PDF, Excel (.xlsx), or CSV with summary counts and full student rankings.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Create a Room',
    description:
      'Set difficulty, duration, and room options in seconds. Share the 6-digit code, link, QR code, or WhatsApp invite.',
  },
  {
    step: '02',
    title: 'Students Join Live',
    description:
      'Students enter their name and room code to gather in the waiting lobby until you click Start Game.',
  },
  {
    step: '03',
    title: 'Monitor, Rank & Export',
    description:
      'Track completion in real time, celebrate the top three podium winners, and download formatted PDF, Excel, or CSV reports.',
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  return (
    <div className="space-y-20 sm:space-y-28 pb-16">
      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
              Built for Schools, Teachers &amp; Students
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.08] [text-wrap:balance]">
              Challenge Your Brain. Compete With Your Class!
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Launch timed multiplayer Sudoku competitions in seconds with no login required.
              Share a 6-digit room code, monitor 50–100+ students live, crown podium winners
              automatically, and download ready-to-share classroom reports.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/create')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white font-semibold text-base transition-colors whitespace-nowrap"
              >
                <span>Create a Room (Teacher)</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/join')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-base transition-colors whitespace-nowrap"
              >
                <span>Join a Game (Student)</span>
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <span className="tabular-nums whitespace-nowrap">50–100+ students per room</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">No login required</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">PDF, Excel &amp; CSV reports</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <img
                src="/src/assets/images/hero_classroom_sudoku_1797866924344.jpg"
                alt="Modern wooden and acrylic Sudoku board on a bright classroom desk"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Everything needed to run a classroom challenge
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-400 text-base">
            Designed for instant adoption on classroom smartboards, laptops, tablets, and phones.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-24">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Ready to play in three steps
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            {STEPS.map((item) => (
              <div key={item.step} className="space-y-2.5">
                <span className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {item.step}.
                </span>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Start your first live class puzzle now — no sign-up required.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/create')}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Launch a Room
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
