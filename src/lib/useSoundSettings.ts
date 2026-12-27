import { useCallback, useEffect, useState } from 'react';
import {
  applyLiveVolume,
  bindAudioUnlock,
  loadSoundSettings,
  playTogglePreviewSound,
  saveSoundSettings,
  setBackgroundMusicActive,
  stopAllTimerSounds,
  subscribeSoundSettings,
  type SoundSettings,
} from './sound.ts';

/**
 * Shared React hook managing persisted sound effects, background music, and volume
 * independently across Solo and Multiplayer Sudoku screens.
 */
export function useSoundSettings(musicAllowed: boolean) {
  const [settings, setSettings] = useState<SoundSettings>(() => loadSoundSettings());

  // Unlock Web Audio cleanly on first user gesture and stay synced with storage/other controls
  useEffect(() => {
    bindAudioUnlock();
    return subscribeSoundSettings((next) => {
      setSettings(next);
      applyLiveVolume(next.volume);
    });
  }, []);

  // Keep optional calm background music synchronized independently of SFX mute
  useEffect(() => {
    setBackgroundMusicActive(musicAllowed && settings.musicEnabled && settings.volume > 0.001);
    return () => {
      setBackgroundMusicActive(false);
    };
  }, [musicAllowed, settings.musicEnabled, settings.volume]);

  // Immediately cancel scheduled timer alerts on unmount
  useEffect(() => {
    return () => {
      stopAllTimerSounds();
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<SoundSettings>) => {
    setSettings((prev) => {
      const next = saveSoundSettings({ ...prev, ...patch });
      applyLiveVolume(next.volume);
      return next;
    });
  }, []);

  const setSfxEnabled = useCallback(
    (enabled: boolean) => {
      updateSettings({ sfxEnabled: enabled });
      if (enabled) {
        playTogglePreviewSound();
      } else {
        stopAllTimerSounds();
      }
    },
    [updateSettings],
  );

  const setMusicEnabled = useCallback(
    (enabled: boolean) => {
      updateSettings({ musicEnabled: enabled });
    },
    [updateSettings],
  );

  const setVolume = useCallback(
    (volume: number) => {
      updateSettings({ volume });
    },
    [updateSettings],
  );

  const isMuted = (!settings.sfxEnabled && !settings.musicEnabled) || settings.volume <= 0.001;

  return {
    settings,
    isMuted,
    setSfxEnabled,
    setMusicEnabled,
    setVolume,
  };
}
