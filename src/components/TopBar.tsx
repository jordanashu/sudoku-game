interface TopBarProps {
  onNavigate: (path: string) => void;
}

function BrandLogoMark() {
  return (
    <span className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 shadow-[0_6px_20px_-6px_rgba(99,102,241,0.85)] ring-1 ring-white/25">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="w-4 h-4 sm:w-5 sm:h-5 text-white"
      >
        <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="2" />
        <path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.85" />
        <rect x="9.8" y="9.8" width="4.4" height="4.4" rx="1" fill="currentColor" />
      </svg>
    </span>
  );
}

export function TopBar({ onNavigate }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-indigo-200/70 dark:border-white/[0.10] bg-white/80 dark:bg-[#090818]/78 backdrop-blur-xl shadow-[0_4px_24px_-12px_rgba(79,70,229,0.20)] dark:shadow-[0_8px_32px_-12px_rgba(0,0,0,0.65)]">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2.5 sm:gap-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 group"
        >
          <BrandLogoMark />
          <span className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-sky-300 transition-colors whitespace-nowrap shrink-0">
            <span className="sm:hidden">Sudoku Challenge</span>
            <span className="hidden sm:inline">Sudoku Classroom Challenge</span>
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-bold text-slate-700 dark:text-indigo-100/85"
        >
          <a
            href="/#features"
            onClick={(e) => {
              if (window.location.pathname === '/') {
                e.preventDefault();
                document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
              } else {
                e.preventDefault();
                onNavigate('/');
              }
            }}
            className="hover:text-violet-600 dark:hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
          >
            Features
          </a>
          <a
            href="/#how-it-works"
            onClick={(e) => {
              if (window.location.pathname === '/') {
                e.preventDefault();
                document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
              } else {
                e.preventDefault();
                onNavigate('/');
              }
            }}
            className="hover:text-violet-600 dark:hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
          >
            How It Works
          </a>
          <a
            href="/solo"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/solo');
            }}
            className="hover:text-violet-600 dark:hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
          >
            Play Solo
          </a>
          <a
            href="/join"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/join');
            }}
            className="hover:text-violet-600 dark:hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
          >
            Join Game
          </a>
          <a
            href="/history"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/history');
            }}
            className="hover:text-violet-600 dark:hover:text-sky-300 transition-colors whitespace-nowrap shrink-0"
          >
            Teacher Hub
          </a>
        </nav>

        <button
          type="button"
          onClick={() => onNavigate('/create')}
          className="gaming-btn-primary px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0"
        >
          Create Room
        </button>
      </div>
    </header>
  );
}
