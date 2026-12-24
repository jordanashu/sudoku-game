import { useCallback, useEffect, useState } from 'react';
import { SudokuBackdrop } from './components/SudokuBackdrop.tsx';
import { TopBar } from './components/TopBar.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { CreateRoomPage } from './pages/CreateRoomPage.tsx';
import { TeacherDashboardPage } from './pages/TeacherDashboardPage.tsx';
import { JoinRoomPage } from './pages/JoinRoomPage.tsx';
import { StudentGamePage } from './pages/StudentGamePage.tsx';
import { ResultsPage } from './pages/ResultsPage.tsx';
import { TeacherHistoryPage } from './pages/TeacherHistoryPage.tsx';
import { SoloGamePage } from './pages/SoloGamePage.tsx';

function getCurrentRoute(): string {
  return window.location.pathname || '/';
}

export default function App() {
  const [route, setRoute] = useState<string>(getCurrentRoute);
  const [hideChrome, setHideChrome] = useState(false);
  // Default to the deep royal dark gaming theme unless the user explicitly switches to light
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('sudoku_theme') !== 'light';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('sudoku_theme', dark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [dark]);

  useEffect(() => {
    const onPop = () => setRoute(getCurrentRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    const pathnameOnly = path.split('#')[0].split('?')[0] || '/';
    setRoute(pathnameOnly);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  let content = <LandingPage onNavigate={navigate} />;

  const teacherMatch = route.match(/^\/teacher\/(\d{6})$/);
  const shortJoinMatch = route.match(/^\/j\/(\d{6})$/);
  const joinCodeMatch = route.match(/^\/join\/(\d{6})$/);
  const playMatch = route.match(/^\/play\/(\d{6})$/);
  const resultsMatch = route.match(/^\/results\/(\d{6})$/);

  if (route === '/create') {
    content = <CreateRoomPage onNavigate={navigate} />;
  } else if (route === '/join') {
    content = <JoinRoomPage onNavigate={navigate} />;
  } else if (shortJoinMatch) {
    content = <JoinRoomPage initialRoomCode={shortJoinMatch[1]} onNavigate={navigate} />;
  } else if (joinCodeMatch) {
    content = <JoinRoomPage initialRoomCode={joinCodeMatch[1]} onNavigate={navigate} />;
  } else if (teacherMatch) {
    content = <TeacherDashboardPage roomCode={teacherMatch[1]} onNavigate={navigate} />;
  } else if (playMatch) {
    content = (
      <StudentGamePage
        roomCode={playMatch[1]}
        onNavigate={navigate}
        onFullscreenChromeChange={setHideChrome}
      />
    );
  } else if (resultsMatch) {
    content = <ResultsPage roomCode={resultsMatch[1]} onNavigate={navigate} />;
  } else if (route === '/history') {
    content = <TeacherHistoryPage onNavigate={navigate} />;
  } else if (route === '/solo') {
    content = <SoloGamePage onNavigate={navigate} />;
  }

  const suppressChrome = Boolean(playMatch && hideChrome);

  return (
    <div className="relative z-0 min-h-screen flex flex-col text-slate-900 dark:text-slate-50 transition-colors duration-300">
      <SudokuBackdrop />
      {!suppressChrome && <TopBar onNavigate={navigate} />}

      <main className="flex-1">{content}</main>

      {!suppressChrome && (
      <footer className="relative border-t border-indigo-200/70 dark:border-white/[0.10] bg-white/70 dark:bg-[#0b091e]/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-col gap-4 text-sm text-slate-600 dark:text-indigo-200/75">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="font-bold text-slate-900 dark:text-white">
              Sudoku Classroom Challenge
              <span className="font-medium text-slate-500 dark:text-indigo-200/60">
                {' '}· Built for Schools, Teachers &amp; Students
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-4 sm:gap-5">
              <a
                href="/solo"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/solo');
                }}
                className="font-bold text-slate-700 dark:text-indigo-100 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
              >
                Play Solo
              </a>
              <a
                href="/join"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/join');
                }}
                className="font-bold text-slate-700 dark:text-indigo-100 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
              >
                Join Game
              </a>
              <a
                href="/create"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/create');
                }}
                className="font-bold text-slate-700 dark:text-indigo-100 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
              >
                Create Room
              </a>
              <a
                href="/history"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/history');
                }}
                className="font-bold text-slate-700 dark:text-indigo-100 hover:text-violet-600 dark:hover:text-sky-300 transition-colors"
              >
                Teacher Hub
              </a>
              <ThemeToggle dark={dark} onToggle={() => setDark((d) => !d)} />
            </div>
          </div>
          <div className="pt-3 border-t border-indigo-200/50 dark:border-white/[0.08] text-center text-xs font-bold tracking-wide text-slate-600 dark:text-indigo-200/80">
            Made by Ashu Singh
          </div>
        </div>
      </footer>
      )}
    </div>
  );
}
