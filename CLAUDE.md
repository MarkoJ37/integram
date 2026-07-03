# Integram — logička mozgalica (web app za ličnu upotrebu)

## Šta je ovo
Web app za igranje "integrama" — logičkih mozgalica tipa Einstein/zebra puzzle,
kakve izlaze u enigmatskim časopisima (Razbibriga i sl.). Zagonetka ima 3-5
kategorija (npr. IGRAČ, PROTIVNIK, VRIJEME, PRVENSTVO), tabelu ukrštanja i
numerisane tekstualne clue-ove. Igrač popunjava tabelu sa X (nije) i O (jeste)
dok ne dedukuje kompletno rešenje.

Lična upotreba, jedan korisnik, minimum troškova. Nema naloga, nema baze,
nema backend-a.

## Arhitektura
- **Čista statika**: HTML + CSS + vanilla JS (bez frameworka, bez build stepa).
- Zagonetke su JSON fajlovi u `puzzles/`, plus `puzzles/index.json` (lista).
- Hosting: **GitHub Pages** (repo sa Pages uključenim, deploy = git push).
  Lokalno `npx serve` koristiti samo za razvoj i testiranje pre push-a;
  app mora da radi identično u oba okruženja (relativne putanje, bez
  hardkodovanih URL-ova).
- Progres i završene zagonetke u `localStorage`.
- **Nula API poziva u runtime-u.** Sav AI posao se dešava u ingest skripti
  (vidi dole), koja se pokreće ručno na kompu.

## Struktura repo-a
```
/index.html          — app sa burger menijem za izbor zagonetke (vidi Navigacija)
/play.html           — ekran za igranje (ili SPA u index.html, po proceni)
/js/, /css/
/puzzles/index.json  — [{id, title, categories_count, difficulty}]  (difficulty: "easy" | "medium" | "hard")
/puzzles/<id>.json   — pojedinačna zagonetka
/ingest/             — Node ili Python skripta za sliku → JSON (nije deo sajta)
```

## JSON šema zagonetke (puzzles/<id>.json)
```json
{
  "id": "najbrzi-golovi-sp",
  "title": "Najbrži golovi na svjetskim nogometnim prvenstvima",
  "difficulty": "medium",
  "categories": [
    {"id": "igrac", "label": "Igrač",
     "items": ["Pak Seung-Zin", "Hakan Šukur", "Bryan Robson", "Vaclav Mašek", "Ernst Lehner"]},
    {"id": "momcad", "label": "Momčad",
     "items": ["Turska", "Sjeverna Koreja", "Engleska", "Čehoslovačka", "Njemačka"]},
    {"id": "protivnik", "label": "Protivnik",
     "items": ["Južna Koreja", "Portugal", "Francuska", "Austrija", "Meksiko"]},
    {"id": "vrijeme", "label": "Vrijeme",
     "items": ["11. sekunda", "15. sekunda", "23. sekunda", "24. sekunda", "27. sekunda"]},
    {"id": "prvenstvo", "label": "Prvenstvo",
     "items": ["Italija 1934.", "Čile 1962.", "Engleska 1966.", "Španjolska 1982.", "Japan/J. Koreja 2002."]}
  ],
  "clues": [
    "Hakan je iz Turske i nije nastupio na prvenstvu u Italiji.",
    "..."
  ],
  "solution": [
    {"igrac": "Hakan Šukur", "momcad": "Turska", "protivnik": "Južna Koreja",
     "vrijeme": "11. sekunda", "prvenstvo": "Japan/J. Koreja 2002."}
  ]
}
```
- `solution` je niz od N objekata (N = broj stavki po kategoriji), svaki objekat
  je jedna kompletna "linija" rešenja preko svih kategorija.
- Prva kategorija u nizu je "primarna" (leva osa tabele); grid se renderuje kao
  klasična logic-grid tabela ukrštanja svih parova kategorija.

## Gameplay pravila
- Klik na polje ciklira stanje: **prazno → X → O → prazno**.
- Kad se u jednom redu/koloni bloka postavi O, app automatski popunjava X u
  ostatak tog reda i kolone unutar istog bloka (standardno logic-grid ponašanje).
  Auto-X se vizuelno razlikuju od ručnih i brišu se ako se O ukloni.
- Clue-ovi su prikazani pored/ispod tabele kao statična numerisana lista,
  bez interakcije.
- **Hint dugme**: otkriva jedno tačno polje iz `solution`. Prioritet: (1) ispravi
  polje koje je igrač pogrešno postavio, (2) inače popuni jedno prazno O.
  Otkriveno polje se zaključava i vizuelno označi. Broji se koliko je hintova
  iskorišćeno.
- **Provera**: dugme "Proveri" oboji netačna polja. Kad je tabela kompletna i
  tačna → ekran pobede + upis u završene.
- Progres (stanje svih polja + broj hintova) se čuva u
  localStorage po `id`-u zagonetke, automatski na svaku promenu.
- Progres je **per-device** (localStorage): fon i komp imaju odvojenu
  evidenciju i to je prihvaćeno ponašanje. Ne implementirati nikakav sync.
  Eventualni export/import progresa je v2, ne MVP.

## Navigacija (burger meni)
- Hamburger ikonica (tri crtice) gore levo; otvara meni/drawer sa leve strane.
- Meni grupiše zagonetke u tri sekcije po težini: **Lako / Srednje / Teško**
  (iz `difficulty` polja u index.json).
- Status svake zagonetke u meniju (izveden iz localStorage):
  - **Rešeno** — naslov zelenim slovima.
  - **U toku** — bar jedno polje popunjeno, a nije rešeno: običan naslov +
    indikator pored imena (npr. tačka ili "…" ikonica).
  - **Netaknuto** — običan naslov, bez indikatora.
- Klik na zagonetku je otvara; klik van menija ili na X zatvara meni.
- Na prvom otvaranju appa, ako nijedna zagonetka nije u toku, otvori meni
  (ili poslednju igranu zagonetku ako postoji).

## UI/UX zahtevi
- **Mobile-first**: na telefonu cela tabela + clue-ovi moraju da stanu na ekran
  bez horizontalnog skrola u početnom prikazu; pinch-zoom i pan moraju da rade
  (ne gasiti viewport zoom). Na desktopu isto — sve staje, zum radi.
- Polja dovoljno velika za prst; touch target min 32px u zumiranom stanju.
- **Onboarding popup na prvom otvaranju zagonetke**: kratko uputstvo —
  1 klik = X (nije), još jedan klik = O (jeste), treći briše; šta radi hint;
  šta radi provera. Dugme "Ne prikazuj više" (localStorage flag), plus "?" ikonica
  da se popup pozove ponovo.
- Jezik interfejsa: srpski.

## Dizajn (obavezan pravac)
- Tamna tema kao default. Jedna neutralna tamna pozadina + jedna akcentna boja.
  Bez senki, gradijenata i dekoracije. Sistemski font stack (bez web fontova).
- Tabela je centralni element: tanke linije mreže, deblje linije između blokova
  kategorija (kao u štampanom integramu). Zaglavlja kategorija/stavki čitljiva
  i na malom ekranu (rotiran tekst gde treba, kao na papiru).
- Oznake: O u akcentnoj zelenoj; ručni X prigušeno sivo; auto-X još bleđi od
  ručnih; hint-otkrivena polja sa suptilnom žućkastom pozadinom; netačna polja
  (posle "Proveri") crveni okvir.
- Clue-ovi ispod tabele kao numerisana lista.
- Kontrast dovoljan za igranje napolju na suncu i u tamnoj temi.

## Ingest skripta (`ingest/`)
- CLI skripta: input = slika zagonetke (screenshot, sken, fotka), output =
  validan `puzzles/<id>.json` + update `index.json`.
- Koristi Anthropic API (vision): model transkribuje kategorije, stavke i
  clue-ove, zatim reši zagonetku i vrati rešenje. Prompt mora da zahteva čist
  JSON po šemi gore.
- Model u istom pozivu **procenjuje težinu** ("easy" / "medium" / "hard") na
  osnovu broja kategorija/stavki i složenosti dedukcije, i upisuje je u JSON.
- Ako je izvorna zagonetka na engleskom (npr. Brainzilla), model je u istom
  pozivu prevodi na srpski (kategorije, stavke, clue-ove); rešenje mora da
  koristi identične prevedene stavke.
- Skripta zatim programski validira: broj stavki konzistentan po kategorijama,
  rešenje je bijekcija (svaka stavka tačno jednom), nema duplikata.
- Ispiše rezultat pregledno za ručni QA (čovek poredi sa slikom pre commit-a).
- API ključ iz env varijable (`ANTHROPIC_API_KEY`), nikad u kodu.

## Van scope-a (ne raditi bez dogovora)
- Multiplayer, nalozi, backend, baza.
- AI pozivi u runtime-u (uključujući "AI generisani šesti clue" — to je
  eventualni v2, ne MVP).
- Automatski scraper sajtova — zagonetke se ubacuju ručno kroz ingest skriptu.
- Generisanje novih zagonetki.

## Stil rada
- Direktno, bez suvišnih pitanja — ako nešto nije definisano, izaberi razumno
  rešenje i navedi ga u jednoj rečenici.
- Male, čitljive funkcije; bez dependency-ja osim ako su zaista potrebni.
- Posle svake veće izmene: kratko uputstvo kako da se testira lokalno.
