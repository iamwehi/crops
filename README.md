# CROPS: the walkaway test

A playable story prototype about **C**ensorship resistance, **O**pen source,
**P**rivacy and **S**ecurity. You rule a city for four acts. Six citizens come to
you with problems. Then you die, and the city has to survive whoever comes after
you, plus a catastrophe.

Static site: Vite + TypeScript (strict), d3 for charts and the tree, three.js
for the 3D stage, no UI framework, no network calls.

## The pixel game: by day you rule, by night it comes up to see you

`/` is now a **pixel game**. By day you walk the Ruler through five tile-map places and
play v2's story in a short telling: the same people, decrees and endings, in about a sixth of the words. After every
decree, and once before the first day, there is a **night**: a real-time fight to keep a
lamp burning against the spirits that come up out of the paving.

- **The last night cannot be won.** The Empty Chair gets up again, the lamp fails, and the reign ends with
  two words. Then the ending plays: the catastrophe your reign led to, acted out in the city (six of them, in
  `scenes/disasters.ts`), and the walkaway test, where each safeguard you built pushes it back and each tool you
  left behind helps it on, down to PASSED, SHAKEN or FAILED. Enter skips. The title's *How it ended* plays it again, and *Endings*
  keeps every catastrophe you have reached. A new reign does not get the last one's again unless its choices
  make it certain.
- **The night before it can be won, but only once.** Lose it and the reign ends there, with the same ending for
  the city as it stood.
- **Day, evening, night.** A day ends with one decree. After every day comes a night: the fight. Three
  times, at the end of a season, there is an evening in between: two quiet visits in the city.
- **Decrees shape the night.** Neglect one of the four values and its spirit comes more often
  (`cr` Hush, `os` Lockjaw, `pr` Watcher, `se` Gnaws). People harmed by a decree come back as
  Mourners. v1's hidden `fragility` makes the nights larger. The last night is the Empty Chair.
- **Decrees are opened by people.** Wren says what happened and whom to see; one decree is open at
  once, and a short talk with somebody in the city opens each of the others (`src/pixel/story/script.ts`).
- **Stability and prosperity count at night.** An unquiet city sends up more, and a poor one has less oil in the
  lamp (`night/muster.ts`). The game never says so, on purpose: do not add a hint.
- **Somebody insists.** Once everybody is heard, one person presses for one decree, usually a costly one, with a good
  reason (`*.press`). Then the ending shows what became of each of them (`scenes/people.ts`).
- **A lost night costs.** It can be retried freely; giving it up takes a point of a random trait and
  leaves the city a step darker by day (up to three). Each night kept lifts one step.
- **What a night leaves on the paving is kept for good** (`relics.ts`): up to three of the things ever won
  can be carried into the endless night.
- **The night changes no decree.** It never writes to v1's state. `src/pixel/save.test.ts` holds it to that.
- **Voice, Source, Veil and Ward** also set reach, light, dash and health.
- Keys: WASD move, J or click strike, Space (or Shift, K) dash by day and night, Q light, E talk, M map, Tab journal, N end the day, 0 sound. In menus H, J, K and L go left, down, up and right.
- On a phone or tablet: drag anywhere to walk, tap to go somewhere, talk or choose, swipe to move through a list. Buttons for the
  thumbs strike, dash and light at night, and talk, dash and open the map and journal by day (`scenes/thumbs.ts`). They lie over the
  picture when the phone is on its side, and on a deck under it when upright. A thumb cannot aim, so a strike turns to the
  nearest spirit within reach. Where a tap would act on something not yet read, the first tap only chooses. Touch and keys
  can be mixed; what was used last decides what is shown (`engine/touch.ts`).
- After the decree the game asks before the night begins; until then the day can be walked out
  (`story/rest.ts`), with a button in the corner to go on.
- Places join at their edges (`world/roads.ts`): walk off along a road, or use the map.

| Where | What |
|---|---|
| `src/pixel/story/` | the short script (`short/*.dlg`, same format as v2's) and who opens which decree |
| `src/pixel/engine/gpu.ts` | WebGL2 light, water, rain, mist and bloom at native resolution; plain 2D when there is no WebGL2 |
| `src/pixel/engine/` | a small canvas, at least 480x270, that takes the shape of the window (`screen.ts`), hand-drawn letters for reading (`letters.ts`) and smaller ones for signs (`font.ts`), input (keys, mouse, gamepad), synthesised sound |
| `src/pixel/art/` | every tile, person and spirit, drawn in code from the ramps in `palette.ts`; portraits are pixelated from `src/assets/characters` |
| `src/pixel/art/citymap.ts` | the city from above, drawn in code to fit the window; places can be clicked |
| `src/pixel/world/` | the five maps and what fills them (`decor.ts`), as data, with the height of the ground (`heightAt`). Height is only drawn: walking and fighting are flat |
| `src/pixel/scenes/world.ts` | draws a map: standing things sorted front to back, roofs that go thin over whoever is behind, shadows from the sun or the lamp |
| `src/pixel/night/` | the fight, what comes up, boons, and a bot that checks the balance. No DOM |
| `src/pixel/i18n/` | the game in Spanish, Russian, Japanese and Simplified Chinese (see below) |
| `src/pixel/scenes/` | title, city, conversation, night, journal, end |

`VITE_BALANCE=1 bunx vitest run src/pixel/night --reporter=verbose` prints win rates per night.

**Languages.** The game opens in the browser's language if it has it; *Language* in the top right corner of the title page changes it, and so do the *settings* while playing (the wheel at the top right, or O), where music and sound can be turned off too. Code, story and
saves stay in English. The English text is the key in `src/pixel/i18n/{es,ru,ja,zh}.json`, and `measure`, `wrap` and `drawText` look
it up, so changing an English line means changing its key and its four translations. Sentences put together as they are shown have holes,
`Pick {0} more`; the scenes' own words are listed in `i18n/ui.ts`. `i18n.test.ts` fails on a missing or stale text, a letter
that is not drawn, and anything that does not fit 480x270 (`fit.ts`); `VITE_LANG_ONLY=ja bunx vitest run src/pixel/i18n` checks one.
Latin and Cyrillic letters are drawn by hand in `letters.ts`; Japanese and Chinese ones are cut by `tools/glyphs.py` from
[Noto Sans Bold](https://github.com/google/fonts/tree/main/ofl/notosansjp) (OFL 1.1, `public/noto-sans-OFL.txt`), two dots to a game pixel so that they are as bold as the others and still open. Run it again after changing
those two files. v1, v2 and the tiny signs painted on buildings are in English only.

## v2: the city on foot

`/v2.html` is **v2**: the same story played as a narrative RPG. You walk the Ruler
through five painted isometric locations (Assembly Square, the Market, Bank Row,
the Freight Yard, the Old Fort), talk to the people a day is about, listen to
twelve inner voices that are not always right, roll for what has to be won by
consent, and sign each decree in front of the people it lands on. v2 has no
combat and no good-or-evil meter. The city and the people on it change with
every decree.

v1 is still at `/v1.html`, and the rest of this README describes it. **v1 is
canon**: v2 drives v1's own engine (`src/engine/`, `src/content/`), so every
dilemma, option, effect and ending is v1's, and a parity test replays v2 runs
against v1 for every ending. v2 adds only the layer in between: `src/v2/`.

| Where | What |
|---|---|
| `src/v2/game/` | no DOM, no three.js: conversations, checks, clock, journal, doctrines, save and load, the v1 state → city resolver (`world.ts`), pathfinding, the linter, the auto-player |
| `src/v2/view/` | the three.js stage (plate, cut-out figures animated in the vertex shader, light, weather) and the UI |
| `src/v2/content/` | the cast, the staging table, the five plates' annotations (`plates/*.json`), the rigs, and the dialogue (`dialogue/*.dlg`) |
| `docs/` | `bible.md` (city, cast, what each state shows), `skills.md` (voices, checks, doctrines), `dialogue-format.md`, `shotlist.md`, the v1 inventory and the questions v1 raised |
| `refs/` | every generated image: `locked/` (style frame and plates), `raw/`, `rejected/`, and `manifest.json` with the prompt, parameters and references of each |
| `STATUS.md` | what is done, what was decided and why, known issues, suggested commits |

```sh
bun run dev        # then open /            (the game)
bun run v2:lint    # the dialogue linter: dead ends, unknown names, unreachable options
bun run v2:play    # the headless auto-player: every ending, node coverage
bun run test       # v1's tests, v1/v2 parity for every fixture run, saves, linter, coverage
```

Pages for working on it, all served by the dev server:

- `/?debug` draws the walk mesh, anchors, hotspots and occluders over the plate.
- `/annotate.html?plate=b` edits a plate's walk mesh, anchors, hotspots, occluders and lights.
- `/rig.html?who=wren` edits a figure's rig (hips, feet, what sways) and a portrait's eyes.
- `/harness.html` renders every location in every world state next to its locked plate.

Saves are in `localStorage` (an autosave and three slots) and can be exported to
and imported from a JSON file from the menu. `window.crops` is `{ game, stage, ui }`.

## The story

### The people

| | Who | Their thread |
|---|---|---|
| Teo | a talented teenager | writes a free-speech law; his parents think he's buying weed, but he's secretly in Brandt's rebellion |
| Noor | a migrant mother of two | arrested without papers; refused a bank account; knows Castellan's backdoor |
| Councillor Brandt | your political opponent | demands elections; writes a law only you and he understand; plans a rebellion |
| Hollis | a brilliant, erratic engineer | audits the railway; wants cameras everywhere; looks like he's robbing the bank |
| Ruth | a tired bank manager | won't bank Noor (rules are rules); suspects Hollis |
| Sergeant Dace | a police officer | arrests Noor; wants more powers |

Hover a person to read their bio. Each card shows their current status, which
changes as you decide.

### Five acts

| Act | Value | Arcs |
|---|---|---|
| 1 | Censorship resistance | Dace arrests Noor · Noor's bank account vs Ruth · Teo's bill · Brandt demands elections (if you hold them, you always win; Brandt never accepts it) |
| 2 | Open source | Hollis wants to audit the railway · Noor and Castellan's backdoor *(or, if you detained her, Castellan asks you to deport her)* · Brandt's unreadable law |
| 3 | Privacy | Teo's parents think he's buying weed. They're right to worry, but it's the rebellion (reading his messages or having him followed gives you the first hints) · Hollis's city-wide cameras |
| 4 | Security | Brandt's rebellion: Teo confesses he's part of it *(if he trusts you)* or Dace catches him at the rebels' warehouse *(if not)* · Dace wants more powers · Ruth suspects Hollis |
| 5 | **The walkaway test** | You die. A successor inherits your tools. Years later, a catastrophe. |

Every arc in the current act is visible from the start of the act. Open any
upcoming arc to read it and its options ahead of time. You must decide each arc
before the next one opens. If you hold Noor in act 1, *An account of her own* is skipped:
nobody asks for a bank account for a woman in a cell, and that run has 11 decisions. Which variant an act plays (e.g. *Teo tells the
truth* or *Teo is caught*) is fixed when the act begins, based on everything
before it.

### Evening walks

After each of acts 1–3 the ruler gets an evening to walk the city unannounced
(`src/content/walks.json`). A map of the city painting shows six places; you
have time for two visits, then you go home and the next act begins. Visits are
not decisions about the city: they never change stats, and the timeline and
the step numbers ignore them.

- **You see what your choices did.** Each place plays the first scene whose
  `when` holds: Noor counting coins into jars if you backed Ruth, Dace showing
  off his list of boards to close if you detained her.
- **You learn things.** A scene can leave a clue that comes back as *You
  remember* when a later arc comes up: the light in the bank vault, months
  before anyone suspects Hollis; Teo handing out leaflets at Brandt's meeting.
- **You earn trust back.** Each walk can repair one relationship, if you
  spend a visit on it:
  - after act 1, hear Teo out after filing his law away (`teo_listened`);
  - after act 2, hear Hollis out after taking Castellan's word over his
    (`hollis_heard`), which reopens *Ask Hollis directly* in act 4;
  - after act 3, tell Teo the patrol car was yours (`teo_owned_up`), unless
    he already has a police file.

  Either of the Teo repairs means he confesses in act 4 instead of being caught.
- **Surveillance does the walk for you, and costs you the people.** Tools of
  control put reports on your desk before you set out (Dace's file on Teo, the
  migrant register, Castellan's all-green summary, the camera room, Teo's
  messages). They give the fact without the reason, and sometimes the wrong
  one: the cameras catch Hollis at the bank every night and miss whoever is
  really probing it, and report Dock Street quiet after Brandt's people move
  to where there are no cameras. The people the reports are about won't talk:
  Teo wipes his drives, Noor packs a bag.

### Choices that become impossible

Options can be locked by what you did earlier, and a locked option shows why.
For example:

- **Back Ruth** in act 1, and in act 2 you can't hire Noor: she has no bank
  account, so the treasury can't pay her.
- **Show Teo's parents his messages** only works if the city's messaging runs on
  Castellan's or secret code. In a city of open, encrypted software, nobody can
  read them, not even you.
- **Pass Brandt's law** and in act 4 an open trial becomes impossible: under his
  law the evidence is classified.
- **Sensors that count but never see** need code someone can check (open
  government software or the audited railway).
- **Ask Hollis directly** about the bank needs Hollis to trust you, so it's gone
  if you sided with Castellan over him.

### Act 5: the walkaway test

You die. One of four deaths, chosen by seed.

**Your successor** is decided by what you left behind (`src/engine/walkaway.ts`):

- **The Steward**: every CROPS axis ≥ +1 and at most 2 tools of control. Teo, if
  he trusts you or you passed his law, unless you sent him to juvenile court.
- Otherwise, if your worst axis is ≤ −3, the tyrant of that value. Ties go in the
  order privacy, censorship resistance, security, open source:
  - privacy → **Big Brother**. This is Hollis if you built the camera grid.
  - censorship resistance → **The Ministry of Truth**. This is Brandt, if you made
    a deal with him.
  - open source → **The Vendor King**. This is Castellan Systems if you're locked
    in.
  - security → **The Strongman**. This is Sergeant Dace if you gave him
    warrantless powers.
- Otherwise **The Opportunist**, who pulls each lever you left lying around
  (Brandt again, if you made a deal with him).

While Brandt holds the chair his rebellion cannot be the catastrophe: he has
nothing left to rebel against.

The walkaway screen lists each tool you left them and each safeguard that binds
them, with what each one means for the next ruler.

**Years later, a catastrophe** (seeded, weighted): war, the great breach
(cyberattack), the river turns red (ecological disaster), the bank run (economic
crisis), the Iron Ward (an anti-human party), or Brandt's rebellion.

- The Iron Ward can only happen if there are elections, and it is twice as
  likely when there are.
- **Brandt's rebellion** depends on how you handled it in Act 4:
  - an open trial ends it for good;
  - arresting him without a trial or making a deal leaves it possible;
  - charging Teo and burying the logs makes it certain. A catastrophe's
    `certainIf` overrides the random draw, and the screen says it wasn't bad
    luck.
- **The vault hole.** Someone has been probing the bank at night. Ruth blames
  Hollis, but it was Brandt's people, looking for money for weapons. Hollis
  noticed it and was trying to report it.
  - *Station police at the bank* or *arrest Hollis* leave the hole open. It
    then makes the bank run, the great breach and the rebellion worse.
  - *Ask Hollis* or *publish the code with a bounty* fix it, and the fixed vault
    softens the bank run and the rebellion.
  - Ruth's and Hollis's epilogues say which way it went.

Each catastrophe has a full blow (prosperity/stability damage, and for the Iron
Ward, CROPS damage too). What actually lands is:

```
multiplier = clamp(1 − Σ shields you have + Σ amplifiers you have, 0.1, 2)
```

Shields are CROPS safeguards: open payments, open government software, a free
press, plain laws, open trials, privacy-preserving sensors, minimal systems, a bug
bounty, and high CROPS axes. Amplifiers are tools of control: Castellan lock-in,
secret code, the camera grid, message access, the migrant register, warrantless
police, censorship and rule by decree. These get turned against the city.
**Only CROPS softens the blow.** The impact card shows what protected the city,
what was turned against it, and what was missing.

**Epilogues**: each of the six citizens gets one line about what became of them.

**Verdict**:

- **Passed** if the successor is the Steward and at most 75% of the blow landed.
- **Failed** if the successor is a tyrant, or at least 125% landed.
- **Shaken** otherwise.

**Fragility**, hidden during play, is revealed at the end.

The tension: control pays off while you rule. Over 3000 random runs,
control-leaning cities have about 112 prosperity + stability at your death,
against about 90 for CROPS-leaning ones. Then the catastrophe hits
control-leaning cities at about 151% of the blow, and CROPS-leaning cities at
about 71%.

## Running

Uses [Bun](https://bun.sh) as the package manager and script runner.

```sh
bun install
bun run dev       # playable dev server
bun run test      # Vitest engine tests (plain `bun test` also runs them)
bun run build     # typecheck + static build into dist/
bun run preview   # serve dist/ locally
```

`dist/` uses relative asset paths and makes no network calls, so you can upload it
to any static host, at any sub-path.

### Container and releases

```sh
podman build -t crops .                     # Bun builds, unprivileged nginx serves
podman run --rm -p 8080:8080 crops          # http://localhost:8080
scripts/smoke-container.sh crops            # what CI checks (ENGINE=docker for Docker)
```

- **CI** (`.github/workflows/ci.yml`) typechecks, tests, lints and auto-plays the story, then builds and smoke-tests the
  image. A push to `main` that passes is published as `ghcr.io/iamwehi/crops:edge`, for amd64 and arm64.
- **GitHub Pages**: the same push puts the site on <https://iamwehi.github.io/crops/>, so it follows `main`, not the last release.
- **Release** (`.github/workflows/release.yml`): set `version` in `package.json`, commit, then push the matching tag, for example
  `git tag v0.2.0 && git push origin v0.2.0`. After the same checks it publishes `:0.2.0`, `:0.2` and `:latest`, and a GitHub
  release with the built site attached. A tag such as `v0.2.0-rc.1` is a prerelease and leaves `:latest` alone.

## URL parameters

| Param | Effect |
|---|---|
| `?debug=1` | Shows each option's effects, flags and requirements, the successor's axis scores, and shield/amplifier strengths. Adds the **Designer tool**. |

Keys `1`–`4` pick options in the arc being decided.

## Designer tool (`?debug=1`)

**Simulate playthroughs** plays 3000 random runs, seeded by the current seed and
choosing uniformly among open options. It also counts every distinct path
through the story exactly: there are 591,903. A walk counts once per distinct
outcome (the flags it leaves), not once per order of visits. It shows:

- who inherits the city (runs per successor) and the verdicts;
- a scatter of CROPS average at death against the share of the blow taken, with
  the pass and fail thresholds marked;
- a balance table: prosperity and stability mid-game, at death and after the
  catastrophe, the share of the blow, and the pass/fail rate, for CROPS-leaning,
  mixed and control-leaning runs;
- catastrophe resilience: the share of the blow taken for each catastrophe, by
  group;
- locked options: how often each gated option is impossible, and the most
  common reason.

## The 3D stage and assets

Above the act panel, a three.js diorama of the city follows the run:

- the time of day moves from dawn (act 1) to dusk (act 4), and it is night
  for the walkaway test;
- the people in the current arc are spotlit, people in custody are shown behind
  bars, and people who were deported are gone;
- each institution rises in the square once it is built;
- the colour grade follows CROPS and how much control the city has;
- each catastrophe has its own look: fire, glitch, blackout, searchlights or a
  red river;
- fragility shows as cracks, once it is revealed.

Hover a figure to see who it is. The stage loads after the page as its own
chunk. It pauses when it is off screen, uses single frames under
`prefers-reduced-motion`, and hides itself without WebGL.

**Assets.** Everything on the stage, plus the portraits in the cast panel and on
the walkaway screen, is an *asset slot* with a procedural placeholder. Drop a
file at `src/assets/<slot>` to use it, for example `characters/teo.webp`,
`characters/teo.glb`, `catastrophes/war.webp`, `props/camera_grid.glb`,
`city/city.glb` or `env/default.hdr`. File names, sizes, orientation and the
`city.glb` anchor conventions are in [`src/assets/ASSETS.md`](src/assets/ASSETS.md).
With `?debug=1`, the designer panel lists every slot, which ones are filled,
and any file that fills no slot.

## Editing the story

All content is JSON in `src/content/` and is validated at load by
`makeStory()` in `src/engine/story.ts`. Mistakes throw with a message naming
the offending arc, option or flag.

| File | Holds |
|---|---|
| `story.json` | acts (title, axis, intro, `slots`) and the death texts |
| `arcs.json` | arcs: `characters`, `prompt`, 2–4 `options` (effects, `setsFlags`, `clearsFlags`, `requires` with a `reason`), optional `requires` for variants |
| `characters.json` | the six people: bio and `status` lines (first one whose `when` holds) |
| `flags.json` | every flag: `label`, `kind` (`tool` / `safeguard` / `story`), and for tools and safeguards a `legacy` line for the walkaway screen |
| `successors.json` | the six successor archetypes and who embodies each (first `people` entry whose `when` holds) |
| `catastrophes.json` | catastrophes: base blow, shields, amplifiers, optional `requires`, `weight` and `certainIf` |
| `epilogues.json` | per character, the first entry whose `successor` and `when` match |
| `walks.json` | evening walks: `after` (act id), `visits`, `places` (each with `at` on the painting and `scenes`, the last without `when`; a scene may set story flags and leave a `clue` for later arcs), and `reports` that tools of control deliver |

**Slots and variants.** An act is a list of slots. Each slot is a list of arc
ids, and the first arc whose `requires` hold when the act begins is played. The
last variant of a slot should have no `requires`, so the slot always resolves.
Every arc needs at least one option with no requirements, so no run can get
stuck.

**Requirements**: `{ flag }`, `{ noFlag }`, `{ anyFlag: [...] }`, `{ noneOf: [...] }`, `{ allOf: [...] }`, `{ min: { stat: n } }`,
`{ max: ... }`. All keys in one requirement must hold, and all requirements in a
list must hold. On options, every requirement needs a `reason`, the sentence the
player sees when the option is locked.

After changing content, run `bun run test`. The path-count snapshot will change
on purpose; update it once the rest of the suite still passes, especially *the
CROPS path passes and the control path fails* and *high-CROPS runs take less of
the blow*.

## Layout

```
src/
  engine/              pure and deterministic; no DOM, never imports ui/
    types.ts           data model: Arc, Act, Character, Catastrophe, Successor…
    rng.ts             mulberry32 PRNG, hash(), weighted pick, seed parsing
    conditions.ts      requirements: meets(), lockReason(), availability
    state.ts           GameState (stats + flags), applyOption, clamp
    story.ts           makeStory() validation, resolveAct(), characterStatus()
    tree.ts            lazy decision tree, runs, samplePaths(), countPaths(), lockStats()
    catastrophe.ts     resolveImpact(): shields and amplifiers
    walkaway.ts        act 5: death, successor, catastrophe, epilogues, verdict
    engine.test.ts
  content/             the story as JSON + index.ts (loadStory)
  stage/               the three.js stage (lazy-loaded)
    model.ts           pure: run -> StageView (time of day, mood, catastrophe look); tested
    assets.ts          asset slots, discovered at build time with import.meta.glob
    city.ts            procedural placeholder city and the anchors everything stands on
    stage.ts           renderer, lights, post-processing, asset loading
    shaders/           GLSL: sky, water, portrait cards, fire, light beams, colour grade
  assets/              your images, models and HDRs (see ASSETS.md)
  ui/
    main.ts            URL handling, wiring, render loop
    actView.ts         act strip, act panel with arc cards, walkaway screen
    castView.ts        the six people
    institutionsView.ts  tools and safeguards
    radarChart.ts, timelineChart.ts, treeView.ts, designerView.ts
    portrait.ts        portrait / banner from an asset slot, or a placeholder
    assetsView.ts      debug asset checklist
    walkView.ts        the evening walk: map, reports, scenes; "You remember" clues
    tooltip.ts, dom.ts, style.css
archive/v2-random-dilemmas/   the previous random-draw content, for reference
```

The decision tree is built lazily: each node stores the state on arrival and
which act, act arcs and slot it is at. Picking an option creates the child once
and reuses it after that. The tree view shows the played path, the roads not
taken, and ✕ for options that were impossible, with a dashed line where each
act begins.
