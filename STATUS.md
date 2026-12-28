# STATUS

Read this at the start of every round and after any context compaction. Update it at the end
of every round.

## Pixel game (2026-12-22)

`/` is now the pixel game in `src/pixel/` (see README). It drives v2's `Game` and v1's engine
unchanged; the painted v2 moved to `/v2.html`. Everything below this section is about v2.
Same day, later: all art redrawn (nine agents, one per part), a WebGL2 light stage added, the maps
filled with about 1,100 plants and props, and the story retold in `src/pixel/story/short/`; v2's own
dialogue files are unchanged.
Later still: people who insist before a decree, Wren's account of the nights, hints of the disasters, hidden weight for
stability and prosperity at night, and a card for each person after the verdict. The user turned down limiting whom
the Ruler can hear in a day.
2026-12-23: made playable by touch, on its side and upright (README, *Keys*). Checked in emulated phones and a tablet, Chromium and
WebKit; not yet on a real phone.
Staged v2 work as it stood before this change: tree `10de403406c69703fae68114aef6ced496003647`.

## Current state (2026-12-03, round 5 closed: critic round 5's six blocking items and its should-fix list done; critic round 6 next)

**The whole game is written and plays end to end in the browser.** All twelve days (14
dilemmas, 44 options), the three evening walks (desk and nine places each time they are open),
what every resident says on a day that is not theirs, the things to look at on all five plates
and the frame of the walkaway are written dialogue. Only the overlay descriptions (`ov.*`) are still generated, and those print
`world.ts`'s own text on purpose. The catastrophe is now written and staged: six `years.*`
nodes, each at two places with its own marks in the street. After the last line the game shows an end page (verdict, successor,
catastrophe, the twelve decrees, export, new game).

- `bun run test`: 188 tests green (v1's own, parity for every fixture run, save round trip,
  decree checkpoint and the scene it restages, certain checks, every doctrine offered, Wren's
  place on a Fort morning, the bank guards, who the journal lists, every evening scene staged,
  the catastrophe's marks and the successor at the desk, nothing on a plate standing in
  anything else on any morning of any run, everything walkable to, nobody v1 has let out still
  drawn in a cell, linter, coverage).
- `bun run v2:lint`: 0 errors, 0 warnings. 694 nodes: 650 written, 44 generated. Three options
  are by consent, each proved winnable: `castellan-favor/hear`, `camera-grid/sensors`,
  `bank-suspicion/bounty`.
- `bun run v2:play`: 102 runs to an ending, 0 failed, 694 of 694 nodes read (100%), all 44 v1
  options decided, 53 distinct (successor, catastrophe, verdict) endings.
- `/harness.html`: 24 rows × 5 locations; 20 mornings cover all 151 distinct sights; every
  picture correlates with its locked plate.
- `bun run build`: static files in `dist/`. No console errors on a fresh load.
- Played by hand in the browser this round: day 6 (`castellan-favor`, including the walk to
  Noor's door and the consent check), day 10 (`teo-caught` at the Fort at night, with real
  dice), day 12 (`bank-suspicion`, by consent and by right), the whole walkaway and the end
  page, and a reload of a finished game. After the round-2 critic's fixes: day 1 at the
  Market, day 4 on the steps with the new crowd, a reload in the middle of day 4's aftermath,
  the walkaway with Wren at the desk and each resident where they ended up, the cracks, the
  end page and travelling the city after it, the journal's new tab and the begin-again warning.
  After the round-3 critic's fixes: the police-powers morning (Wren at her table, then at the
  Fort), day 7 with the parents on the terrace and the Ruler walking round the desk to them,
  Bank Row at its new scale, every repainted patch at zoom on plates A, B and D, the Fort's
  gate, the terrace at night, the arrest ending (no guards at the bank, cracks along the
  paving) and looking at the city after the last page. After the round-4 critic's fixes: Ruth
  behind her counter, Dunya's kitchen and Noor's street on the first evening (lit window, the
  Ruler indoors, then back on the stair), every window on plates A–E at night, the rebellion
  walkaway (harbour, then the Square, then the successor at the desk), every catastrophe's
  marks on its two plates, rain, the moved props on Bank Row, Brandt on the hall steps, Hollis
  behind his balcony rail, choices by arrow keys and Enter, and the hint to go home. After
  the round-5 critic's fixes: Bank Row with people at the right size at both ends of the
  street, the Market with its stallholders and shoppers, the last week of a full run on all
  five plates (every prop on the ground and clear of the others), the war Market, the cracks
  on the Market and in the Fort, shadows on the ground on every plate, the interface at
  1920×1080, the last page with the successor's line, and the Square after it.

Branch: `v2`. **I never commit** (your decision: commits are signed with your hardware key).
Everything is staged; suggested commit messages are in the *Commit log* below. Checkpoints for
rollback are tree ids from `git write-tree` (no commits involved); the latest is at the bottom.

How to look at it: `bun run dev`, open `/` (v1 is still at `/v1.html`). `/?debug` draws the
walk mesh, anchors, hotspots and occluders. `/harness.html` is every location in every world
state. `/annotate.html?plate=b` edits a plate's annotations; `/rig.html?who=wren` edits a
figure's rig and a portrait's eyes. `window.crops` is `{ game, stage, ui }`.

## Done

Phase 1
- v1 read; `docs/v1-inventory.md`, `docs/v1-enumeration.json`, `docs/v1-questions.md`,
  `docs/research/*`. Questions 1–4 answered; three authorised rule changes applied to v1.

Phase 2
- `docs/bible.md` (city, cast, locations, staging table, world state → what you see,
  walkaway), `docs/skills.md` (4 attributes, 12 voices, checks, doctrines, clock, journal),
  `docs/shotlist.md`, `docs/dialogue-format.md`.
- Art: style frame locked (`refs/locked/STYLE.png`), five plates (`refs/locked/plate-a…e.png`),
  six new figures (Ruler, Wren, Vale, Ines, Pau, Dunya) in the same recipe as v1's six.
  Everything is in `refs/manifest.json` with prompt, parameters and references; rejects are in
  `refs/rejected/` with a reason each.

Phase 3
- `src/v2/game/` (no DOM, no three.js; drives a v1 `Run`): `script.ts` + `expr.ts` (the
  format), `game.ts` (conversations, checks, clock, journal, doctrines, items, save/load),
  `skills.ts`, `doctrines.ts`, `world.ts` (v1 state → overlays and character states),
  `path.ts` (walk-mesh pathfinding), `scaffold.ts` (all of v1 as generated scenes),
  `autoplay.ts`, `coverage.ts`, `lint.ts`, tests.
- `src/v2/view/`: `stage.ts` (orthographic camera, plate, keyed occluders, figures with
  breathing/sway/walk in the vertex shader, half-resolution light pass, time-of-day grade,
  fog, vignette, weather particles, hover marks, pan/zoom with soft limits), `figure.ts`,
  `ui.ts` (dialogue column with log, portraits, numbered choices, check tooltips with odds,
  decree confirmation, day cards, toasts, map, journal, sheet, save menu with three slots and
  JSON export/import), `main.ts`, `style.css`.
- `src/v2/content/`: `cast.ts`, `stage.ts` (locations, staging table, residents),
  `plates/{a…e}.json` (walk polygons, holes, links, anchors, hotspots, occluders, lights; all
  five checked against the debug overlay), `dialogue/day01-papers.dlg`.
- Tools: `tools/v2-lint.ts`, `tools/v2-autoplay.ts`, `tools/v2-fixtures.ts`,
  `tools/niji-receiver.ts`, `harness.html` (screenshot harness, `src/v2/tools/harness.ts`).
- World-state art: four prop sheets (control, daily life, city, openness) cut into 32 props
  (`src/v2/assets/props/`, 468 KB) with `scripts/cutout-sheet.swift` and
  `scripts/install-props.sh`; placements per overlay and plate in `plates/*.json` (`props`):
  a cut-out, a painted polygon over the plate, or a bare mark where the plate already shows it.
- Characters are cut out with `rembg -m isnet-anime` (your instruction), trimmed by
  `scripts/trim.swift`; all twelve figures and portraits regenerated by
  `scripts/prepare-art.sh`.

Round 1 critic (fresh context) and what was done about it
- *The city does not change* → props placed for every overlay; the board is planked over,
  in the text and on the plate; cell bars are keyed by their iron grey so a prisoner stands
  behind them.
- *Soft-lock: title → new game during a conversation* → the UI cancels a running conversation
  when a game is attached or the title is shown.
- *The register is not hard and its case can be skipped; "I have heard enough" after one
  line* → Wren states the third option in the mandatory briefing; the fish seller argues it
  in the street, with a body; Noor names what half of being written down would be worth to
  her; the decision is closed until Noor has been heard.
- *Detain's motive is an off-stage villain* → the printer's boy is gone. A stamped baker asked
  Dace a fair question at six that morning; he is on the plate and says so himself.
- *Voices preach and tilt 9:1* → rewritten: fewer (about two thirds), none endorses, each
  option has voices pulling toward it; Soapbox speaks as "we", Hearsay as "they say",
  Threat Model as "assume".
- *XP about twice the design* → node 2, look 4, decision 30, 150 a level.
- *Outcome shown before signing; clock jumps; doubled line after a decree; "go down to the
  market" goes nowhere; arrival framing; slots; skipped day* → the confirmation says only
  that the seal cannot be unsigned; the hour is the day's until the next briefing; a decree is
  logged as a decree; the map opens after a briefing that sends you elsewhere; arriving frames
  the person the day is about; slots 1–3 load from the title with a confirmation; days are
  counted as lived (a skipped dilemma does not skip a day number).
- *Too close to the genre's leader in the passive tag and difficulty ladder* → passive lines
  carry five lozenges, not a bracketed tag; difficulties are plain / fair / steep / severe.
- *Night is flat and the Ruler vanishes; bare title; reload undoes a decree* → the Ruler
  carries a lantern after dark and the night ambient is lifted; the title shows the square at
  dusk; a signed decree is saved at once and a reload reads its aftermath again.
- v1 continuity: Dace asks "last employer" for the register and nobody asks why (v1's
  registry entry); his "a week teaches" is planted for v1's walk line; the magistrate "sat
  yesterday" so a week and "Thursday" agree; Noor's "tell Dunya she knows" now pays off.

Round 2 (widen)
- Dialogue, one file per dilemma in `src/v2/content/dialogue/`: `day02-bank`, `day03-bill`,
  `day04-elections`, `day05-railway`, `day06-noor`, `day06-favor`, `day07-law`, `day08-parents`,
  `day09-cameras`, `day10-truth`, `day10-caught`, `day11-powers`, `day12-vault`; `walks.dlg`
  (three desks, every walk place, branches in v1's own `when` order); `ambient.dlg` (residents
  by v1 flag, the Fort's hotspots, the walkaway frame). Every option has a present advocate
  and a cost you can see; the decision is closed until the person it falls on has been heard.
- Linter: the "by consent" proof is now real. A variable that is only ever set where a check
  succeeds is a *won variable*; an option is by right if it can be reached with every won
  variable false, otherwise at least one white check with three positive modifiers and
  `best + 3 >= target` must open it. The report lists the options by consent.
- Auto-player: a set piece that moves the Ruler (`@go` inside a conversation) no longer
  strands the explorer; it walks back before the next conversation.
- Stage: Noor is not on the plate while she keeps indoors (detained after act 1, or
  registered); her door answers instead. `@fade` is now a real cut to black and back (it did
  nothing before). After the death the Ruler's figure and lantern are gone from the plates.
  `@portrait who|none` turns the column's portrait; the epilogues use it.
- UI: the end page (above). Esc brings it back; "Look at the city" lets you pan the last
  state of all five plates.

Round 2 (tools and state figures)
- `/annotate.html` (`src/v2/tools/annotate.ts`): the plate annotator. Layers for the walk
  polygon, holes, links, anchors, hotspots, occluders, lights and props; drag corners, double
  click an edge for a new corner, Alt-click removes; draw new polygons; prop picker and painted
  patches; "Test a walk" runs the game's own pathfinder; walkable-cell overlay; figure ghosts
  at anchors; undo; a draft in the browser; download or copy the JSON for
  `src/v2/content/plates/<id>.json`. Tried in the browser with a real mouse.
- `/rig.html` (`src/v2/tools/rig.ts`): the cut-out and rig tool. Hips, feet and leg-split lines
  and up to four sway rings on the cut-out; a live preview that is the game's own `Figure`
  (standing or walking); the portrait with one lid per eye (place, size, tilt) and a Blink
  button; download or copy `rigs.json`. Tried in the browser with a real mouse.
- `src/v2/content/rigs.json`: rigs for all fourteen drawings (hair, scarf ends, coat tails,
  apron ties, hems sway), eyes for the nine faces whose eyes are open. Brandt, Ruth and Dunya
  are drawn with their eyes shut in a smile and the Ruler's face is under his hat, so they do
  not blink.
- Blinking (`src/v2/view/portrait.ts`): a lid in the face's own skin colour, read off the
  drawing under each eye, comes down inside an ellipse and a lash line closes it. The first
  version (one strip of skin pulled over both eyes) smeared hair and glasses and was replaced
  before any rig was written.
- Change-state drawings (`lookOf` in `src/v2/content/stage.ts`, `scripts/install-variants.sh`,
  `assets/variants/`): `noor-plain` (hands folded, no bread basket) wherever Noor is not at
  her stall; `brandt-sash` (a minister's sash) once `brandt_deal` is set. Figure and portrait
  both change; a change-state drawing can have its own rig.
- Noor after `noor-castellan/pay-castellan` is no longer on the market with her basket: v1
  says she is back at Castellan in a new suit. The line about the girl who keeps her pitch
  moved to the bread stall's description (`look.b.bread`).

Round 2 critic (fresh context) and what was done about it

Its verdict: the mechanical done-bar passes (endings, parity, no dead ends, coverage); four
blocking items, all about the picture and the words not agreeing. All four are fixed.

- *A stale portrait and name over evening walks and day openings* → the column clears its
  subject when a conversation starts with nobody (`ui.pump`); an evening visit is titled with
  the place.
- *The picture contradicts the text* →
  - Evening walks drew the day's cast outside while v1's scene is indoors: `WALK_SEEN`
    (`src/v2/content/stage.ts`) now lists, per walk, place and v1 scene, exactly who the scene
    leaves in plain sight; nobody else is drawn. The linter checks it against v1 and the plates.
  - Day 4, "the crowd behind him is large, and growing" (v1) was two market stand-ins: one new
    crowd sheet, cut into five groups; four of them (about forty people) fill the square behind
    Brandt, who now stands at the foot of the steps (`rally`), with Dace above the fountain and
    the two women and the boy up the alley. Any part of the crowd opens the crowd's conversation.
  - The morning after the death and the epilogue stops were empty: Wren is at the desk; each
    resident stands where their fate left them (`placements` in the walkaway and after the end);
    the epilogue goes to wherever that is with the new `@home who loc anchor`.
  - Cracks were narrated and not drawn: `Stage.drawCracks` draws hairlines between the plate's
    anchors once the walkaway says so.
- *One overlay description used on every plate described things that were elsewhere or not
  drawn* → every description rewritten to what the prop shows, with a second text where a plate
  draws the overlay differently (`here` in `world.ts`; the generated `ov.*` node is now
  `@look id`, which picks by location). No description mentions an undrawn person any more.
  Bare marks got a picture: planks painted across the door under Bank Row's steps and across
  the Fort's records-room door (`se_low`), torn paper on the Fort's flagstones
  (`stability_low`), an iron bracket on Hollis's balcony post (`cameras_refused`). `se_high`
  is the plain door the plate already paints, and says so.
- *"Look at the city" could not travel* → the map works once the game is over; no time passes.

Should-fix items, all done unless marked:
- A reload during an aftermath restaged the *next* day's cast with the Ruler alone at the
  entry: `Game.scene` is the decided dilemma's staging until its aftermath has been read; the
  Ruler is put back in front of the presenter and the day title stays the decree's day.
- Descriptions no drawing supports (Teo's hood up, his missing hoodie and laptop, Brandt's
  rosette and red pen, Hollis's clean coat and pass on a cord, Noor's pass on a cord, Teo's
  folder held in both arms) rewritten to the drawings. Brandt's rosette became the white card
  in his breast pocket, which the figure does have.
- The 23 `@v1 status` lines closing each resident's ambient lines are gone: they read as a
  relationship meter. v1's status is in the journal's People tab, as before.
- Doctrines were 8 to 2 for the four values. Four added for the firm hand, each offered by the
  person who argues it best, each worth the same three points: *A Name to Knock On* (Dace on
  what the stamp is for), *Someone to Send the Bill To* (Vale), *Somebody Always Sees* (Dace's
  fifty-seven thefts), *He Knew the House* (Dace, the harbour basin). *Ask Them* and *What
  Outlives You* were in the table but never offered; they are now (Noor's kitchen, the third
  evening's desk). A test fails if a doctrine can not be come by.
- Dice could remove a canon option: a failed white check locks until the bonus rises, and
  with every modifier found a double 1 still failed. A check that only a double 1 could lose
  (`certain` in `skills.ts`) now cannot fail and shows 100%.
- "A new rule" wrote over the game Continue opens without a word: Begin now says so once and
  asks again.
- The log could only be read during a conversation: the journal has a tab, "What was said".
- After an evening visit the map no longer pops back up: the Ruler is left standing in the
  place, the map button pulses, a line says the evening is not over. (The map still opens by
  itself after the evening desk, where the text ends on it.)
- Art seams: camera masts and loudspeakers scaled down; the third patrol pair at the bank
  removed ("two uniforms at the door"); plate D's ballot box moved clear of the crowd.
- README: a "v2: the city on foot" section at the top (what it is, where things are, the
  tools, the pages).
- Small things: the end page no longer lowercases names; the decree line says the seal is in
  your pocket; a decree's autosave updates the save label; the harness hides the Ruler in the
  rows after the walkaway; the character sheet says what a high voice actually does; two
  lines reworded (Schematic no longer calls the Ruler "a man"; Threat Model after `rigged`
  no longer reaches for a verdict).
- *Not done*: people met on evening walks still do not answer (v1's walk scenes are the whole
  of what is said there; making them talk is new writing with no v1 text under it). Day 1's
  framing at the Market was checked at 1440×900 and is fine there; I could not reproduce the
  critic's "speakers under the HUD" and changed nothing. `stage.debug` switched off at
  runtime still leaves its canvas until reload.

## Round 3 critic (fresh context) and what was done about it

The critic got the build, `refs/locked/`, `docs/v1-inventory.md` and `docs/bible.md`, and
nothing of my reasoning. Verdict: done-bar points 1–6 pass; 7 (world state shown), 8 (no
console errors… it counted staging errors) and 9 (no blocking items) fail. Four blocking items,
thirteen should-fix, a list of nits.

**Blocking, all fixed**

1. *Wren speaks at the desk while not drawn there* (the `teo-caught` and `police-powers`
   mornings cast her at the Fort all day). Now she is at her table until the Ruler first
   leaves the Square that day (`day.left`, set by `travel`, reset each morning), then where
   the day is. Tested, including across a reload.
2. *Arresting Hollis put "Guards at the bank" on Bank Row and in the walkaway.* `arrest` sets
   `vault_hole` as `guard` does; the overlay now also needs `!hollis_arrested`. The walkaway's
   look at the bank has its own card ("Years later · Bank Row") so it no longer reads as part
   of the legacy list. Tested on both routes.
3. *Flat-colour overlays did not sit in the plates and were misregistered.* Everything that is
   part of a wall is now a **patch** made from the plate's own pixels by `tools/patches.py`
   (new; see *Decisions*): both notice boards scraped bare (the wood or cork grown in from
   around the paper, paler where the sheets hung, a few corners left under their tacks), the
   Square's board papered a thumb thick (its own sheets hung again), planks across the
   Market's board and the two patched doors, the hill's shutters pulled to (the plate's own
   shutter leaves, set across the windows: the plate already drew curtains, so "drawn
   curtains" showed nothing), and Brandt's posters (his portrait in two inks on cream paper,
   spectacles pencilled on one). The lamp post in front of the Square's board has a traced
   occluder instead of a 50 px strip. Texts reworded to what is shown (board not wall, cork not
   wood, shutters not curtains, no rosette). The few remaining `paint` shapes (pale rectangles,
   the bracket, torn paper) have grain and are fainter.
4. *Figures on Bank Row were giants* (250 px against 147 px doors). The plate's figure is now
   180 px and cut-out props scale with a plate's figure, so the guards, the mast and the kiosk
   shrank with the people. Ruth's foot point behind her counter moved to keep her bust above it.

**Should fix**

- *Terrace*: the walk mesh now goes round the front of the desk (behind the balustrade, which
  has a traced occluder, as has the lamp on its pier) to the floor on the right; guests stand
  there and the Ruler walks round to them instead of talking across the desk.
- *HUD during a conversation*: Journal and Character open over a conversation (keys then
  belong to the page on top); Map answers with a line saying it can wait.
- *Clicks off the paving* within about 260 px of it walk to the nearest paving.
- *Words the picture contradicts*: twenty-odd lines reworded to the drawings (signal box on a
  brick base and Hollis at its hatch; Vale's dark suit and folder; Dace's cuffs on his belt;
  Noor's basket; Teo standing behind bars; the bank's arcade; Dace's keys; who takes Noor's
  basket; the warehouse's sliding door; the lamp "on the terrace"; "The desk is empty"; the
  ballot box on its trestle; the reading terminal out in the open; Ines and Pau in work
  clothes by the balustrade; a check modifier that claimed more than Noor had said).
- *Cut-outs*: the pale matte under `crowd-b` removed; loudspeakers 0.55 and the Market's moved
  away from the camera mast; the bank's guards face the other way from the patrols.
- *Map*: pins moved onto the districts they name (Old Fort on the bastion, Harbor Yard on the
  port, Bank Row under the towers, the Square on the fountain plaza, the Market on the stair to
  the antennas); the print is warmed to sit with the plates and darkens by lamplight at night.
- *Doctrines lean*: every `held` text now has a gain and a cost, on both sides; day 1's
  `detain` aftermath gives the stamped stallholders their due.
- *Journal › People*: lists only people a day or an evening has brought before the Ruler, and
  says "In the third cell…" for Noor while she is drawn there (`docs/v1-questions.md` item 14).
- *Cracks* keep to the paving (routed like a walker) and never cross a drop or a cell's bars.
- *After the end*: the city's overlays can be looked at (including the late ones and the
  cracks; nothing is learned from it, and the last page comes back only on Esc); the HUD no
  longer shows unspent points.
- *Fort entry*: the gate anchor and the patrol moved apart from where the Ruler arrives.
- **Asked, not changed**: three v1 options sit behind a check (`docs/v1-questions.md` item 13).
- *Not done*: audio and a settings page (volume, text size) are not in the brief's done-bar
  and are not built; Dace and Brandt are drawn broader than the crowd cut-outs (art, would need
  new figures); Wren's pale blouse reads cold away from the lamp at night.

**Nits done**: the nameplate clears when a day opens; the log stays scrolled on resize; the
begin-again warning says how to keep the old game; "After · The city without you"; "at midday"
gone from the boarded kiosk; the loaf is no longer "still warm" for days; the day-4 crowd's
feet are off the plate's bottom edge. **Left**: the map does not reopen itself after an evening
visit (a line says where to go); fixed-px HUD at 1920×1080; hover tip while the camera moves;
"Settled" listing sub-tasks; barriers that gate nothing; the roll line's wording; a scraped
board beside a free-press handbill column when v1's state has both.

## Round 4 critic (fresh context) and what was done about it

Verdict: bar points 1–6 pass; point 7 failed on three blocking items. All three are fixed.

**Blocking**
- **B1 Ruth stood on the bank counter like a figurine. Fixed.** She is behind the counter with
  the papers on it (plate C `counter` anchor, a new occluder for that counter, a lamp at it for
  the night scenes); Noor's `arcade` anchor moved along to make room.
- **B2 Most evening scenes drew nobody. Fixed, with a test.** `WALK_SEEN` is a table of
  `Evening` records for all 51 scenes: who is drawn, or which window or door is lit (`windows`
  in each plate's JSON), whether the Ruler goes in (not drawn until the scene is over), and one
  scene moved to the plate v1's text names (Noor's desk in the city offices is on the Square).
  `Stage.setBeacon` lights the window and the camera settles on it. Only `walk-1/teo-roof/0`
  is empty, because v1 finds the roof empty.
- **B3 The catastrophe was not staged. Fixed, with tests.** Each of v1's six catastrophes has a
  written `years.*` node at two places, with marks in the street made from the existing prop
  sheets (`AFTERMATH` in `world.ts`, `cat_*` props on the plates): rebellion (Harbor Yard,
  Square), war (Harbor Yard, Market), great breach (Bank Row, Square), red river (Market,
  Square), bank run (Bank Row, Market), Iron Ward (Square, Fort). From "years later" on, the
  city is drawn from v1's `after` state (`Game.worldState`), so overlays and weather show what
  the catastrophe cost; it rains when stability is 42 or under. The successor stands at the
  desk: Teo, Brandt, Dace and Hollis as themselves, Castellan as Mr Vale, the unnamed offices
  as a faceless grey figure (`successor.webp`, derived from an existing cut-out, no generation).

**Should fix**
- S1 HUD header is a solid plaque. S2 day-12 and day-1 text no longer narrates postures the
  cut-outs do not have. S4 Brandt stands on the hall steps, Wren left of the terrace lamp
  clear of the desk, Hollis behind his balcony rail (five rail occluders on plate D). S5 Bank
  Row's cabinet and boxes, lantern and bounty stand are on the pavement; the loudspeaker and
  the court benches are described as drawn; pale rectangles a little stronger. S6 the
  `stability_high` patrol is described neutrally. S7 rain falls downward, is denser, and
  cools and flattens the light. S8 plate A's looks match the plate. S9 day 12's lines know
  about the bank-roof evening. S10 after the last visit a note says there is nowhere else to
  call and the map shows the way home; the evening note is given once per visit, not after
  every look. S11 title cards are opaque, smaller, title above sub. S12 midday is no longer
  blown out. S13 system lines are larger; "What the city did not have" reads as narration.
  S14 v1's result on day 12 comes first as the record, and the written lines no longer repeat
  it. S15 the journal's People lists anybody the Ruler has spoken to (`vars['met.*']`), Wren
  from the first morning, and v2's own named people with their role; the loaf is under
  "Pockets". S16 choices take arrow keys and Enter, and 0 picks a tenth; a decree still needs
  its button. S17 Teo no longer says "Sir" on day 1; he stays on his roof before day 3 (his
  line there presumes nothing).
- Nits done: the check tooltip no longer claims a double one always fails; the choice tag
  shows the odds without a difficulty word that could contradict them (the word is in the
  tooltip beside the target); six clauses; shutters; "plain coat"; marble; small text sizes.
- **Not done: S3** (figures in differing finishes, and figures lit as flat cut-outs at night).
  It needs new art or a per-plate shadow pass; see Known issues.

## Round 5 critic (fresh context) and what was done about it

Verdict: bar points 1–6 pass; point 7 failed on six blocking items. All six are fixed.

**Blocking**
- **B1 The Ruler was sent to stand on a stair parapet to look at the van. Fixed, with a test.**
  Where the Ruler stands to look at a prop is now worked out from the walk mesh
  (`standNear` in `src/v2/game/layout.ts`: open paving in front of the thing, with room for a
  figure), or authored where that is not the place (`stand` on a placement). A test walks to
  every prop of every overlay on every plate.
- **B2 Bank Row's people were dolls beside the counters. Fixed.** Plate C is painted with
  depth; figures and props are scaled by where they stand along the street (`depth` in
  `c.json`, `figureAt` in `plates.ts`), in the game, the annotator and the layout tools.
- **B3 Endings that contradicted the picture. Fixed, with a test.** The war text no longer
  describes empty stalls in front of full painted ones (rationing, chalk numbers, one stripped
  frame); years later Brandt and Hollis are drawn where their epilogues leave them, not in a
  cell v1 has let them out of.
- **B4 Props stood on steps, in the fountain and in each other. Fixed, with a test.** All five
  plates were laid out again with a grid tool (`tools/plate-grid.py`, `tools/place.py`), and a
  test checks the footprints of every prop and person against each other on every morning of
  every fixture run and after the walkaway.
- **B5 Toy-size barriers and column, a giant camera. Fixed.** Barrier ×1.35, handbill column
  ×1.45, camera mast ×0.8, empty stall ×1.3, crowd cut-outs ×1.15.
- **B6 The Market was deserted from day 2. Fixed.** Three stallholders and two women with a
  child are residents of the Market by day, with lines of their own.

**Should fix, done**
- Day 12 no longer tips its hand (Wren's and Hollis's lines are neutral, Dace's arguments are
  whole, every aftermath has a doubting voice). A clue's recall wording is no longer printed
  on the evening it is found, nor in the journal before its day.
- Lines that disagreed with the drawing (who stands where on days 1, 2, 4, 5, 7 and 10 and on
  the walks); "four uniforms"; the menu's seed line; v1's "after midnight" is visited after
  midnight.
- Cracks are short hairlines where people stood, each pointing at the next; they no longer
  run across stairs like cables.
- Teo's and Noor's cut-outs: the ground strokes and backdrop left under their feet are gone
  (`tools/defringe.py`, run after `scripts/prepare-art.sh` if the art is ever prepared again).
- People cast a shadow on the ground, laid the way each plate's painted shadows fall (`sun`
  in the plate's JSON), fainter under lamps and in rain. Textures have mipmaps, so line work
  no longer shimmers as the camera moves.
- The Ruler's standing places by the warehouse door, beside Wren and at the rally are clear
  of the lamp posts and of the buttons at the bottom of the screen.
- Evening map pins keep their slot from one evening to the next.
- The interface is drawn larger on windows above 1440×900 (`uiScale`, up to 1.6×).
- The successor's two v1 lines no longer follow each other: the person's line is in the
  walkaway, the kind of successor is on the last page.
- Walking is no longer slow motion below 20 frames a second.
- Police barriers are no longer on Harbor Yard, where the only free ground was behind a roof.

**Nits done:** the dice line reads the same live and after a reload ("Soapbox +1: 6 against
10"); a hover label near the right edge flips to the left of the pointer; the Bank Row task
is named for what to do; v2's own people are listed in the journal once spoken to; the day
card names the season only when it turns; v2's lines use v1's majority spelling ("harbor");
Teo and Pau do not say "sir" (the bible gives Dace his); "after hours" at dusk.

**Not done:** the "I have decided" gates already name the person still to be heard, and were
left; crowd sizes in the text ("nine men") are not counted out in cut-outs; the Fort's painted
cabinets stand in the rain; disabled +/− in character creation are dim by design.

## Next

1. Critic round 6 (fresh context), then its list.
2. Your ruling on `docs/v1-questions.md` item 13 (three options by consent).
3. Walk the DONE list of the brief once more.

## Decisions, with reasons

- **v1's dilemma order is fixed, not random**, so there is no structure approval gate; the
  day-by-day arrangement is the bible's staging table.
- **v1's engine is imported unchanged** and driven through `startRun` / `choose`. A decision
  node names a v1 dilemma and option; nothing else in v2 can touch v1's state. The parity test
  replays each fixture's choices in v1 and in v2 and compares the final state and the walkaway.
- **Scaffold first.** Every scene v1 needs exists as a generated node printing v1's text; a
  written node with the same id replaces it. The game was complete and parity-green before
  any prose, and stays so while it is written. A generated aftermath that a written scene no
  longer uses is dropped, so coverage counts only what a player can reach.
- **Options are "by right" or "by consent".** By consent = behind a white check with at
  least three findable modifiers, winnable at the minimum skill. At least one option per
  dilemma is by right. The linter enforces it, so no v1 option can be closed for good. Day 1
  offers all three by right (it is the tutorial; the checks there buy knowledge, not options).
- **Passive checks: level + 6 ≥ difficulty.** With levels 1–4 at the start, 8 is common, 9
  needs a point, 10 a specialist. Tuned on day 1 so that a build hears about half the voices.
- **No numbers on screen during play**; v1's numbers appear only in the walkaway.
- **One plate per location for every hour.** Lighting is done on top (grade, lamps, windows,
  fog). Occluders are pieces of the plate redrawn over the figures; railings use a luminance
  key and cell bars an iron-grey key instead of a hand-cut polygon.
- **The Ruler's desk is on the terrace above the arcade** of plate A, not under it: the
  painted arcade is too dark and too shallow to stage a conversation in. Bible updated.
- **Home zoom 1.5** (wheel 1–2.3): at 1.0 the figures were too small to read as characters.
- **People stay where they are until the conversation about them ends**, and the HUD's day
  changes only when the next day opens; otherwise the aftermath played to an empty street.
- **The board is planked over, not carted away**, when v1 shuts it: v1's option says "shut
  the board down" and its walk says "the bread board is gone". Planks are something a painted
  plate can show; a missing board is not.
- **Day 1's decision needs Noor to have been heard.** All three options stay "by right"; the
  gate is on the question that leads to them. The auto-player, refused, hears the rest of the
  place and asks again.
- **Unnamed groups have bodies.** "Three stallholders" and "onlookers" stand on the market in
  cut-outs from the prop sheets (no new generations); the people in them speak as the fish
  seller, the baker, the porter, a child. None has a name or a portrait.
- **A decree is a checkpoint.** It is written to the autosave the moment it is signed, with
  the aftermath node to read again; nothing else is saved inside a conversation.
- **Nothing tells you what a decree will do before you sign it.** v1's outcome sentence is
  printed in the aftermath, where it happens.
- **Days are counted as lived** (`day = decisions + 1`), so skipping `bank-account` does not
  leave a hole in the calendar; the staging table's day numbers are an order, not a date.
- **Doctrines settle in 60–150 in-game minutes** (halved): a day is about 105.
- **Prop cut-outs are made with Vision masks and an outline-stopped flood** (they are hard
  objects on a flat ground); **characters with rembg isnet-anime** (hair and cloth edges).
- **Three overlays are "late"** (`bug_bounty`, `bank_guard`, and v1's fragility as cracks):
  they come about with the last decree or after it, so the walkaway shows them; they are not
  hotspots.
- **The auto-player reads both sides of every check**: odd runs fail each check once
  (white checks then pass on the retry), even runs pass; alternate pairs read hubs bottom-up.
- **Existing art is the style baseline** (Niji 8, HD, stylize 250, profile `8i65ueh`); the
  aerial city painting is the map, not a plate.
- **The shot list was written after plate B was submitted**, not before: a slip against the
  brief's order. Nothing else was generated before the list existed.
- TypeScript, Vite, Vitest, Bun as in v1; three.js is the only runtime dependency v2 uses.
  The d3 packages are v1's and go when v1's page goes.

- **The decision waits for the person it falls on.** On every day the question that leads to
  the decree is closed (`{needs …}`, with the reason shown) until one named conversation has
  been had. No option is removed by it; it only stops "I have decided" after one line.
- **Three options are by consent, not more.** `castellan-favor/hear` (Noor must agree to stand
  up in public: her children's father's name is in the file), `camera-grid/sensors` (Hollis
  must be asked whether it can count without seeing: it is his owl), `bank-suspicion/bounty`
  (the vault is Ruth's to open). Each check is white, repeatable, and certain with modifiers
  that can be found the same day. v1's own locks (`requires`) still show v1's reason first.
- **What v1 hides stays hidden in the checks.** A won check buys something that makes the
  choice harder (what Vale's contract does not say, what Dace knew about a house), never the
  fact v1 keeps for a walk or for the result.
- **Noor behind her door is a hotspot, not a figure.** v1 says she keeps indoors; a cut-out
  with a bread basket on the stair said the opposite.
- **Dead rulers do not walk.** In the walkaway the plates are shown without the Ruler; the
  portrait follows whose epilogue is being read.
- **The end page lists decrees, not scores.** v1's numbers are printed once, in the walkaway's
  last lines, where v1 prints them; the page that stays on screen shows the verdict's title,
  who came after, what happened years later and what was signed.

- **Niji 8 has no character reference.** `--oref` and `--cref` are refused, a whole-image
  `--edit` and a text-only re-prompt both draw somebody else. What keeps a character is a
  *masked repaint* in the editor: erase only the part that changes, leave the face alone. That
  is how `noor-plain` and `brandt-sash` were made.
- **Teo has no hooded drawing.** Two repaints were tried and rejected: with his head inside
  the mask the model redrew him with lighter skin and straight hair; with his face left out of
  the mask the hood came out as a hat floating beside his head. A wrong Teo is worse than an
  unchanged one, so his change stays in the text (five different roof scenes by flag) and I
  stopped generating. `teo-jacket`, `noor-castellan`, `noor-city`, `hollis-clean` and
  `dace-keys` from the shot list were not attempted: placement, props and text carry them.
- **A decision that sets no flag of its own can still move someone.** `homeOf` takes the set
  of decided options as well as v1's flags, for the one case that needs it (Noor after
  `pay-castellan`: v1's flags there are shared with other options).

- **The text follows the picture, not the other way round.** After round 2 the rule is: a
  description may say only what the plate or the figure draws, plus what cannot be seen from
  where the Ruler stands (what is in a pocket, behind a door, on a page). It cost some good
  lines (the sheet over the laundry's camera, the three students, the man reading his paper
  too long). Generating a drawing for each would have been thirty more grids.
- **Evening walks show only who v1's scene leaves outside.** Most of v1's evening scenes are
  indoors or overheard, so `WALK_SEEN` is mostly empty lists, and that is right: the Ruler is
  alone in a street at night.
- **The crowd is one conversation.** Four cut-outs, one node (`be.crowd`). Three more crowd
  conversations would have been filler.
- **The control-side doctrines are Dace's and Vale's, not a narrator's.** Each is offered at
  the line where a decent person makes the case from experience, and its "held" text has the
  same kind of sting as the others. None is a trap: they give as much as the rest.
- **A certain check is certain.** The linter already proved every consent check reaches
  `best + 3 ≥ target`; the rule that double 1 always fails made that proof worth less than it
  said. The exception is narrow: it applies only when nothing but a double 1 could fail.
- **What is part of a wall is repainted from the plate, not drawn over it.** A scraped board,
  planks, shutters and posters are *patches*: `tools/patches.py` cuts the region out of the
  locked plate, rebuilds it from the plate's own pixels (the wood grown in over the paper,
  the plate's own sheets and shutter leaves moved and warped) and writes a webp that the stage
  puts back pixel for pixel (`"patch": true`). No generation, so nothing for the manifest; the
  script is the record. Run it again after a plate changes
  (`/Users/wehi/.local/share/uv/tools/rembg/bin/python -I tools/patches.py --preview DIR`).
- **A plate has its own figure height** (`figure` in its JSON; Bank Row is 180, the rest 250)
  and cut-out props scale by `figure / 250`, so a prop sized against people stays sized
  against them.
- **Wren is where the Ruler needs her.** On mornings staged elsewhere she is at her table for
  the briefing and goes ahead of the Ruler only once the Ruler has left the Square
  (`vars['day.left']`). Drawing her where she speaks beat keeping the cast list literal.
- **The city can be looked at after the end**, and nothing is gained by it. The last page is
  shown once; Esc brings it back.
- **The journal lists people by who has been met**, not v1's whole cast: names the player has
  not come across are not given away.

- **Evenings indoors are a lit window.** v1's evening scenes mostly happen in rooms the plates
  do not show. The window or door is lit, the camera goes to it, and the Ruler is not drawn in
  the street while inside. No new art, and the picture says where the scene is.
- **The catastrophe is shown with what is already drawn.** Crowds, barriers, patrols, empty
  stalls and sealed boxes from the prop sheets, placed per catastrophe on two plates, with the
  hour and the weather doing the rest. No generation was spent on it.
- **After the death the city is v1's `after` state.** The numbers v1 computes for the years
  later drive the same overlays and weather as during the reign, so the cost of the
  catastrophe is seen by the same means as everything else.
- **A successor with no name has no face.** v1's offices ("an ambitious minister", "the Censor
  General") get one grey figure at the desk; the named ones are themselves.
- **The choice tag shows odds only.** The difficulty word names the target, not the chance,
  and beside a high percentage it read as a contradiction.

- **Bank Row is drawn with depth; the other plates are not.** It is the one plate painted
  down a street. One figure height made the near counters giants or the far tower's doorman a
  doll; a linear scale between two measured points fits both.
- **Layout is tested, not eyeballed.** Footprints for every prop and person, checked for every
  fixture run, so a later placement cannot quietly put a kiosk in a kiosk.
- **Residents before crowds.** The Market gets two small groups with lines, not a milling
  crowd: they are cut-outs already on the prop sheets, and no generation was spent.
- **Shadows follow the painting.** Each plate has one painted light; a shadow that moved with
  the clock contradicted the lamp post next to it.
- **The interface scales with the window, the picture does not.** CSS `zoom` on the UI layer
  from 1440×900 up; the stage already fills the window.
- **v2 is spelled as v1 mostly is.** v1 is American with six British slips
  (`docs/v1-questions.md` item 16); v2's lines were rewritten to match, ids untouched.

## Changes to v1 (authorised 2026-12-03)

See `docs/v1-inventory.md` section 14: `bank-account` skipped when Noor is detained; a charged
Teo cannot be the Steward; Brandt rules only by his deal and cannot rebel against himself.
Nothing else in `src/engine/` or `src/content/` has been touched.

## Additions beyond v1

Everything here is connective; none of it changes a dilemma, an option, an effect or an ending.

People and places
- **Wren**, the Ruler's secretary (v1 implies an office). Names for v1's unnamed people:
  **Vale** (Castellan's envoy), **Ines** and **Pau** (Teo's parents), **Dunya** (the
  neighbour). The protagonist is "the Ruler" and is drawn.
- Five locations and their layouts: Assembly Square, Market and Antenna Hill, Bank Row,
  Harbor Yard and Dock Street, the Old Fort. A twelve-day calendar in four seasons, with
  times of day. Which character argues which option (bible, section 3).

Systems
- Four attributes (Voice, Source, Veil, Ward), twelve inner voices, passive/white/red checks,
  experience and levels, ten doctrines, the clock, the journal, items.
- Overlay descriptions (`src/v2/game/world.ts`): what each v1 flag or axis looks like in the
  street, where v1's text does not already say.

Day 1 as written
- The licensing rule made concrete: anything posted in public carries a licensed printer's
  stamp; **a printer on Bank Row** holds the license and keeps a copy; stallholders pay him
  each season for price cards.
- **Three stallholders, unnamed**: a baker with a stamped stall, whose question to Dace at six
  that morning ("either that rule is for all of us, or I'd like my money back") is what began
  the arrest (white Soapbox check on Dace); a fish seller who pays for her stamp in
  instalments and wants Noor "written down like the rest of us"; a porter who lost eleven
  days' wages to an unsigned dock-work notice **"three winters back"**, Dace's reason for the
  rule. Two women and a child among the onlookers.
- **The magistrate sits on Thursdays** and sat yesterday (v1's walk says "Thursday, they say";
  v1's option says "a week").
- Noor asked for papers **eleven months ago** and has had no answer; with a line in a book she
  could buy flour by the sack and rent an inspected oven. Her own **oven's flue is wired on**
  (Dunya, if Noor trusts you enough to send the message). She gives the Ruler **a loaf** if
  the conversation goes a certain way. Her children are never given ages or names.
- In the register branch Dace asks her **last employer**; she answers "in four words" that the
  player does not hear (v1 reveals them on the first walk) and nobody asks why she left.
- When v1 shuts the board, a constable strips the cards and **nails two planks across it**.
- When Noor is detained, **"the girl from the next stall"** takes her basket up to Dunya.
- Dunya: an onion stall, **eleven seasons** of paying the printer, a lodger she found on the
  board, the children behind her shut door; her remark that the last ruler to come down the
  street "opened the wrong drain".
- The desk stands outside because **the hall roof leaks**. Wren's "Monday" (the city has to
  open again after whatever you decide).
- Hotspot texts on the market plate: the board, the stamped bread stall, the scales, the fish
  stall with its instalment ticks, Noor's door, Teo's roof with its antennas.
- The Ruler carries **a lantern** after dark.

Days 2–5
- Day 2: Ruth's shipping-agent fraud nine years ago and the forty families; the discretion
  line under box eleven of the account form; the harbour paymaster's letter; Noor's six-circle
  ledger drawing.
- Day 3: the wording of the bill's clauses one, two and four; Teo's father driving him and
  parking behind the fountain; Dace's "bank run" argument.
- Day 4: Brandt's "ASK US" rosette; a docker, a clerk and a woman in the crowd; Wren's
  resignation remark; "after the harvest"; crowd stand-ins on plate A.
- Day 5: the eight-ten stopped on the viaduct and the signalman's lamp; contract clause nine
  (a year's fees as damages, warranties lapse) and clause fourteen (liability capped at a
  year's fees); Hollis's nine days under the signal box, the ninth-train double click, his
  Water Board dismissal and the bucket carried up five floors; Vale's "eleven other cities";
  the tea boy's fifth bug; the store room under the platform; plate D hotspot texts.

Days 6–12
- Day 6 (`noor-castellan`): what the city runs on Castellan (four hundred clerks); the extra
  unlogged name, with a date and initials, that is also the maintenance route; nineteen other
  cities, two of which run hospitals on it; the offer letter and its Schedule C; the ticket
  closed the week she left; no inspection clause in the city's contract; one fifth off for
  three years set against a school roof, the pumps and coal.
- Day 6 (`castellan-favor`): no complaint was ever laid at the Fort; passage for three and a
  month's keep; seven days counted on a wall; the biscuit tin behind the oven brick; the walk
  from the desk to her door before the decree.
- Day 7: forty ordinances; Wren's nineteen years in the office; "the month" (drains, nine
  hundred letters); Brandt's drawer of letters; page 3 against the ninth schedule on page 388;
  the flood year; page 212's sentence; forty tellers; the nurse and the word "device".
- Day 8: Ines keeps a chandler's books and Pau drives a harbour crane; the van; the door off
  its hinges; "It's nothing bad, Dad"; the boy in the harbour basin; a constable called Harker.
- Day 9: the brass owl; sixty-one thefts and four charged; the lost child; old Marta's pension
  book on Tanner's Row; Dunya's lodger.
- Day 10: sixty rifles; forty-one names; "printer"; the Works ministry; six lieutenants; "What
  I carried"; Wren sending a car for Brandt. The arrest takes "the Councillor and his six
  lieutenants", as v1 has it, and no more.
- Day 11: the three lines of the request; Dace knew the house; eleven ledgers.
- Day 12: the polytechnic students' proposal (v1's bounty, given authors and a letter you can
  hand to Ruth); eleven thousand accounts; four uniforms; Ruth's "minuted".

Walks, residents, the Fort
- An arrival line for each walk place and a voice or two after v1's scene; the three desks
  with Wren's lamp; branches follow v1's `when` order exactly.
- One or two lines per resident per state (Brandt's card that says STOLEN, his memoirs in
  the cell, the Minister inspecting a drain; Hollis's owl in pieces; Vale winding up; Dunya
  with two children's coats). They no longer end in v1's status line (see round 2 critic).
- Brandt's campaign token is a white card in his breast pocket ("ASK US", later "STOLEN");
  v1 names no token. The third evening's desk has one more line of the Ruler's own ("The lamp,
  the desk, the drawer with the keys in it").
- The Old Fort's hotspots: the charge desk and its bell, three cells in the powder magazine,
  the record room, the iron door and its key on a nail, the board, the well.

Walkaway
- The frame around v1's texts: night at the desk, morning with someone else at it (Wren
  knocks twice, "as she has every morning for nineteen years"), the old pages read out, the
  years, the six epilogues each at a place with that person's portrait, the verdict at first
  light, then v1's numbers. The end page after it.

- Round 4: a place line and a description of the street for each catastrophe, at two places
  each (v1 gives one paragraph and no place); "Somebody says 'come in', and it is not your
  voice"; the successor at the desk; a view of Bank Row in the week of the last decree when
  the bounty or the guards are part of it.
- Round 4: evening intros reworded to the plates (which door, which window); Noor's evening
  at the city offices is staged on the Square, where v1's text puts it.
- Teo is on his roof from day 1 (v1 introduces him on day 3). He says "Mind the cable" and
  nothing that presumes the bill.

- Round 5: lines for the three stallholders (and what they say of the van and of a thin
  season) and for the two women and a child; the war's Market described as rationed rather
  than emptied; place lines for Brandt and Hollis years after their cells; "Excellency" from
  Pau, and once from Teo after he has been questioned.

## Known issues

- **Critic round 4, S3, partly done in round 5:** people now have shadows on the ground and
  cleaner feet, but the figures are still in slightly different finishes and take no light of
  their own from a lamp beside them at night. That needs new drawings or a per-figure light.
- Props that stand in for people (crowds, patrols, the stallholders) have only a contact
  shadow, not a cast one.
- The Fort's painted cabinets stand in the open in every weather; crowd sizes named in the
  text are not counted out in cut-outs.

- Dunya is listed in the journal once spoken to in the street; hearing her through her
  kitchen door on the first evening does not list her.

- **Most figures have one drawing.** Noor (basket or not) and Brandt (sash or not) change;
  Teo, Hollis, Dace and the hired or Castellan Noor do not change clothes with their fates,
  and since round 2 the text no longer says they do: their change is in where they stand and
  what they say.
- People met on an evening walk are drawn but do not answer; v1's scene is all that is said.
- The day-4 crowd is four still cut-outs: it breathes as four pieces and does not thin out
  when the text says people begin to pick up their baskets.
- Patches (`tools/patches.py`) are built from one plate at one light; they take the hour's
  grading with the plate but a board scraped at noon is the same board at night. The pale
  rectangles, the camera bracket and the Fort's torn paper are still simple painted shapes.
- No audio and no settings page (volume, text size). Not on the brief's done-bar; not built.
- Dace and Brandt are drawn broader than the crowd cut-outs beside them; the loudspeaker is
  more photographic than the plates. Fixing either means new generations.
- Art consistency (round 1 critic): Dace reads as a modern patrolman; plates D and E are
  warmer than A and B; portraits vary in finish; plate E's painted cabinets are there in
  every state.
- The clock sets the light and settles doctrines and is otherwise not a pressure; the map is
  fast travel only.
- Rigs are one hip line, one leg split and sway rings on a single cut-out: there are no
  separate limbs, so the walk is a leg swing and a bob, not a drawn walk cycle. The blink is a
  drawn lid, not a second drawing of the face. `/rig.html`'s "Revert to the file" asks with a
  browser confirm.
- `refs/incoming/` is the Niji receiver's inbox and is empty; the receiver
  (`tools/niji-receiver.ts`) only answers pages on nijijourney.com.
- `@face` is accepted and ignored.
- Frame rate, measured 2026-12-03 in the built-in browser on this Mac (Apple M5, integrated
  GPU, canvas 2160×1350 at device pixel ratio 2): 60 fps on all five plates, p95 frame time
  17.6 ms (vsync). A frame is 4 passes, 11 draw calls, 20 triangles. Drawing the whole scene
  20 times per frame still held 60 fps, so there is at least 20× headroom here. Not measured
  on Intel integrated graphics; I have no such machine.
- "Papers, please" (v1's title for the first dilemma) is also the title of a well-known game.
  It is v1 canon, so it stays unless you say otherwise.
- A Vite dev server not started by me is running on port 5173; I use it and leave it alone.
- `docs/v1-questions.md`: **item 13 is open** (three v1 options behind a check); items 5–12
  and 14–16 stand on their defaults unless you object (15: "Brandt's people" while Brandt is in
  a cell; 16: v1 spells some words two ways).

## Generation count

23 grids (92 images) generated for v2 on 2026-12-03, all logged in `refs/manifest.json`:
19 images kept (style frame, five plates, six figures, five prop sheets, two change-state
repaints), 73 rejected with a reason each. The 23rd grid is the crowd sheet for day 4. The last six grids were the change-state attempts:
one `--edit` and one text-only Noor (both off-model), then masked repaints of Noor (kept),
Teo twice (both rejected) and Brandt (kept). Two further submissions with `--oref` / `--cref`
were refused by Niji 8 before rendering and cost nothing. No credits bought, no plan or
setting changed.

## Commit log (suggested messages; you commit)

1. `docs: v1 inventory, enumeration, questions and research` — docs/, tools/v1-*, STATUS.md
2. `v1: skip the bank arc when Noor is detained; fix Teo and Brandt succession contradictions`
   — src/engine/, src/content/*.json, tests, README.md
3. `docs: v2 bible, skills, shot list; art: style frame, five plates, six figures` — docs/,
   refs/, assets/, src/assets/
4. `v2: game layer over the v1 engine (dialogue format, checks, clock, journal, saves,
   scaffold, parity test)` — src/v2/game/
5. `v2: three.js stage, UI, plate annotations, day 1 written; v1 moves to /v1.html` —
   src/v2/view/, src/v2/content/, index.html, v1.html, vite.config.ts, annotate/rig/harness.html
6. `v2: dialogue linter, coverage auto-player, format docs` — src/v2/game/{lint,coverage}*,
   tools/v2-*, docs/dialogue-format.md, package.json, STATUS.md
7. `art: cut characters with rembg isnet-anime; prop sheets and cut-out pipeline` — scripts/,
   src/assets/, src/v2/assets/props/, refs/
8. `v2: world-state props on all five plates; screenshot harness` — src/v2/content/plates/,
   src/v2/view/stage.ts, src/v2/tools/, harness.html
9. `v2: round 1 critic fixes (day 1 rewritten, stallholders on the plate, gated decision,
   decree checkpoint, lantern, title backdrop)` — src/v2/, docs/, STATUS.md
10. `v2: write days 2-5 (bank account, Teo's bill, elections, railway audit)` —
    src/v2/content/dialogue/day02…05, src/v2/content/stage.ts
11. `v2: write days 6-12, the walks, the residents and the walkaway; prove consent options in
    the linter` — src/v2/content/dialogue/, src/v2/game/{lint,autoplay}.ts, tools/v2-lint.ts
12. `v2: end page, real fades, no Ruler after the death, portraits in the epilogue` —
    src/v2/view/, src/v2/content/dialogue/ambient.dlg, STATUS.md, docs/
13. `v2: plate annotator, rig tool, rigs and blinking for every figure; change-state drawings
    for Noor and Brandt` — src/v2/tools/, src/v2/view/{portrait,figure,stage,ui,main}.ts,
    src/v2/content/{rigs.json,rigs.ts,stage.ts}, src/v2/game/game.ts, annotate.html, rig.html,
    scripts/install-variants.sh, assets/variants/, src/assets/, refs/, docs/, STATUS.md

14. `v2: round 2 critic fixes (pictures agree with the text: walk casts, day-4 crowd, the
    city after the death, cracks, per-plate overlay descriptions; aftermath restaging, control
    doctrines, certain checks, log tab, begin-again warning)` — src/v2/, docs/, refs/,
    README.md, STATUS.md
15. `v2: round 3 critic fixes (patches painted from the plates, Bank Row scale, Wren's place,
    bank guards, terrace walk mesh, text to the drawings, map pins, journal, looking after the
    end)` — tools/patches.py, src/v2/, docs/, STATUS.md
16. `v2: round 4, part 1 (Ruth behind the counter; every evening scene shows its speaker or a
    lit window)` — src/v2/, STATUS.md
17. `v2: round 4, part 2 (each catastrophe staged in the streets, the city after it from v1's
    numbers, the successor at the desk; rain, cards, midday, keyboard, journal, go-home hint,
    text to the drawings)` — src/v2/, src/assets/figures/successor.webp, STATUS.md
18. `v2: round 5 (Bank Row drawn with depth, every plate laid out again and tested, Market
    residents, endings that match the picture, day 12 rebalanced, shadows on the ground,
    hairline cracks, interface scale, spelling as v1)` — src/v2/, src/assets/figures/,
    tools/{plate-grid,place,props-sheet,defringe}.py, docs/{bible,v1-questions,shotlist}.md,
    STATUS.md

## Checkpoints (`git write-tree`)

- `46841bf660ff47fb32448cc85f96d7a01d3f3589` — after phase 2 docs
- `59cb4a855fab0ad763b33c6d3b0da4977ef2e3ef` — engine without UI
- `28cc20fc403670182b69dc93e4faac5b1adaa7d3` — round 1 build: slice playable, linter and coverage green
- `466326319471caa2df8ba83c2ee6f7e975806fbc` — round 1 closed: props on plates, critic fixes, day 1 rewritten
- `6297b2a2f23ec87e3a7c3b68c91c97ffaac702da` — round 2: days 2–5 written
- `2bb8e7a3faca054c3449faea2e3d44d033ef5c49` — round 2: days 6–12 written
- `95f6050b3e7071ed4138ce4cc375dd60ee825408` — round 2: everything written, end page, docs
- `7b22f7c9848d0296da26b08d87cbabd7c822003e` — round 2: annotator, rig tool, rigs and blinking, change-state drawings
- `9df5126aad38a0d5b0d9a413be068769d51ec9e8` — round 2 closed: critic round 2's list worked through, before critic round 3
- `08d8748df53c096176ca73f2501e18d6baa8e8b5` — round 3 closed: critic round 3's list worked through, before critic round 4
- `a4c8fb756b85115a1696ae502d7083fb7b282865` — round 4 part 1: B1 and B2 fixed, B3 and the should-fix list open
- `93bb46f56de0a0a62b007e852beb46ebf4acd020` — round 4 closed: critic round 4's list worked through, before critic round 5
