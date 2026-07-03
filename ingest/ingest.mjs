#!/usr/bin/env node
// Slika integrama -> puzzles/<id>.json + azuriran puzzles/index.json.
// Upotreba:  node ingest.mjs <putanja-do-slike> [--id custom-slug]
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5";
const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const PUZZLES_DIR = path.join(REPO_ROOT, "puzzles");
const INDEX_PATH = path.join(PUZZLES_DIR, "index.json");

const MEDIA_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
    categories: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          items: { type: "array", items: { type: "string" } },
        },
        required: ["id", "label", "items"],
        additionalProperties: false,
      },
    },
    clues: { type: "array", items: { type: "string" } },
    // Pozicioni redovi: solution_rows[i][j] = stavka kategorije categories[j] u i-tom redu resenja.
    solution_rows: {
      type: "array",
      items: { type: "array", items: { type: "string" } },
    },
  },
  required: ["title", "difficulty", "categories", "clues", "solution_rows"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `Transkribuješ logičku mozgalicu (integram, tip Einstein/zebra puzzle) sa slike u strukturiran JSON.

Zadaci u OVOM pozivu:
1. Pročitaj sa slike: naslov, kategorije (redom kako se pojavljuju u tabeli/gridu), stavke svake kategorije, i numerisane clue-ove (tekstualne natuknice, obično u posebnom obeleženom okviru pored/ispod tabele).
2. Izlaz UVEK piši latinicom, bez obzira da li je original na latinici ili ćirilici.
3. Ako je izvorni sadržaj na engleskom ili nekom drugom jeziku, PREVEDI naslov, nazive kategorija, stavke i clue-ove na srpski. Rešenje mora koristiti identične prevedene stavke.
4. Ako slika sadrži rukom pisane oznake (X, O, kvačice) već upisane u tabeli — to je rešenje ranijeg čitaoca, NE deo zagonetke. Potpuno ih ignoriši; koristi samo štampani tekst (kategorije, stavke, clue-ovi) i sam reši zagonetku od nule, ne oslanjajući se na rukom upisane znakove.
5. Ako slika nema poseban naslov zagonetke (samo generičko zaglavlje sekcije, npr. "Integram" ili "Logička mozgalica"), smisli kratak opisni naslov na osnovu teme/sadržaja zagonetke.
6. Svakoj kategoriji dodeli kratak id: jedna reč, mala slova, bez dijakritika (npr. "igrac", "grad", "vreme").
7. Reši zagonetku koristeći clue-ove logičkom dedukcijom (standardna zebra-puzzle logika). Ako slika sadrži tačno numerisane clue-ove ali izgled ili kvalitet fotografije otežava čitanje nekog dela, pažljivo rekonstruiši tekst pre nego što počneš da rešavaš.
8. Vrati rešenje kao solution_rows: niz redova, gde je red i "istinita linija" broj i — niz stavki, jedna po kategoriji, U ISTOM REDOSLEDU kategorija kao u polju categories. Broj redova mora biti jednak broju stavki po kategoriji (bijekcija: svaka stavka svake kategorije pojavljuje se tačno jednom u solution_rows).
9. Proceni težinu (difficulty: "easy" | "medium" | "hard") na osnovu broja kategorija, broja stavki i složenosti dedukcije potrebne da se zagonetka reši.

Svaki element polja clues mora biti JEDNA čista, kompletna rečenica-natuknica — bez meta-komentara, bez fragmenata, bez razmišljanja naglas o formatu odgovora.

Sve kategorije moraju imati isti broj stavki. Nema duplikata unutar jedne kategorije.`;

function slugify(text) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseArgs(argv) {
  const args = { imagePath: null, id: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--id") {
      args.id = argv[++i];
    } else if (!args.imagePath) {
      args.imagePath = argv[i];
    }
  }
  return args;
}

async function callModel(imagePath) {
  const ext = path.extname(imagePath).toLowerCase();
  const mediaType = MEDIA_TYPES[ext];
  if (!mediaType) {
    throw new Error(`Nepodržan format slike: ${ext} (podržano: ${Object.keys(MEDIA_TYPES).join(", ")})`);
  }

  const imageData = (await readFile(imagePath)).toString("base64");
  const client = new Anthropic();

  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 24000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema: RESPONSE_SCHEMA } },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageData } },
          { type: "text", text: "Transkribuj, prevedi ako treba, reši i proceni težinu ove zagonetke." },
        ],
      },
    ],
  });
  const response = await stream.finalMessage();

  if (response.stop_reason === "refusal") {
    throw new Error("Model je odbio zahtev (stop_reason: refusal).");
  }
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) {
    const blockTypes = response.content.map((b) => b.type).join(", ") || "(prazno)";
    throw new Error(
      `Model nije vratio tekstualni JSON odgovor (stop_reason: ${response.stop_reason}, blokovi: ${blockTypes}). ` +
        `Verovatno je ponestalo max_tokens pre finalnog izlaza — pokušaj ponovo ili povećaj max_tokens.`
    );
  }
  return JSON.parse(textBlock.text);
}

function buildPuzzle(raw, idOverride) {
  const id = idOverride || slugify(raw.title);
  const categories = raw.categories.map((cat) => ({ id: cat.id, label: cat.label, items: cat.items }));
  const solution = raw.solution_rows.map((row) => {
    const line = {};
    categories.forEach((cat, idx) => {
      line[cat.id] = row[idx];
    });
    return line;
  });

  return {
    id,
    title: raw.title,
    difficulty: raw.difficulty,
    categories,
    clues: raw.clues,
    solution,
  };
}

function validatePuzzle(puzzle) {
  const errors = [];
  const n = puzzle.categories[0]?.items.length;

  for (const cat of puzzle.categories) {
    if (cat.items.length !== n) {
      errors.push(`Kategorija "${cat.id}" ima ${cat.items.length} stavki, očekivano ${n}.`);
    }
    const unique = new Set(cat.items);
    if (unique.size !== cat.items.length) {
      errors.push(`Kategorija "${cat.id}" ima duplikate.`);
    }
  }

  if (puzzle.solution.length !== n) {
    errors.push(`Rešenje ima ${puzzle.solution.length} redova, očekivano ${n}.`);
  }

  for (const cat of puzzle.categories) {
    const usedInSolution = puzzle.solution.map((line) => line[cat.id]);
    const usedSet = new Set(usedInSolution);
    if (usedSet.size !== usedInSolution.length) {
      errors.push(`Rešenje ponavlja neku stavku kategorije "${cat.id}".`);
    }
    for (const item of cat.items) {
      if (!usedSet.has(item)) {
        errors.push(`Stavka "${item}" (kategorija "${cat.id}") se ne pojavljuje u rešenju.`);
      }
    }
  }

  return errors;
}

function printSummary(puzzle) {
  console.log(`\n=== ${puzzle.title} (${puzzle.id}) — ${puzzle.difficulty} ===\n`);
  for (const cat of puzzle.categories) {
    console.log(`${cat.label} [${cat.id}]: ${cat.items.join(", ")}`);
  }
  console.log(`\nClue-ovi (${puzzle.clues.length}):`);
  puzzle.clues.forEach((c, i) => console.log(`  ${i + 1}. ${c}`));
  console.log("\nRešenje:");
  for (const line of puzzle.solution) {
    console.log(`  ${puzzle.categories.map((c) => line[c.id]).join(" | ")}`);
  }
  console.log("");
}

async function updateIndex(puzzle) {
  let index = [];
  try {
    index = JSON.parse(await readFile(INDEX_PATH, "utf8"));
  } catch {
    index = [];
  }

  const entry = {
    id: puzzle.id,
    title: puzzle.title,
    categories_count: puzzle.categories.length,
    difficulty: puzzle.difficulty,
  };

  const existingIdx = index.findIndex((p) => p.id === puzzle.id);
  if (existingIdx >= 0) index[existingIdx] = entry;
  else index.push(entry);

  await writeFile(INDEX_PATH, JSON.stringify(index, null, 2) + "\n", "utf8");
}

async function main() {
  const { imagePath, id } = parseArgs(process.argv.slice(2));
  if (!imagePath) {
    console.error("Upotreba: node ingest.mjs <putanja-do-slike> [--id custom-slug]");
    process.exit(1);
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Nedostaje ANTHROPIC_API_KEY environment varijabla.");
    process.exit(1);
  }

  console.log(`Šaljem sliku modelu (${MODEL})...`);
  const raw = await callModel(imagePath);
  const puzzle = buildPuzzle(raw, id);

  const errors = validatePuzzle(puzzle);
  printSummary(puzzle);

  if (errors.length > 0) {
    console.error("Validacija NIJE prošla:");
    errors.forEach((e) => console.error(`  - ${e}`));
    console.error("\nJSON NIJE sačuvan. Ispravi ručno ili pokušaj ponovo.");
    process.exit(1);
  }

  const outPath = path.join(PUZZLES_DIR, `${puzzle.id}.json`);
  await writeFile(outPath, JSON.stringify(puzzle, null, 2) + "\n", "utf8");
  await updateIndex(puzzle);

  console.log(`Validacija OK. Sačuvano: ${path.relative(REPO_ROOT, outPath)}`);
  console.log(`Ažuriran: ${path.relative(REPO_ROOT, INDEX_PATH)}`);
  console.log("\nUporedi ispis iznad sa slikom pre commit-a.");
}

main().catch((err) => {
  console.error("Greška:", err.message);
  process.exitCode = 1;
});
