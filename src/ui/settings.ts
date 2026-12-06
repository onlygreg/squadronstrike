const KEY = 'rf.settings';
interface Settings { muted: boolean; shake: boolean; fps: boolean; tipsSeen: Record<string, boolean> }
function load(): Settings {
  try {
    return { muted: false, shake: true, fps: false, tipsSeen: {}, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { muted: false, shake: true, fps: false, tipsSeen: {} };
  }
}
export const settings: Settings = typeof localStorage !== 'undefined' ? load() : { muted: true, shake: false, fps: false, tipsSeen: {} };
export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* private mode */
  }
}
