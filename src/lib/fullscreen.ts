type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
};

export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? doc.msFullscreenElement ?? null;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement;
  const hasMethod =
    typeof root.requestFullscreen === 'function' ||
    typeof root.webkitRequestFullscreen === 'function' ||
    typeof root.msRequestFullscreen === 'function';
  if (!hasMethod) return false;
  if (typeof doc.fullscreenEnabled === 'boolean') return doc.fullscreenEnabled;
  if (typeof doc.webkitFullscreenEnabled === 'boolean') return doc.webkitFullscreenEnabled;
  return true;
}

export async function enterFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (getFullscreenElement()) return true;
  const root = document.documentElement as FullscreenElement;
  try {
    if (typeof root.requestFullscreen === 'function') {
      await root.requestFullscreen();
    } else if (typeof root.webkitRequestFullscreen === 'function') {
      await root.webkitRequestFullscreen();
    } else if (typeof root.msRequestFullscreen === 'function') {
      await root.msRequestFullscreen();
    } else {
      return false;
    }
    return Boolean(getFullscreenElement());
  } catch {
    return false;
  }
}

export async function exitFullscreenSafe(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  if (!getFullscreenElement()) return;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    } else if (typeof doc.msExitFullscreen === 'function') {
      await doc.msExitFullscreen();
    }
  } catch {
    // Ignore browser rejection
  }
}

export function subscribeFullscreenChange(handler: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const events = ['fullscreenchange', 'webkitfullscreenchange', 'MSFullscreenChange'] as const;
  for (const name of events) {
    document.addEventListener(name, handler);
  }
  return () => {
    for (const name of events) {
      document.removeEventListener(name, handler);
    }
  };
}

const fallbackAllowedRooms = new Set<string>();

export function markFullscreenFallbackAllowed(roomCode: string): void {
  fallbackAllowedRooms.add(roomCode);
}

export function hasFullscreenFallbackAllowed(roomCode: string): boolean {
  return fallbackAllowedRooms.has(roomCode);
}
