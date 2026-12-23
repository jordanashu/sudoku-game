import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  dark: boolean;
  onToggle: () => void;
}

export function ThemeToggle({ dark, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="gaming-btn-secondary px-3 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0"
    >
      {dark ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
      <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
    </button>
  );
}
