import { getPuzzleStatus } from "./storage.js";

const DIFFICULTY_LABELS = { easy: "Lako", medium: "Srednje", hard: "Teško" };
const DIFFICULTY_ORDER = ["easy", "medium", "hard"];

export async function loadPuzzleIndex() {
  const res = await fetch("puzzles/index.json");
  if (!res.ok) throw new Error("Ne mogu da učitam listu zagonetki.");
  return res.json();
}

function groupByDifficulty(puzzles) {
  const groups = { easy: [], medium: [], hard: [] };
  for (const puzzle of puzzles) {
    (groups[puzzle.difficulty] || (groups[puzzle.difficulty] = [])).push(puzzle);
  }
  return groups;
}

function buildEntry(puzzle, currentId, onSelect) {
  const li = document.createElement("li");
  li.className = "menu-entry";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-entry-button";
  if (puzzle.id === currentId) button.classList.add("is-current");

  const status = getPuzzleStatus(puzzle.id);
  button.classList.add(`status-${status}`);

  const title = document.createElement("span");
  title.className = "menu-entry-title";
  title.textContent = puzzle.title;
  button.appendChild(title);

  if (status === "in-progress") {
    const dot = document.createElement("span");
    dot.className = "menu-entry-indicator";
    dot.title = "U toku";
    dot.textContent = "…";
    button.appendChild(dot);
  }

  button.addEventListener("click", () => onSelect(puzzle.id));
  li.appendChild(button);
  return li;
}

export function renderMenu(container, puzzles, currentId, onSelect) {
  container.innerHTML = "";
  const groups = groupByDifficulty(puzzles);

  for (const difficulty of DIFFICULTY_ORDER) {
    const items = groups[difficulty];
    if (!items || items.length === 0) continue;

    const section = document.createElement("section");
    section.className = "menu-section";

    const heading = document.createElement("h3");
    heading.textContent = DIFFICULTY_LABELS[difficulty];
    section.appendChild(heading);

    const list = document.createElement("ul");
    list.className = "menu-list";
    for (const puzzle of items) {
      list.appendChild(buildEntry(puzzle, currentId, onSelect));
    }
    section.appendChild(list);
    container.appendChild(section);
  }
}
