import { useCallback, useEffect, useState } from 'react';
import { TopBar } from './components/TopBar.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { CreateRoomPage } from './pages/CreateRoomPage.tsx';
import { TeacherDashboardPage } from './pages/TeacherDashboardPage.tsx';
import { JoinRoomPage } from './pages/JoinRoomPage.tsx';
import { StudentGamePage } from './pages/StudentGamePage.tsx';
import { ResultsPage } from './pages/ResultsPage.tsx';
import { TeacherHistoryPage } from './pages/TeacherHistoryPage.tsx';

function getCurrentRoute(): string {
  return window.location.pathname || '/';
}

export default function App() {
  const [route, setRoute] = useState<string>(getCurrentRoute);
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('sudoku_theme') === 'dark';
    } catch {
      return false;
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
    content = <StudentGamePage roomCode={playMatch[1]} onNavigate={navigate} />;
  } else if (resultsMatch) {
    content = <ResultsPage roomCode={resultsMatch[1]} onNavigate={navigate} />;
  } else if (route === '/history') {
    content = <TeacherHistoryPage onNavigate={navigate} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      <TopBar onNavigate={navigate} />

      <main className="flex-1">{content}</main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-3 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span>Sudoku Classroom Challenge · Built for Schools, Teachers &amp; Students</span>
            <div className="flex items-center gap-4">
              <a
                href="/join"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/join');
                }}
                className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
              >
                Join Game
              </a>
              <a
                href="/create"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/create');
                }}
                className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
              >
                Create Room
              </a>
              <ThemeToggle dark={dark} onToggle={() => setDark((d) => !d)} />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-900 text-center text-xs text-slate-500 dark:text-slate-400">
            Made by Ashu Singh
          </div>
        </div>
      </footer>
    </div>
  );
}
