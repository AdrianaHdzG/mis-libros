<!-- CLAUDE.md: especificación del proyecto e instrucciones de trabajo para Claude Code. Se mantiene al día cuando cambia una decisión. -->

# Project spec: "Mis Libros" (home library web app)

## 1. Purpose
A very simple mobile web app for cataloguing a home library. The main user is a Spanish
speaker, not technical, who uses an iPhone. They want to:
1. Photograph their bookshelves and get the list of books on their phone.
2. In a bookshop, check: "Do I already have this book? Where is it? What is it about?
   Did I read it? Do I have notes?"

SIMPLICITY IS THE MAIN REQUIREMENT. Few screens, big buttons, large text, no clutter.

The project owner tests it first on their own phone. Later only the main user uses it.
It may later be shared with family or made public, so it must not contain anything personal.

## 2. Working rules for Claude Code
- Explain the reasoning/plan first, then implement. Ask when a decision is needed; do not
  assume, extrapolate or skip steps.
- Repo: `AdrianaHdzG/mis-libros` (public).
- Git: never push to main. Push to a branch and say which branch is ready. The owner merges
  and deletes branches. Never open a new branch until the previous one has been merged/closed.
- Commit author: `AdrianaHdzG <193433088+AdrianaHdzG@users.noreply.github.com>` (GitHub private
  email, so no real email appears in the public history).
- Every file starts with a short description header comment (except files whose format does
  not allow comments: `manifest.webmanifest` (JSON), `LICENSE` and the PNG images).
- Keep code simple and readable: plain HTML, CSS and JavaScript. No framework, no build
  step, no npm dependencies unless agreed first. Prefer writing logic inline over many
  small helper functions where that keeps it easy to follow.
- Never use em-dashes in any text (UI text, docs, comments).
- Keep this file updated when a decision changes (see section 13).

## 3. Technology
- Static web app (PWA) hosted on GitHub Pages from the main branch.
  URL: https://adrianahdzg.github.io/mis-libros/ (kept on purpose; a free GitHub organisation
  name or an own domain were considered. Changing the address later means the app starts empty
  at the new address: Exportar, reinstall the icon, Importar, paste the key again.)
- Installed on iPhone via Safari > Compartir > Agregar a inicio (opens full screen, own icon).
  Includes a web app manifest, app icons and apple-touch-icon / iOS meta tags.
- Offline first:
  - Service worker caches all app files so the app opens with no internet.
  - All data stored on the device in IndexedDB.
  - Calls navigator.storage.persist() to reduce the risk of iOS clearing data.
- Works without internet: search, browse bookshelves, open a book, reading status, notes,
  add/edit by hand.
- Needs internet: photo reading (AI), fetching summaries. Once fetched, a summary is stored
  and available offline.
- No backend server. No accounts. No data ever leaves the phone except the API calls below.

## 4. Language
- The UI is in two languages: Spanish (Mexican Spanish, `es`) and English (US English, `en`).
- All UI strings live in ONE file (`textos.js`): one dictionary per language inside `TEXTOS`,
  with exactly the same keys and the same {placeholders}. `IDIOMAS` lists each language with
  its own name (for the switch) and its format for dates and sorting (`es-MX`, `en-US`).
  No text hard-coded in the HTML/JS (only exception: the app name in `index.html` `<title>`
  and the iOS title tag, which iOS reads before JavaScript runs).
- First open: the phone's language decides (English if the phone is set to English, Spanish
  for anything else). Ajustes has an "Idioma / Language" card at the top with two big buttons,
  "Español" and "English" (each in its own language). The choice is saved in localStorage
  (`idioma`), applies by reloading the app, and is not part of the backup.
- The app name stays "Mis Libros" in both languages (the name under the home-screen icon is
  fixed at install time).
- English words: librero = "bookcase", repisa = "shelf"; tabs Search, Bookcases, Scan, Settings.
- Switching the language never changes stored data: books, notes and summaries stay in the
  language they were written in.
- To add another language: copy the `es` block in `textos.js`, translate it, add it to `IDIOMAS`.

## 5. Data model

### Librero (bookshelf), one level only
- id
- nombre (e.g. "Estudio", "Sala", "Recámara"). Names are unique (ignoring accents and case).
- repisas: number of compartments (1 to 99), or null until the user sets it. Compartments are
  numbered 1, 2, 3... per bookshelf.
- Reference photo (optional): a photo of the whole bookshelf with the compartment numbers drawn
  by hand. Resized in the browser (long edge 1600 px, JPEG quality 0.8) and stored in its own
  IndexedDB store `fotos` as `{libreroId, foto (data URL), fecha}`, not inside the bookshelf
  record, so lists do not load the photos.
- Lowering `repisas` asks first ("N libros están en repisas que ya no existirán...") and puts the
  books of compartments that no longer exist in "Sin repisa".
- fechaCreacion
The app starts EMPTY (no preset bookshelves). The user creates them.
"Todos" is NOT a bookshelf: it is the view showing every book.

### Libro (book)
- id
- titulo
- autor (may be empty)
- libreroId
- repisa: compartment number, or null ("Sin repisa")
- fuera: null when the book is in its place. When it is out of the bookshelf:
  `{tipo, detalle, fecha}` with tipo "leyendo" ("Lo estoy leyendo"), "prestado" ("Lo presté")
  or "otro" ("En otro lugar"); detalle is the person (prestado) or the place (otro), optional,
  none for leyendo; a leading "a " is removed from the person ("a Juan" -> "Juan"); fecha is
  set automatically. The book keeps libreroId and repisa while it is out.
- lectura: one of
    "no_leido"        -> label "No leído"
    "leido_recuerdo"  -> label "Leído y lo recuerdo"
    "leido_no_recuerdo" -> label "Leído pero no lo recuerdo"
  default "no_leido"
- notas (free text, "Mis notas")
- porRevisar (boolean): true when the AI was unsure of the reading, so the user can check it
- resumenBD (text or empty) + resumenBDFuente ("Google Books", "Open Library", "no_encontrado"
  when the search found nothing, or empty when never searched)
- resumenBDDescartados (list): first 80 characters of summaries the user rejected with
  "No es este libro", so a new search skips them
- resumenIA (text or empty)
- Editing the title or author clears all summaries (they belonged to the old reading).
- fechaAlta, fechaModificacion

### Ajustes (settings)
- claveIA (the Anthropic API key), stored only on the device (IndexedDB store `ajustes`)

## 6. Screens
Bottom tab bar with 4 tabs: Buscar, Libreros, Escanear, Ajustes.
Buscar is the home screen.

### 6.1 Buscar (home)
- One large search box at the top, focused on open.
- Searches title AND author, across all bookshelves.
- Search ignores accents, upper/lower case, punctuation and extra spaces
  ("pedro paramo" finds "Pedro Páramo"). Partial words match. Every typed word must appear
  in the title or author, in any order ("paramo rulfo" works).
- Results list: title (large), author, bookshelf and compartment ("Estudio, repisa 5" or
  "Estudio, sin repisa"), and a small reading-status badge. Books that are out also show a
  badge in the "fuera" colour: "Prestado a Juan", "Lo estás leyendo", "En: mesa de noche".
- If no results: a clear message "No lo tienes" plus a button "Agregar a mano"
  (the form opens with the searched text as title).
- Tapping a result opens the Libro screen.
- The last search text is kept when coming back to Buscar.

### 6.2 Libro (book detail)
- Title, author, then a large place card at the top:
  - In its place: "Está en: Librero Estudio, repisa 5". Tapping it opens the bookshelf's
    reference photo with "Busca la repisa 5" (or the bookshelf, if it has no photo).
    Buttons "Mover" and "Lo saqué del librero".
  - Out: in a distinct colour (blue), "Fuera del librero: lo presté a Juan, desde el 26 dic 2026",
    smaller "Su lugar: Librero Estudio, repisa 5", and button "Ya lo regresé" (clears fuera).
    If it was "Lo estoy leyendo" and not already marked read, it asks "¿Lo terminaste de leer?";
    yes sets lectura to "leido_recuerdo".
- Mover: a screen with two lists (bookshelf, then its compartments) and one Guardar button, no
  extra question. Changing the bookshelf resets the compartment to "Sin repisa".
- Lo saqué del librero: three large options; "Lo presté" shows "¿A quién?" and "En otro lugar"
  shows "¿Dónde está?" (both optional); "Lo estoy leyendo" asks nothing more.
- Reading status: three large buttons, one selected at a time:
  No leído / Leído y lo recuerdo / Leído pero no lo recuerdo. Saves immediately.
- "Mis notas": large text box, saves automatically (shortly after typing stops, when leaving
  the box, when leaving the screen and when the app goes to the background). Under it:
  a status ("Sin guardar…" while typing, "✓ Guardado" after the automatic save) and a
  "Guardar" button that saves at once, closes the keyboard and shows "✓ Notas guardadas"
  (for reassurance; the automatic save means nothing is lost if it is not tapped).
- Summaries are read-only. "Mis notas" is the only place for the user's own text.
- "De qué trata", placed right after the reading status and before "Mis notas":
  - Summary from the book database, with its source shown and a small link
    "No es este libro" (removes it; the next search skips it).
    If not yet fetched: button "Buscar resumen". If not found: "No se encontró resumen"
    (stored, so it shows offline) with a small link "Buscar de nuevo". If no source answered:
    "No se pudo buscar ahora" and nothing is stored.
  - AI summary: button "Resumen con IA". Before calling, a yes/no dialog asks
    "¿Pedir un resumen a la IA? Usa un poco del crédito de tu cuenta de Anthropic."
    Shown under a clear label "Resumen generado por IA (puede contener errores)".
    If the AI does not know the book: "La IA no conoce este libro", nothing stored.
  - Both summaries are fetched only when the user taps the button (saves cost), then stored.
- If porRevisar is true: a visible note "Revisar título/autor" with buttons "Está bien"
  (confirms) and "Editar". Saving the edit form also clears it.
- Buttons: Editar (title, author, bookshelf, compartment), Eliminar (with confirmation).

### 6.3 Libreros
- List of bookshelves with the number of books in each, plus "Todos" and "Fuera del librero"
  (count) at the top. "Fuera del librero" lists every book that is out, oldest first, with the
  badge, "desde el <fecha>" and "Su lugar: Estudio, repisa 5".
- Button "Nuevo librero".
- Tapping a bookshelf shows its books grouped by compartment ("Repisa 1", "Repisa 2"...),
  alphabetical inside each group. Only compartments that have books are shown, then
  "Sin repisa" at the end with a button "Asignar repisa". Books that are out stay in their group
  with their badge. If the bookshelf has a photo, a button "Ver foto del librero" opens it.
  "Todos" stays one alphabetical list.
- Reference photo screen: full screen, dark, without the tab bar; pinch to zoom, drag to move,
  double tap to zoom in or back out; big "Cerrar" button.
- Asignar repisa: the books without a compartment with checkboxes, one compartment list and the
  button "Poner N libros en la repisa". After saving it stays on the screen with the remaining
  books, so the next compartment can be done right away. If the bookshelf has no number of
  compartments yet, it asks to set one first.
- Bookshelf options: "Editar librero" (name, "Número de repisas" and "Foto del librero" with
  Tomar foto / Elegir foto / Quitar foto), "Eliminar librero".
  - Empty bookshelf: delete after a yes/no confirmation.
  - Bookshelf with books: a screen offers "Mover los libros a otro librero" (choose which)
    or "Eliminar también los libros" (with confirmation), or Cancelar. Moved books get
    "Sin repisa" (compartment numbers belong to each bookshelf). The photo is deleted too.
- Button "Agregar libro a mano" (title, author, bookshelf, compartment). The bookshelf is preselected:
  the one being viewed, otherwise the last one used. If there are no bookshelves yet, the
  form asks to create one first. A new bookshelf can also be created from the form without
  losing what was typed.
- Adding a book that already exists (same normalized title + author) asks for confirmation:
  "Ya tienes este libro (Librero X, repisa N). ¿Agregarlo de todas formas?"

### 6.4 Escanear
1. Choose the bookshelf (required) and the compartment (list from the bookshelf's `repisas`,
   plus "Sin repisa"). Preselect the last ones used (`ultimoLibrero`, `ultimaRepisa` in
   localStorage; the compartment only if it belongs to that bookshelf).
2. Button "Tomar foto" (camera) and "Elegir foto" (photo library).
   Use <input type="file" accept="image/*" capture="environment"> and a second input without capture.
3. Show "Leyendo libros..." while the AI processes.
4. Review list: every detected book as a row with a checkbox (checked by default),
   editable title and author. Rows the AI is unsure about are highlighted and marked
   "Revisar". Books that already exist in the library (normalized title + author match)
   are marked "Ya lo tienes (Estudio, repisa 3)" and unchecked by default.
5. Button "Guardar N libros". Saves to the chosen bookshelf and compartment. Then
   "Siguiente repisa (6)" (same bookshelf, next compartment preselected, not shown after the
   last compartment or for "Sin repisa"), "Escanear otra foto" (same compartment) or "Ver librero".
- One photo at a time (decided; several at once may come later).
- The photo is shown above the review list so titles can be checked against it.
- The review list is kept in memory while the app is open, so switching tabs does not lose it.
- If the user edits the title or author of an unsure row, it counts as reviewed
  (porRevisar=false). Unsure rows not edited are saved with porRevisar=true.
- If there is no API key: show a message explaining photo reading needs a key in Ajustes,
  and offer "Agregar a mano" instead.
- If offline: say that reading photos needs internet.

### 6.5 Ajustes
- API key field (masked), buttons "Guardar" and "Borrar clave", short explanation that the
  key stays only on this phone. On "Guardar" the key is checked with a free call
  (GET /v1/models). An invalid key is not saved. If it cannot be checked (no internet,
  service busy) it is saved anyway with a note.
- "Respaldo":
  - "Exportar" makes `mis-libros-respaldo-AAAA-MM-DD.json` with
    `{app: "mis-libros", formato: 2, version, fecha, libreros, libros, fotos}` (NEVER the API key;
    formato 2 adds repisas, repisa, fuera and the reference photos) and
    opens the iPhone share sheet (Guardar en Archivos, AirDrop...). Where sharing files is not
    available (computers) it downloads the file. The file is prepared when Ajustes opens,
    because iOS only opens the share sheet right after a tap.
  - Shows "Último respaldo: <fecha>" (stored in `ajustes` as `ultimoRespaldo`).
  - "Importar" checks the file is a Mis Libros backup, shows its date and counts, and asks:
    - "Agregar lo que falta": bookshelves matched by id, then by name (ignoring accents and
      case); others are created. A book is skipped if a book with the same id exists, or one
      with the same title and author in the target bookshelf. Nothing existing is changed:
      photos come only with bookshelves that are new to the phone.
    - "Reemplazar todo": after a confirmation, deletes all bookshelves and books and loads the
      file, in one transaction (all or nothing).
    - Then a summary, e.g. "Listo: se agregaron 120 libros y 3 libreros. 5 libros ya estaban."
  - Old backup files (formato 1, without the new fields) still import: missing repisas, repisa
    and fuera become null.
- Number of books stored. App version.

## 7. AI photo reading (Anthropic API)
- Call the Anthropic Messages API directly from the browser with the user's key
  (requires the header anthropic-dangerous-direct-browser-access: true).
- Model: Claude Opus 5.5 (`claude-opus-5-5`), constant `MODELO_IA` in `ia.js` (chosen by the
  owner for best reading of small spine text; roughly US$0.05 to 0.10 per photo).
- All AI code lives in `ia.js`, using plain `fetch()` (no Anthropic SDK: it would need npm or
  an external download). API version header `2026-10-21`.
- Before sending: resize the photo in the browser to a long edge of 2576 px, JPEG quality 0.85
  (2576 px is the most current models use; the old 1568 px limit is outdated).
- The answer is requested with structured output (`output_config.format`, JSON schema
  `{libros: [{titulo, autor, seguro, nota}]}`), effort `medium`, and Anthropic's server-side
  fallback (`fallbacks: "default"`, beta header `server-side-fallback-2026-07-01`) so a wrong
  refusal is retried on another model. Requests time out after 2 minutes.
- Prompt: read every book spine visible in the photo; return ONLY JSON, a list of
  {titulo, autor, seguro: true/false, nota}. Titles in normal capitalisation, not all caps. Rules: list each physical book once; include
  books lying flat on top; if the title is unreadable but the author is readable, return
  titulo "(título ilegible)" ("(unreadable title)" with the app in English, key `tituloIlegible`);
  if partly readable, give the best reading and seguro=false;
  do not invent books from blurred edges; keep titles in the language printed on the spine.
- Parse defensively (strip code fences, handle invalid JSON with a clear error message).
- seguro=false -> porRevisar=true.
- The prompts stay in Spanish; the language of the AI's notes and of the AI summary follows the
  app language (key `idiomaParaIA` in `textos.js`: "español de México" / "inglés de Estados Unidos").
- AI summary (`resumirConIA` in `ia.js`): separate call with title + author, same model
  (Opus 5.5), effort `low`, structured output `{conoce, resumen}`. Asks for a short summary in
  the app's language (3 to 5 sentences, no spoilers), and conoce=false if it does not know the book
  rather than invent one. Roughly US$0.01 to 0.02 per summary.
- Show friendly errors (in the app's language) for: invalid key, no credit, spend limit reached, service
  busy, refusal, unreadable answer, no internet, timeout.

## 8. Book database summary
- Free sources, no key, code in `resumen.js`. Order with the app in Spanish: Google Books
  restricted to Spanish, then Open Library (search, then the work's description), then Google
  Books in any language. With the app in English: Open Library, then Google Books in any
  language. Found text is shown as is, in whatever language it is (the AI button gives one in
  the app's language).
- A result is accepted only if one title contains the other as whole words and, when the
  book has an author, the author's surname appears among the result's authors.
- HTML, Markdown links and Open Library's "----" notes are removed from the text.
- Many old Spanish editions will not be found: show "No se encontró resumen", no error.

## 9. Look and feel
- Large text (base 19 px), large tap targets (buttons at least 54 px tall), high contrast,
  simple layout.
- Calm, neutral colours defined as CSS variables at the top of `estilos.css`:
  warm off-white background, near-black text, muted green accent.
- Must look right on iPhone (safe areas, no zoom on input focus: inputs at least 16 px).

## 10. Build order (one branch per round)
1. Core: app shell, manifest, service worker, IndexedDB, Libreros (create/rename/delete),
   add book by hand, Libro screen with reading status and notes, Buscar. (branch `ronda-1-base`, merged)
2. Escanear with AI photo reading and the review list, Ajustes with the API key.
   (branch `ronda-2-escanear`, merged)
3. Summaries: database summary and AI summary. (branch `ronda-3-resumenes`, merged)
4. Respaldo (export/import), polish, testing on iPhone. (branch `ronda-4-respaldo`, merged)
5. Loading the main user's library: decided (B), the owner scans the books through the app
   (this also tests it). Fixes found while scanning go in later branches.
6. Compartments ("repisas"), reference photo per bookshelf, "Mover", books taken out of the
   bookshelf ("Fuera del librero"), "Asignar repisa", "Siguiente repisa" in Escanear, backup
   formato 2. Database upgraded to version 2 (branch `ronda-6-repisas`, version 0.5.0, merged).
7. English version and language switch in Ajustes (branch `ronda-7-idiomas`, version 0.6.0).
   No database change.

After each round: give the branch name, what changed, and what to test on the phone.

## 11. Open items (ask when we get there)
- Languages beyond Spanish and English (only if asked).

## 12. Setup steps for the owner (remind when relevant)
- [x] Create the public repo `mis-libros`.
- [x] Protect `main` (classic branch protection: require a pull request, no approvals,
      do not allow bypassing). Merges are done through a pull request on GitHub.
- [x] Settings > Pages > Deploy from branch: main (folder: / root).
- [x] Anthropic API key: console.anthropic.com > Billing (add small
      prepaid credit) > set a monthly spend limit > API Keys > Create Key ("mis-libros"),
      copy it (shown once), paste it in the app under Ajustes.

## 13. Technical decisions
- Files: `index.html` (frame and tab bar), `estilos.css`, `textos.js`, `datos.js`
  (IndexedDB), `app.js` (screens and logic), `ia.js` (Anthropic API), `resumen.js` (book
  databases), `sw.js` (service worker),
  `manifest.webmanifest`, `iconos/` (`icono.svg` is the source drawing; PNGs at 180, 192, 512).
- Navigation: each screen has its own address after "#" (`#/buscar`, `#/libreros`,
  `#/librero/<id>`, `#/librero/todos`, `#/librero/fuera`, `#/librero/<id>/editar`
  (`/renombrar` still works), `#/librero/<id>/eliminar`, `#/librero/<id>/foto?repisa=5`,
  `#/librero/<id>/asignar`, `#/librero/nuevo`, `#/libro/<id>`, `#/libro/<id>/editar`,
  `#/libro/<id>/mover`, `#/libro/<id>/sacar`, `#/libro/nuevo`, `#/escanear`, `#/ajustes`).
- Dialogs: yes/no questions use the phone's built-in dialog (`confirm`). Anything that
  needs typing has its own full screen with large fields.
- App version: the constant `VERSION` in `sw.js` is the single place. It must be increased
  in every delivery so phones download the new files. Ajustes reads it from the cache name.
  When a new version installs while the app is open, the app reloads itself (saving notes first).
- IndexedDB database `mis-libros`, version 2, stores `libreros`, `libros` (index `libreroId`),
  `ajustes` (the API key is stored as `{clave: "claveIA", valor}`) and `fotos` (keyPath
  `libreroId`). Ids are random UUIDs.
- Database upgrades (in `datos.js`, `onupgradeneeded`) run once, inside the upgrade transaction,
  so they are all or nothing. They only add fields and never delete data. Version 1 -> 2 adds
  the `fotos` store and sets `repisas: null` on bookshelves and `repisa: null, fuera: null` on
  books. The code also treats a missing field as empty. An open copy of the app closes and
  reloads itself when another copy upgrades the database (`onversionchange`).
- Every upgrade is tested before delivery on a copy of real data: the previous version is run
  with data, then the new version is published at the same address and the data is compared.
- The last bookshelf and compartment used are remembered in localStorage (`ultimoLibrero`,
  `ultimaRepisa`); the chosen language too (`idioma`).
- Tests check that both languages have the same keys, and go through every screen in English
  to make sure no Spanish text is left.
- Colour for books out of the bookshelf: `--color-fuera` (blue) in `estilos.css`.
