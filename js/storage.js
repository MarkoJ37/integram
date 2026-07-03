const PROGRESS_PREFIX = "integram:progress:";
const SETTINGS_KEY = "integram:settings";
const LAST_PLAYED_KEY = "integram:lastPlayed";

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getProgress(puzzleId) {
  return readJSON(PROGRESS_PREFIX + puzzleId, null);
}

export function saveProgress(puzzleId, progress) {
  writeJSON(PROGRESS_PREFIX + puzzleId, progress);
}

export function emptyProgress() {
  return { cells: {}, hintsUsed: 0, completed: false, startedAt: null, completedAt: null };
}

// Status derived from progress, used by the burger menu.
export function getPuzzleStatus(puzzleId) {
  const progress = getProgress(puzzleId);
  if (!progress) return "untouched";
  if (progress.completed) return "completed";
  const hasAnyCell = Object.keys(progress.cells).length > 0;
  return hasAnyCell ? "in-progress" : "untouched";
}

export function getSettings() {
  return readJSON(SETTINGS_KEY, { onboardingSeen: false });
}

export function setSetting(key, value) {
  const settings = getSettings();
  settings[key] = value;
  writeJSON(SETTINGS_KEY, settings);
}

export function getLastPlayedId() {
  return localStorage.getItem(LAST_PLAYED_KEY);
}

export function setLastPlayedId(puzzleId) {
  localStorage.setItem(LAST_PLAYED_KEY, puzzleId);
}
