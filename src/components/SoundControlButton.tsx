import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Music, Volume1, Volume2, VolumeX } from 'lucide-react';
import type { SoundSettings } from '../lib/sound.ts';

interface SoundControlButtonProps {
  settings: SoundSettings;
  isMuted: boolean;
  onSetSfxEnabled: (enabled: boolean) => void;
  onSetMusicEnabled: (enabled: boolean) => void;
  onSetVolume: (volume: number) => void;
}

export function SoundControlButton({
  settings,
  isMuted,
  onSetSfxEnabled,
  onSetMusicEnabled,
  onSetVolume,
}: SoundControlButtonProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 80,
    left: 16,
    width: 288,
  });
  const reduced = Boolean(useReducedMotion());
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const volumeInputId = useId();
  const panelId = useId();

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const margin = 12;
    const desiredWidth = Math.min(288, vw - margin * 2);
    const left = Math.min(
      vw - desiredWidth - margin,
      Math.max(margin, rect.right - desiredWidth),
    );
    const top = Math.min(window.innerHeight - 280, Math.max(margin, rect.bottom + 10));
    setCoords({ top, left, width: desiredWidth });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleReposition = () => updatePosition();

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const volPct = Math.round(settings.volume * 100);
  const StatusIcon = isMuted ? VolumeX : settings.volume < 0.45 ? Volume1 : Volume2;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        data-testid="sound-settings-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={isMuted ? 'Sound settings (currently muted)' : `Sound settings (${volPct}% volume)`}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
          isMuted
            ? 'border-rose-300/80 dark:border-rose-400/45 bg-rose-500/12 text-rose-700 dark:text-rose-200 hover:bg-rose-500/18'
            : 'border-violet-200 dark:border-violet-200/[0.18] bg-white/88 dark:bg-white/[0.07] text-slate-800 dark:text-slate-100 hover:bg-violet-50 dark:hover:bg-white/[0.13]'
        }`}
      >
        <StatusIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline whitespace-nowrap">
          {isMuted ? 'Muted' : settings.musicEnabled ? 'Sound + Music' : 'Sound'}
        </span>
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                id={panelId}
                role="dialog"
                aria-label="Audio settings"
                data-testid="sound-settings-popover"
                style={{ top: coords.top, left: coords.left, width: coords.width }}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="fixed z-50 rounded-2xl border border-violet-200 dark:border-violet-300/30 bg-white dark:bg-[#140f36] shadow-[0_24px_56px_-14px_rgba(30,18,75,0.68)] p-4 space-y-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                    Sound Settings
                  </span>
                  <span
                    className={`text-[11px] font-bold ${
                      isMuted ? 'text-rose-600 dark:text-rose-300' : 'text-emerald-600 dark:text-cyan-300'
                    }`}
                  >
                    {isMuted ? 'All Audio Off' : `${volPct}% Volume`}
                  </span>
                </div>

                {/* Sound Effects Toggle */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-violet-500/12 dark:bg-violet-400/18 text-violet-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      {settings.sfxEnabled ? (
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Sound Effects
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-indigo-200/70">
                        Answers, lines &amp; timer
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.sfxEnabled}
                    aria-label="Toggle sound effects"
                    data-testid="toggle-sfx-btn"
                    onClick={() => onSetSfxEnabled(!settings.sfxEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      settings.sfxEnabled
                        ? 'bg-gradient-to-r from-violet-500 to-cyan-500'
                        : 'bg-slate-300 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                        settings.sfxEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Background Music Toggle (Independent of SFX) */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-cyan-500/12 dark:bg-cyan-400/18 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Background Music
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-indigo-200/70">
                        Soft focus melody
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.musicEnabled}
                    aria-label="Toggle background music"
                    data-testid="toggle-music-btn"
                    onClick={() => onSetMusicEnabled(!settings.musicEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      settings.musicEnabled
                        ? 'bg-gradient-to-r from-violet-500 to-cyan-500'
                        : 'bg-slate-300 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                        settings.musicEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Adjustable Volume Slider */}
                <div className="pt-2 border-t border-violet-200/70 dark:border-white/[0.10] space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={volumeInputId}
                      className="text-xs font-extrabold text-slate-900 dark:text-white"
                    >
                      Volume
                    </label>
                    <span
                      data-testid="sound-volume-label"
                      className="font-mono text-xs font-bold tabular-nums text-violet-600 dark:text-cyan-300"
                    >
                      {volPct}%
                    </span>
                  </div>
                  <input
                    id={volumeInputId}
                    data-testid="sound-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={volPct}
                    onChange={(e) => onSetVolume(Number(e.target.value) / 100)}
                    className="w-full h-2 rounded-full accent-violet-500 dark:accent-cyan-400 cursor-pointer bg-violet-200/70 dark:bg-white/15"
                  />
                  <p className="text-[11px] font-medium text-slate-500 dark:text-indigo-200/65">
                    Saved automatically on this device. Effects and music work independently.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
