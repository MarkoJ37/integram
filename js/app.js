import {
  getProgress,
  saveProgress,
  emptyProgress,
  getSettings,
  setSetting,
  getLastPlayedId,
  setLastPlayedId,
} from "./storage.js";
import { loadPuzzleIndex, renderMenu } from "./menu.js";
import { renderGrid } from "./renderGrid.js";
import { buildSolutionIndex, toggleCell, applyHint, findWrongCells, isSolved } from "./grid.js";

const els = {
  burgerBtn: document.getElementById("burger-btn"),
  helpBtn: document.getElementById("help-btn"),
  drawer: document.getElementById("drawer"),
  drawerOverlay: document.getElementById("drawer-overlay"),
  drawerClose: document.getElementById("drawer-close"),
  menuList: document.getElementById("menu-list"),
  emptyState: document.getElementById("empty-state"),
  playScreen: document.getElementById("play-screen"),
  puzzleTitle: document.getElementById("puzzle-title"),
  puzzleDifficulty: document.getElementById("puzzle-difficulty"),
  gridContainer: document.getElementById("grid-container"),
  cluesList: document.getElementById("clues-list"),
  checkBtn: document.getElementById("check-btn"),
  hintBtn: document.getElementById("hint-btn"),
  hintCount: document.getElementById("hint-count"),
  onboardingModal: document.getElementById("onboarding-modal"),
  onboardingDismiss: document.getElementById("onboarding-dismiss"),
  onboardingNeverShow: document.getElementById("onboarding-never-show"),
  winOverlay: document.getElementById("win-overlay"),
  winClose: document.getElementById("win-close"),
};

let puzzleIndex = [];
let currentPuzzle = null;
let currentProgress = null;
let currentSolutionIndex = null;
let currentGridState = null;

function openDrawer() {
  els.drawer.classList.add("is-open");
  els.drawerOverlay.classList.add("is-open");
}

function closeDrawer() {
  els.drawer.classList.remove("is-open");
  els.drawerOverlay.classList.remove("is-open");
}

async function refreshMenu() {
  renderMenu(els.menuList, puzzleIndex, currentPuzzle && currentPuzzle.id, selectPuzzle);
}

function showOnboardingIfNeeded() {
  const settings = getSettings();
  if (!settings.onboardingSeen) {
    els.onboardingModal.classList.add("is-open");
  }
}

function normalizeProgress(progress) {
  if (!progress.hints) progress.hints = {};
  if (!progress.cells) progress.cells = {};
  return progress;
}

function renderClues(puzzle) {
  els.cluesList.innerHTML = "";
  puzzle.clues.forEach((clue) => {
    const li = document.createElement("li");
    li.textContent = clue;
    els.cluesList.appendChild(li);
  });
}

function persistAndCheckWin() {
  saveProgress(currentPuzzle.id, currentProgress);
  if (!currentProgress.completed && isSolved(currentGridState.bandsInfo, currentSolutionIndex, currentProgress)) {
    currentProgress.completed = true;
    currentProgress.completedAt = new Date().toISOString();
    saveProgress(currentPuzzle.id, currentProgress);
    els.winOverlay.classList.add("is-open");
  }
  refreshMenu();
}

function onCellClick(rowCat, rowIdx, colCat, colIdx) {
  toggleCell(currentProgress, rowCat, rowIdx, colCat, colIdx);
  rerenderGrid();
  persistAndCheckWin();
}

function rerenderGrid() {
  currentGridState = renderGrid(els.gridContainer, currentPuzzle, currentProgress, onCellClick);
}

function onCheck() {
  const wrongKeys = findWrongCells(currentGridState.bandsInfo, currentSolutionIndex, currentProgress);
  for (const key of wrongKeys) {
    const td = currentGridState.cellElements.get(key);
    if (td) td.classList.add("is-wrong");
  }
}

function onHint() {
  const revealed = applyHint(currentGridState.bandsInfo, currentSolutionIndex, currentProgress);
  if (!revealed) return;
  els.hintCount.textContent = String(currentProgress.hintsUsed || 0);
  rerenderGrid();
  persistAndCheckWin();
}

async function selectPuzzle(puzzleId) {
  const res = await fetch(`puzzles/${puzzleId}.json`);
  if (!res.ok) throw new Error(`Ne mogu da učitam zagonetku ${puzzleId}.`);
  currentPuzzle = await res.json();
  currentProgress = normalizeProgress(getProgress(puzzleId) || emptyProgress());
  if (!currentProgress.startedAt) currentProgress.startedAt = new Date().toISOString();
  currentSolutionIndex = buildSolutionIndex(currentPuzzle);

  setLastPlayedId(puzzleId);

  els.emptyState.hidden = true;
  els.playScreen.hidden = false;
  els.puzzleTitle.textContent = currentPuzzle.title;
  els.puzzleDifficulty.textContent = DIFFICULTY_LABELS[currentPuzzle.difficulty] || "";
  els.hintCount.textContent = String(currentProgress.hintsUsed || 0);
  renderClues(currentPuzzle);
  rerenderGrid();

  closeDrawer();
  await refreshMenu();
  showOnboardingIfNeeded();
}

const DIFFICULTY_LABELS = { easy: "Lako", medium: "Srednje", hard: "Teško" };

function wireStaticEvents() {
  els.burgerBtn.addEventListener("click", openDrawer);
  els.drawerClose.addEventListener("click", closeDrawer);
  els.drawerOverlay.addEventListener("click", closeDrawer);
  els.helpBtn.addEventListener("click", () => els.onboardingModal.classList.add("is-open"));

  els.onboardingDismiss.addEventListener("click", () => {
    els.onboardingModal.classList.remove("is-open");
  });
  els.onboardingNeverShow.addEventListener("click", () => {
    setSetting("onboardingSeen", true);
    els.onboardingModal.classList.remove("is-open");
  });

  els.checkBtn.addEventListener("click", onCheck);
  els.hintBtn.addEventListener("click", onHint);

  els.winClose.addEventListener("click", () => {
    els.winOverlay.classList.remove("is-open");
  });
}

async function init() {
  wireStaticEvents();
  puzzleIndex = await loadPuzzleIndex();
  await refreshMenu();

  const lastId = getLastPlayedId();
  if (lastId && puzzleIndex.some((p) => p.id === lastId)) {
    await selectPuzzle(lastId);
  } else {
    openDrawer();
  }
}

init().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<p class="fatal-error">Greška pri učitavanju: ${err.message}</p>`;
});
