# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

The owner's personal website. A hand-written static site: plain HTML, CSS and
vanilla JavaScript, served exactly as it sits in the repo.

The site is **bilingual, Italian and English**, built as **two parallel trees**
under `/it/` and `/en/`. Italian is the source language. Code comments stay in
**Italian**, in the English pages too; this file and `README.md` are in English.

Four areas, each existing twice:

| Area | Italian | English |
| --- | --- | --- |
| Home | `/it/` | `/en/` |
| CV | `/it/cv/` | `/en/cv/` |
| Articles — links **out** to Medium, LinkedIn, dev.to | `/it/articoli/` | `/en/articles/` |
| Tools — self-contained browser utilities | `/it/strumenti/` | `/en/tools/` |

Plus three pages that live outside the trees: `/` (a language router),
`/404.html`, and `/stile/` (the style guide, Italian only, noindex).

## Hard constraints

These are deliberate decisions by the owner. Do not change them without asking first.

- **No build step.** No bundler, no transpiler, no `package.json`. What is in the
  repo is what ships. The weekly GitHub Action that writes
  `assets/data/carburanti.json` is not a build step: it commits a data file, and
  the site still ships exactly as the repo holds it.
- **No framework, no dependencies.** Vanilla JS only. Do not introduce React, Vue,
  Tailwind, a static site generator, or any npm package. **One exception, decided
  by the owner:** Leaflet 1.9.4, copied (not linked from a CDN) into
  `assets/vendor/leaflet/` and loaded only by the two trip cost pages, because a
  map cannot reasonably be hand-written. Do not add a second library, and do not
  load this one on pages that have no map.
- **No platform lock-in.** The site must stay movable to any static host by copying
  files. Do not use host-specific features (Cloudflare Functions/Workers bindings,
  Netlify-specific redirect syntax, `_redirects`, etc.) without asking. This is why
  the language routing at `/` is client-side JavaScript and not a server rule.
- **Everything runs client-side.** Tools never call a backend and never transmit
  user input anywhere. This is stated to visitors on the tools index; keep it true.
  **One declared exception:** the trip cost tool (`/it/strumenti/viaggio/`,
  `/en/tools/trip-cost/`) sends the addresses typed and the points clicked to
  Nominatim, the start and end coordinates to the FOSSGIS Valhalla server, and loads
  map tiles from openstreetmap.org. The tools index says "except where stated" and
  names it; the tool page lists each service and what it receives. Any other tool
  that needs to send data anywhere needs the owner's go-ahead first, then the
  same two declarations.

The owner is an experienced developer but **not** a frontend developer. Favour
explicit, boring, well-commented code over clever or terse code. Explain frontend
reasoning when it is not obvious.

## Structure

```
.
├── index.html                     router: manda a /it/ o /en/, non ha contenuto
├── 404.html                       error page, deduce la lingua dall'URL sbagliato
├── _template.it.html              starting point for a new Italian page
├── _template.en.html              …and its English twin
├── it/                            albero italiano
│   ├── index.html
│   ├── cv/index.html
│   ├── articoli/index.html
│   └── strumenti/index.html
│       ├── grigliata/            one tool = one folder
│       ├── viaggio/              costo del viaggio: mappa, percorso, confronto
│       └── ferie/                piano ferie: calendario, busta paga, saldi
├── en/                            albero inglese, stessa forma
│   ├── index.html
│   ├── cv/index.html
│   ├── articles/index.html
│   └── tools/index.html
│       ├── barbecue/
│       ├── trip-cost/
│       └── leave-planner/
├── stile/index.html               style guide, noindex, Italian only, not in the nav
├── assets/
│   ├── css/style.css              the entire stylesheet
│   ├── data/carburanti.json       fuel prices, written by the weekly workflow
│   ├── vendor/leaflet/            Leaflet 1.9.4 (leaflet.js, leaflet.css, LICENSE)
│   └── js/
│       ├── tema.js                light/dark theme; loaded first, before i18n.js
│       ├── i18n.js                page language + JS strings; loaded before layout.js
│       ├── layout.js              shared header, footer, language switcher, theme switch
│       └── tools/                 per-tool logic, one file each, shared by both trees
└── .github/
    ├── workflows/prezzi-carburanti.yml   every Friday: EU Oil Bulletin → carburanti.json
    └── scripts/prezzi_carburanti.py      the script it runs; Python stdlib only
```

`assets/` is **not** duplicated per language. One stylesheet, one copy of each
tool's logic.

## The four rules that keep the site consistent

Visual consistency across pages is an explicit goal, and it is enforced by
structure rather than by discipline. Preserve all four.

**1. Design tokens are the only source of raw values.**
Every colour, font size, spacing step and radius is a CSS custom property defined
in `:root` at the top of `style.css`. Pages must never contain a hex value, a
`px` value, or a `style=""` attribute. If a new value is needed, add a token —
do not inline it. **A new colour token must be defined twice**: in `:root` (dark,
the default) and in `:root[data-tema="chiaro"]` (light). Theme switching works
only because everything reads from tokens; one hardcoded colour is one element
that stays the wrong colour in one of the two themes.

**2. Header and footer are components.**
Every page writes `<site-header></site-header>` and `<site-footer></site-footer>`.
The markup comes from `layout.js`. Site name, email and the per-language nav items
live in the `SITE` object at the top of that file. Changing the nav means editing
one file.

**3. A page exists twice, and each copy declares the other.**
Every page has a twin in the other tree, and both name each other with
`<link rel="alternate" hreflang>`. That tag is the *only* place the pairing is
recorded: search engines need it anyway, and the language switcher reads it. Never
add a second mapping of paths somewhere else — one page, one declaration.

**4. New work starts from existing work.**
New page: copy `_template.it.html` **and** `_template.en.html`. Unsure which
classes exist: open `/stile/`, which renders every component next to the markup to
copy. When you add a new reusable component to `style.css`, **add it to `/stile/`
in the same change** — otherwise the catalogue rots and the owner starts inventing
one-off styles.

## Two languages

**English is the default language**: it is what `x-default` points at, what the
router falls back to, and what a visitor gets when nothing else is known. Italian
is still the *source* language — pages are drafted in Italian first and the code
comments are Italian — but that is an authoring convention, not what an unknown
visitor is served. The default lives in exactly two places: `LINGUA_PREDEFINITA`
in `i18n.js`, and the `x-default` tag on every page.

**The shape of it.** A page's text is written directly in that page's language.
There is no runtime text swapping, no hidden twin elements, no flash of the wrong
language to prevent, and a page with JavaScript disabled still reads correctly in
one language. The cost is the obvious one: **a change to a page is a change to two
files**, and nothing in the repo enforces that you made both. That is the trade
that was chosen deliberately over keeping both languages inside one document.

**URLs are translated too.** `/it/articoli/` ↔ `/en/articles/`,
`/it/strumenti/` ↔ `/en/tools/`, `/it/strumenti/grigliata/` ↔
`/en/tools/barbecue/`, `/it/strumenti/viaggio/` ↔ `/en/tools/trip-cost/`,
`/it/strumenti/ferie/` ↔ `/en/tools/leave-planner/`. `cv` happens to be the same word in both. Because the
pairing is declared per page in `hreflang`, translated slugs cost nothing extra to
maintain — there is no central routing table to keep in sync.

**Three places, three mechanisms.** This is the whole system:

| What | How |
| --- | --- |
| Text in a page | Write it in that page's language. Nothing else. |
| Which page is the twin | `<link rel="alternate" hreflang="…">` in `<head>` |
| Text generated by JavaScript | `I18N.t({ it: "…", en: "…" })` |

**What `i18n.js` actually does.** Three things, and nothing more:

- `I18N.lingua` — the page's language, read from `<html lang>`, the single source
  of truth. Never store the language a second time anywhere.
- `I18N.t({ it, en })` — for strings that cannot live in the HTML: the text of an
  `<option>`, a status line, an error message.
- `I18N.alternativa()` — the twin page, read from the `hreflang` tags. Returns
  `null` when the page has no twin.

It also exposes `I18N.locale` for `Intl` (`it-IT` / `en-IE`), `I18N.rilevata()`
for the router, and `I18N.salva()` to remember a choice.

**The language switcher** is a native `<select>` in the masthead, generated by
`layout.js`. Choosing a language saves the choice in `localStorage` and navigates
to the twin. It renders **only when the page declares a twin** — on `/stile/`,
which is Italian only, it is simply absent, because offering it there would lead
to a 404. If the switcher is missing from a new page, the cause is almost always
a missing or wrong `hreflang`.

**Arriving at `/`.** The root `index.html` has no content: it reads the saved
choice, then `navigator.language`, then falls back to English, and
`location.replace()`s into the right tree. `replace` and not `href` so the back
button leaves the site instead of bouncing back into the router. Its `<body>` is a
plain two-link language chooser, which is what a visitor without JavaScript gets.

**What is not translated.** Article titles — those are the real published titles,
one per article in every language; only the month next to them is a word of the
site and gets translated. Proper nouns, tags, and Italian terms with no English
equivalent (`regime forfettario`, `ATECO`) — when one of those appears in an
English page it is marked `<span lang="it">`. That is a bare `lang` **without** any
class: it tells a screen reader how to pronounce a foreign phrase, which is what
the attribute is actually for.

**Adding a third language** means: an entry in `LINGUE` in `i18n.js`, a nav list
in `SITE.nav` in `layout.js`, a third tree of pages, and a third `hreflang` on
every existing page. The last one is the expensive part, and it is a reason to
stop at two.

## Two themes

Dark is the default and light is the variant, and that asymmetry is written into
the CSS: `:root` holds the dark values, `:root[data-tema="chiaro"]` overrides the
colour tokens with the light ones. Nothing else changes between the two — the
type scale, the spacing and the radii are theme-independent and are declared once.

**The theme in use lives in one place**, the `data-tema` attribute on `<html>`,
exactly the way the language lives in `<html lang>`. The CSS reads it, `tema.js`
reads it back, and the switch's `aria-checked` is derived from it. The attribute
is always written, even for the default, so there is no second rule to remember.

**`prefers-color-scheme` is not consulted.** The site opens dark for everybody,
including a visitor whose machine is set to light. That is deliberate, not an
oversight: the old `@media (prefers-color-scheme: dark)` block was removed when
the switch was added. To follow the system preference again, the place to change
is `temaIniziale()` in `tema.js` — not the stylesheet, because the saved choice
has to keep the last word either way.

**`color-scheme` is set alongside each palette** so the browser draws its own
widgets — scrollbars, the open language dropdown, form controls — on the right
kind of background. Without it a Mac set to light would paint light scrollbars
onto the dark page.

**`tema.js` loads first, and never deferred.** It writes the attribute while the
`<head>` is being parsed, before the `<body>` exists. Deferred, or at the end of
the body, a visitor who chose light would see the page painted dark and then
flip. The script order on every page is `tema.js`, `i18n.js`, `layout.js`.

**The switch is rendered by `layout.js`**, at the right end of the masthead after
the language switcher. Unlike the language switcher it appears on every page:
it depends on nothing the page has to declare, so `/stile/` and `404.html` have
it too. It is a `<button role="switch">` and its state is `aria-checked`, which
is both what a screen reader announces and what the CSS reads to place the knob —
there is no `is-on` class to keep in sync with the truth.

**Changing theme does not navigate.** The colours are custom properties: the
attribute changes and the page repaints. Only the language switcher reloads.

## Recipes

### Add a page

1. `cp _template.it.html it/<sezione>/<nome>/index.html`
2. `cp _template.en.html en/<section>/<name>/index.html`
3. In **both**: update `<title>` and `<meta name="description">`, and fix the four
   language links — `canonical` points at the page itself, the two `alternate`
   tags point at the Italian and English versions, and `x-default` always points
   at the **English** one
4. Write the body using classes from `/stile/`
5. Link it from the relevant index page **in both trees** — the link text and the
   path in `.index__meta` are both language-specific

Always `folder/index.html`, never `folder.html` — this gives clean URLs (`/it/cv/`)
that stay stable if the site is ever migrated to a generator.

### Add a tool

1. Create the page in both trees, as above
2. Create **one** `assets/js/tools/<name>.js`, referenced at the bottom of both
   pages
3. Add a row to both tool indexes, and to the Tool section of both home pages if
   featured

**Both pages use the same element ids**, in Italian, and that is deliberate: one
file of logic serves both trees, so an update to a rate cannot reach one language
and miss the other. Ids are invisible to visitors; a duplicated calculation would
not be.

Labels, hints and buttons live in each page's HTML, in that page's language.
Anything the tool prints itself — `<option>` text, status messages, errors — goes
through `I18N.t({ it, en })`, because an `<option>` cannot contain markup. If the
tool formats numbers, pass `I18N.locale` to `Intl`; never write `"it-IT"` by hand.

Follow the structure of `grigliata.js`, which is the reference model:

```
1. PARAMETERS  — all domain constants, isolated at the top
2. CALCULATION — a pure function: data in, result out, no DOM access
3. INTERFACE   — read inputs, render outputs, wire events
```

Keeping parameters separate from the calculation means an annual rate update is
a two-line edit rather than a hunt through the code.

### Add an article

One `<a class="index__row">` in `it/articoli/index.html` **and** one in
`en/articles/index.html`, grouped under the right year. `index__meta` holds the
destination **domain** (`medium.com`), which is what the reader wants to know
before clicking.

The article's title is the real published title: **identical in both files**, not
translated. Only the month in `index__note` differs.

## Design direction

Written down so future changes do not drift.

- **Concept.** The site is fundamentally an index: it points outward to articles
  and inward to tools. The design leans into that — it reads like a catalogue.
- **Signature element.** Every `.index__row` shows its destination in monospace
  on the right: an external domain for articles, an internal path for tools.
  This is information, not decoration; it distinguishes links that leave the
  site from links that stay. Keep it on every new index row.
- **Type.** Space Grotesk for everything, IBM Plex Mono for metadata, labels,
  paths and numbers. Space Grotesk is used for body copy too, which works here
  because body copy on this site is always short — the long-form writing lives
  on external platforms.
- **Colour.** Near-black paper with a green undertone, off-white ink, pine green
  accent — that is the default, dark. The light theme is the same palette turned
  over: cool off-white paper, near-black ink. Both are defined in `style.css`,
  dark in `:root` and light in `:root[data-tema="chiaro"]`.
- **Motion.** Minimal and deliberate: one micro-interaction, the accent bar that
  scales in on `.index__row` hover. Do not scatter more animation around.
  `prefers-reduced-motion` is respected globally.
- **Avoid.** Do not drift toward cream background + serif display + terracotta
  accent, or near-black + acid-green. Both are generic AI-portfolio defaults and
  were explicitly rejected.

## Gotchas

- **Every `.js` file shares one global scope.** They are plain `<script>` tags,
  not modules, so two files loaded on the same page cannot both declare a
  top-level `const` with the same name — that is a `SyntaxError` that kills the
  whole page, not a warning. This is why the code writes `I18N.t(...)` in full
  instead of aliasing it to a short `t` in each file. Watch for it whenever you
  add a tool: `tema.js`, `i18n.js`, `layout.js` and the tool's file are all
  loaded together. `LINGUE`, `LINGUA_PREDEFINITA`, `CHIAVE_LINGUA`, `I18N`,
  `SITE`, `TEMI`, `TEMA_PREDEFINITO`, `CHIAVE_TEMA` and `TEMA` are taken, and on
  the trip cost pages Leaflet also takes `L`.
  **Function names collide too, and more quietly:** a second `function
  leggiScelta()` does not throw, it silently replaces the first. That is why
  `tema.js` calls its own pair `leggiTema` / `scriviTema`.
- **The three scripts load in order — `tema.js`, `i18n.js`, `layout.js` — and
  none may be deferred.** `layout.js` reads `I18N.lingua`, `I18N.alternativa()`
  and `TEMA.scuro` while building the header; `tema.js` has to write `data-tema`
  before the first paint. All three sit in `<head>` without `defer` so the custom
  elements are defined before `<body>` is parsed and neither the header nor the
  theme flashes. The files are tiny; the blocking cost is negligible.
- **`i18n.js` does not care where it sits relative to the `hreflang` tags,**
  because `I18N.alternativa()` is a function called after the body is parsed, not
  a value read at load time. Do not "optimise" it into a property.
- **`x-default` always points at the English page,** in the Italian files too —
  so in an English page it repeats the `hreflang="en"` URL, and in its Italian
  twin it points away from the page it sits on. It tells search engines what to
  serve someone who matches no language, and the answer is always English. It is
  not a copy-paste mistake.
- **The `hreflang` and `canonical` URLs are root-relative** (`/en/cv/`), because
  the custom domain has not been chosen. The switcher works fine with these.
  Google, however, wants fully-qualified `hreflang` URLs — see the TODOs.
- **Changing language navigates.** The two languages are two documents, so the
  switcher does a real page load. There is no partial state to reason about.
- **The custom elements use light DOM, not Shadow DOM,** so the global stylesheet
  applies to the generated markup. Do not attach a shadow root.
- **All paths are absolute** (`/assets/...`, `/it/cv/`), so pages work at any
  folder depth. The trade-off: opening a file directly with `file://` does not
  work, and neither does the router at `/`. Local development needs
  `python3 -m http.server 8000`.
- **`python3 -m http.server` does not serve `404.html`.** It returns its own error
  page, so the 404 cannot be tested by browsing to a bad URL locally. Whether the
  live site serves it for unknown paths depends on the Worker's static-asset
  settings, and has not been checked (see Deployment). To test it locally, open `/404.html` directly — note that
  it will pick its language from the browser, since the path has no `/it/` or
  `/en/` prefix to read.
- **The print palette needs both selectors.** `@media print` redefines the
  colour tokens (black on white, greys instead of green: the paper is white and
  browsers print text colour but not backgrounds). It is written
  `:root, :root[data-tema="chiaro"]` because a plain `:root` is 0,1,0 and would
  lose to the light theme's `:root[data-tema="chiaro"]` at 0,2,0 — someone
  printing from the light theme would get screen colours. The bare `:root` is
  still needed for a visitor with JavaScript off, who has no attribute at all.
- **A new colour token has to be added in three places:** `:root` (dark),
  `:root[data-tema="chiaro"]` (light) and the `@media print` block.
  `--mappa-filtro` follows the same rule although it is a filter, not a colour:
  OpenStreetMap tiles exist only light, so the dark theme inverts them with it.
- **`.table__num` needs `.table` in front of it.** On its own it is 0,1,0 and
  loses to `.table th, .table td { text-align: left }` at 0,1,1, which silently
  left-aligned every number column on the site until the leave planner fixed it
  with `.table .table__num`. Same family of trap as `.prose` below.
- **CSS specificity trap in `.prose`.** Vertical rhythm comes from
  `.prose > * + * { margin-top }` (specificity 0,1,0). Adding a type-based reset
  like `.prose p { margin: 0 }` (0,1,1) silently wins and collapses the spacing.
  This bug has already been fixed once. Reset with `.prose > * { margin: 0 }` and
  target exceptions with `.prose > * + h2`.
- **`.langswitch__select option` needs an explicit background.** The control is
  transparent so it sits on the masthead, but the open dropdown is drawn by the
  OS and does not inherit that — without the rule, dark mode gives light text on
  a light menu.
- **`Intl.NumberFormat("it-IT")` uses min-2 grouping.** `1442` renders without a
  thousands separator while `39000` renders as `39.000`. That is correct Italian
  convention, not a bug. The locale follows the site language, so the same
  figure reads `38.391 €` in Italian and `€38,391` in English — different
  strings, same number.
- **`grigliata.js` stores keys, never translated text.** `localStorage` is
  per-origin, so the same saved barbecue is read by both `/it/strumenti/grigliata/`
  and `/en/tools/barbecue/`. A built-in product is saved as `{chiave: "salamelle",
  nome: null}` and translated when drawn; a product the visitor typed has no key
  and keeps its literal name in both languages. Saving the displayed name instead
  would give anyone who switches language a half-translated shopping list. The
  same applies to category keys (`carne`, not `Carne`).

### The leave planner

- **Accrual follows the payslip, not the calendar.** Each kind of leave accrues
  one twelfth of its yearly hours per month, as a whole month or not at all.
  The hire month counts only with at least `SOGLIA_GIORNI_MESE` (15) days of
  employment in it, the usual rule in Italian national contracts. A month's
  share counts as accrued from the first day of that month, because it is on
  that month's payslip — so "accrued to date" includes the current month.
- **"Today" decides used vs planned.** Hours on days up to and including today
  are used, later ones planned. For a past year everything is used; for a
  future year everything is planned and nothing has accrued yet. That is why
  the page states the reference date above the figures.
- **Only working days count.** Weekends (`GIORNI_LAVORATIVI`), national
  holidays and days before the start date are drawn as text, not buttons, and
  hours stored on them are ignored by `calcola()`. Changing the start date
  therefore hides earlier entries instead of deleting them.
- **The holidays are computed, not listed per year.** Fixed dates plus Easter
  Sunday and Monday, with Easter from the anonymous Gregorian algorithm.
  4 October (San Francesco) is a national holiday again from 2026 (law
  151/2025), hence `dal: 2026` on its entry. Patron saints are left out on
  purpose: they change from town to town.
- **One plan per year in `localStorage`**, under the key `ferie`, holding only
  numbers, dates and the keys `ferie`, `rol`, `exfest` — never translated
  text, for the same reason as `grigliata.js`. A year opened for the first time
  copies the contract (hours per day, start date, yearly amounts) from the year
  being left, with nothing carried over.
- **A day holds at most one full working day.** Marking an entry that does not
  fit shrinks the day's other entries; clicking the same entry with the same
  hours again removes it. Both rules are in `segnaGiorno()`.
- **The calendar is rebuilt on every change**, and focus is put back on the
  day that had it, so keyboard users do not lose their place. The brush bar
  is `position: sticky` inside the calendar `<section>`; `.cal__giorno` has a
  `scroll-margin-top` so a focused day does not scroll under it.
- **No new colour tokens.** The three kinds of leave reuse `--serie-1/2/3`
  through the `tipo--*` classes, which only set `--voce`. In print the chips
  lose their fill (browsers drop backgrounds) and become outlined text.

### The trip cost tool

- **Leaflet's CSS goes before `style.css`.** Section 12 of the stylesheet
  restyles Leaflet's controls with the site's tokens at the same specificity,
  so it has to come later. `leaflet.css` itself contains hex and `px` values: it
  is a vendor file and is not edited.
- **The tiles are drawn 256.5 px wide on purpose.** When the map sits at a
  fractional pixel — almost always, in a fractional grid — adjacent 256 px tiles
  each half-cover their shared pixel and a light seam shows between them. The
  half-pixel overlap in section 12 is the known Leaflet remedy. It assumes
  256 px tiles: change it if the tile service changes. `isolation: isolate` on
  `.mappa` keeps Leaflet's z-indexes (up to 1000) from climbing over `.toast`;
  it is not related to the seams.
- **The route comes from FOSSGIS Valhalla, not OSRM.** The FOSSGIS OSRM server
  was tried first and dropped: it marks neither motorways nor tolls, and rejects
  `exclude=toll`. Valhalla marks every maneuver with `toll` and `highway` from
  OpenStreetMap, so the tolled km are real data and only the euro amount (an
  average rate) is an estimate. The ferry maneuver is marked `toll` too; it is
  counted as ferry, not as toll.
- **"Evita i pedaggi" means `use_tolls: 0`, not `exclude_tolls`.** It is "avoid if
  possible", like Google Maps: where no toll-free road exists the route uses as
  few tolled km as it can and the page says how many. `exclude_tolls` would
  return no route at all instead. Changing the box changes the road, so it
  clears the result and asks for a new Calcola.
- **Valhalla's request is JSON inside the URL** (`/route?json=…`), the route
  shape is a polyline with 6 decimals (`decodificaPolilinea()`), and "no road
  found" is an HTTP 400 with `error_code` 442 — `chiedi()` lets 400 through on
  purpose so `leggiPercorso()` can turn it into a message.
- **City vs out-of-town is decided by average speed, and the city threshold is
  40 km/h, not 50.** Valhalla's speeds are cautious: on a toll-free
  Milan–Bologna it puts provincial and state roads at 45–50 km/h. With 50, two
  thirds of that route counted as city driving.
- **Nominatim forbids autocomplete** and both services allow one request per
  second. Searching happens only on Enter, "Cerca" or "Calcola", and every
  request goes through `chiedi()`, which queues calls per host.
- **`python3 -m http.server` works for the tool**, but the map, the search and
  the route need the network; `carburanti.json` is read from the same origin.
- **Fuel prices come from the EU Weekly Oil Bulletin, not from MIMIT.** The
  first version read MIMIT's daily per-station CSV and took a national median.
  MIMIT's server never answers GitHub's runners (the first run timed out
  without receiving a byte) nor this development container, so the script now
  reads the Commission's "Prices with taxes, latest prices" xlsx and takes the
  row for Italy: a national average, taxes included, for prices in force on
  Monday, published on Thursday — hence the workflow runs on Friday. The
  download URL is stable (the Commission replaces the file behind it; the
  filename it declares is stale and irrelevant), and the script refuses data
  older than 21 days so a dead link turns into a failed run instead of frozen
  prices. The xlsx is read with `zipfile` + `xml.etree`: still stdlib only.
- **The bulletin's date cell comes in two formats.** Until 7 December 2026 it
  was a real Excel date (a serial number); since 14 December it is the text
  `2026-12-14`, which broke two weekly runs. `data_da_excel()` accepts both and
  still refuses anything else, because `04/05/2026` would be ambiguous.
- **The bulletin has no CNG.** `carburanti.json` holds petrol, diesel and LPG
  only; the page uses its rough fallback for `metano`, labelled "valore
  indicativo", exactly as it does for electricity. If the file is missing or
  `"prezzi"` is empty, all fuels fall back the same way.

## Deployment

The site is a **Cloudflare Worker named `fdallanoce`, built by Workers Builds**
from this repository — not a Cloudflare Pages project, as earlier versions of
this file said. Every push to the default branch publishes.

**Every other branch gets a preview build** that does not touch the live site.
Its result appears on the commit in GitHub as the check **"Workers Builds:
fdallanoce"**, whose summary carries two URLs:

- `https://<branch>-fdallanoce.dallanoce-fd.workers.dev` — follows the branch
  (the name with `/` turned into `-`, e.g. `claude-vibrant-turing-vcc2y3-…`);
- `https://<version>-fdallanoce.dallanoce-fd.workers.dev` — that one build.

The custom domain has not been chosen yet.

The fuel price workflow commits to the default branch, so each of its commits
is also a deploy. It only commits when the prices changed. GitHub suspends
scheduled workflows after 60 days without repository activity: if prices stop
updating, re-enable it from the Actions tab.

## Before finishing a change

- **The change was made in both trees**, and the two pages still say the same
  thing — this is the failure mode of this design, check it first
- Both pages were actually opened, and the switcher moves between them (not to
  the home page — that means a wrong `hreflang`)
- `canonical` points at the page itself; the two `alternate` tags point at each
  other; `x-default` points at the English page
- No `style=""` attributes and no raw hex or `px` values in any HTML file
- Every class used in HTML exists in `style.css`
- Internal links resolve (`folder/` must have an `index.html`)
- New page includes `style.css`, `tema.js`, `i18n.js`, `layout.js`,
  `<site-header>` and `<site-footer>`, with the three scripts in that order and
  none of them deferred
- New reusable component is documented in `/stile/`
- Nothing new is sent off the device; if it is, the owner agreed and both the
  tools index and the tool page say so
- Checked at a narrow viewport, in **both themes**; keyboard focus is visible

## Open TODOs

- The article rows are real: the four Medium pieces from
  `medium.com/@dallanoce.fd`, listed in both trees and the two most recent
  featured on both home pages. Two of them sit under `medium.com/data-science`
  (the old Towards Data Science), which is why some hrefs are not `/@dallanoce.fd`.
  If anything is ever published on LinkedIn or dev.to it goes in the same way —
  those handles are still unknown
- Add `assets/cv.pdf` and re-enable the download link in both `cv/index.html`
  files (currently commented out). Decide whether there is one PDF or one per
  language
- Add a favicon
- After merging the switch to the EU Weekly Oil Bulletin, run the fuel price
  workflow once by hand (Actions → Prezzi carburanti → Run workflow) and check
  it goes green: the Commission's server answered from the development
  container, but not yet from a GitHub runner. "Nessuna variazione" is a
  success: the branch already carries the prices of 16 November 2026
- Choose and attach the custom domain. When it exists, make the `hreflang` and
  `canonical` URLs absolute (`https://dominio/it/cv/`): Google ignores relative
  `hreflang`. Nothing else needs to change — that is why paths are absolute
