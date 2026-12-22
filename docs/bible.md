# CROPS v2 bible

An extension of `docs/v1-inventory.md`. Anything here that v1 does not state is connective
material and is listed again in section 9 and in `STATUS.md`. Nothing here adds, removes or
alters a dilemma, an option, an effect or an ending rule.

## 1. Rules of staging

1. **The plot is v1's.** A decision node names a v1 arc and option; v1's engine applies it.
   Dialogue files never set a v1 flag or number.
2. **Hard at the moment of choosing.** Before every decision the player has heard each option
   argued by someone competent who has something to lose. The option v1 rewards is never
   argued by the nicest person in the room by default.
3. **No sermon.** Nobody says what the game is about. No character or voice names the four
   values as a creed, calls an option right, or predicts the walkaway.
4. **Hidden stays hidden.** During play v2 never states: fragility; any number; who probes
   the bank at night; that Hollis is trying to report the hole (until v1's own walk scenes say
   what they say); what the weapons are for beyond v1's text; who inherits. Voices may
   *notice* only what v1's clue texts already contain.
5. **The city shows the state.** Every visible change in section 6 is a pure function of v1's
   `GameState`. No v2 variable changes the look of the city or of a v1 character.
6. **Skills change the road, never the destination.** A check can open a line, a hint or the
   persuasion needed to offer an option. It cannot change what an option does.

## 2. The city as v1 implies it

A walled port on a strait, with an empire on the far shore. Old stone below, glass towers
above: carriages, gas lamps and physicians share the streets with laptops, face-matching
cameras and an encrypted messenger a sixteen-year-old wrote on a roof. The anachronism is the
setting, not a mistake to be explained.

- **Who rules.** One Ruler ("you"), by habit rather than by any text anyone can point to.
  There is an old assembly hall and at least one Councillor, so there was once a council.
  Whether there are elections is the player's decision in act 1.
- **Who runs things.** Castellan Systems, a foreign vendor in a glass tower, wrote the
  software of the bank, the railway and the city offices, and forbids anyone to read it.
- **Who speaks.** Posting on a message board needs a licence when the story opens ("the
  licensing rule is clear"). There are forums, broadcasters and "airwaves", and a radio tower.
- **Who is paid.** One city bank. No papers, no account; the docks pay only into accounts.
- **Who keeps order.** A police station in the old fort; one sergeant we ever meet.
- **Who is new.** Migrants arrive without papers. Noor is one; she is also the engineer who
  wrote Castellan's payment code.
- **Time.** Four seasons of one rule. Then the Ruler dies, and "years later" something
  happens to the city.

The Ruler has no name, no gender and no face. System text says "the Ruler". People address
you in character: Dace "sir" (a policeman's word for rank, which he would say to anyone at
that desk), Pau "Excellency", Wren "Excellency" when annoyed and nothing otherwise, Brandt
"my friend", Ruth "if you'll sign here", Hollis by whatever he is holding, Teo and Noor by
nothing at all.

## 3. Cast

Looks start from the existing drawings in `assets/` (the style baseline). "Sides" lists the
option each person argues; **bold** marks options v1 scores against the four values, to show
that those always have a competent advocate.

### v1's six

**Teo**, 16. Mustard hoodie, cargo trousers, round glasses, a laptop older than he is.
- *Wants* to be read. Not agreed with: read.
- *Fears* being handled: thanked, filed, watched, explained to his parents.
- *Sides:* `teo-bill/sign`; `brandt-law/comment`; `camera-grid/refuse`; `teo-truth|caught/trial`
  (he will testify).
- *States:* `teo_heard` → chalk dust on his sleeves, grins easily. `teo_ignored` → polite,
  doesn't take his headphones off. `teo_listened` → brings the red-inked printout everywhere.
  `teo_questioned` → one hand in his pocket, the laptop shut against his ribs, answers in one word. `teo_followed` → looks
  at the street before he looks at you. `teo_betrayed` → the laptop stays shut; you are not shown what he is doing.
  `teo_owned_up` → meets your eye again. `teo_confessed` → the same hoodie as last night, tired.
  `teo_caught` → the same, with a split lip. `teo_punished` → absent from every location.

**Noor**, late 30s. Orange headscarf, green work dress, flour to the elbows, glasses.
- *Wants* a place where the rules about her are written down and the same on Tuesday.
- *Fears* lists. She has been on one before.
- *Sides:* `papers-please/release`; `bank-account/open-payments`; `noor-castellan/publish`
  and `hire`; `castellan-favor/hear`. She supplies the argument against cameras through v1's
  walk scenes only.
- *States:* start → bread basket at the market. `noor_detained` → in the fort's third cell
  through act 1, then home, door on the chain. `migrant_registry` → polite, door a hand's
  width; later a packed bag by it. `noor_unbanked` → coin jars. `noor_banked` → a job offer
  pinned up. `noor_hired` → ink instead of flour, still in her apron, the city pass in its pocket, children under the
  desk. `noor_whistleblower` → reporters on her stairs, lawyer's letter on the table.
  Signed the silence agreement (`noor-castellan/pay-castellan`) → Castellan suit and badge;
  not on the plates (she is in the tower), a girl keeps her pitch and the bread stall says so.
  Away from her stall she is drawn without the basket (`noor-plain`).
  `noor_deported` → gone; the flat first empty with a drawing on the door, then repainted.

**Councillor Brandt**, 60s. Vast, bearded, three-piece suit, watch chain, a smile like a
door held open.
- *Wants* the chair. He believes, sincerely, that he would use it better.
- *Fears* being laughed at.
- *Sides:* `brandt-elections/elections`; **`brandt-law/pass`**; **`teo-truth|caught/deal`**.
- *States:* start → hands behind his back, watch chain, a card in his breast pocket, a crowd.
  `elections` without `censor_office` → the card says "STOLEN".
  `censor_office` → no posters; speaks quietly, in rooms. `opaque_laws` → carries his law like
  a hymnal. `plain_laws` → red ink on his cuff. `brandt_deal` → minister's sash.
  `brandt_arrested` → fort cell, coat folded for a pillow. `brandt_exposed` → fort cell,
  reading, writing.

**Hollis**, 70s. Goggles in white hair, a coat that is mostly pockets.
- *Wants* to be allowed to look inside things.
- *Fears* being right and unheard. It has made him loud.
- *Sides:* `railway-audit/audit` and `secretly`; **`camera-grid/build`** (it is his idea and
  he argues it well); `camera-grid/sensors` once pushed; `police-powers/simplify`;
  `bank-suspicion/ask`.
- *States:* `hollis_trusted` → talks with his hands. `hollis_angry` → doesn't stop working
  when you arrive. `hollis_heard` → still curt, but turns the screen toward you.
  `secret_code` → keys to the locked room under the station on his belt. `camera_grid` → clean
  coat, a lanyard, proud. `cameras_refused` → the prototype in pieces on the balcony.
  `hollis_arrested` → fort cell, taking the lock apart with his eyes.

**Ruth**, late 50s. Cardigan, reading glasses on a chain, a clipboard she holds like a shield.
- *Wants* the day to end with every form in its tray.
- *Fears* being the one who signed.
- *Sides:* **`bank-account/back-ruth`**; `brandt-law/plain` (she has to apply the law at a
  counter); **`bank-suspicion/guard`** and **`arrest`**.
- *States:* `open_payments` → half the counters closed, working late on fee tables.
  `vault_hole` (guard) → uniforms at her doors, sleeping well. `hollis_arrested` → relieved,
  and checking the night logs anyway. `bank_fixed` → rehearsing an apology. `bug_bounty` →
  a bounty ledger where the clipboard was.

**Sergeant Dace**, 50s. Heavy, moustached, uniform pressed, tired the way honest men get.
- *Wants* a rule he can enforce without having to decide who deserves it.
- *Fears* the night something happens and he was not allowed to stop it.
- *Sides:* **`papers-please/detain`**; **`teo-bill/question`**; **`brandt-elections/rigged`**;
  `castellan-favor/decline` (she served her week; a vendor is not a court);
  **`teo-parents/follow`**; **`camera-grid/build`**; **`teo-truth|caught/arrest`**;
  **`police-powers/grant`**; **`bank-suspicion/guard`**.
- *States:* `police_powers` → a ring of keys, a new coat, men behind him. `audited_police` →
  a logbook under his arm, which he resents and fills in properly. Otherwise his beat.

### v1's unnamed people, given names (additions)

- **Wren**, the Ruler's secretary, 40s. Grey suit, ledger, never sits. New as a *person*; the
  office is implied by "your office took hers for the register". Wants the city to open on
  Monday; fears a Ruler who governs by mood. Argues the administrative option, well:
  **`papers-please/register`**, **`bank-account/order`**, **`teo-bill/file`**,
  **`brandt-elections/refuse`**, **`railway-audit/certificate`** (cost), `brandt-law` (reads
  out what passing it buys), **`teo-caught/punish`**, `police-powers/logged` (she likes
  records), **`castellan-favor/deport`** (the budget).
- **Mr Vale**, Castellan's envoy (v1: "Castellan's envoy… he says"). Courteous, exact, never
  lies and never volunteers. **`railway-audit/certificate`**, **`noor-castellan/pay-castellan`**
  (fix first, announce never: he makes the responsible-disclosure case), **`castellan-favor/deport`**.
- **Ines and Pau**, Teo's parents (v1: "Teo's parents"; his mother speaks in walk 2). Ines
  wants to see everything (**`teo-parents/messages`**); Pau is afraid of what knowing will
  cost them (`teo-parents/talk`). They argue with each other in front of you.
- **Dunya**, Noor's neighbour (v1: "a neighbour"). Feeds the children; says what the street
  thinks. Speaks v1's neighbour lines in walks 1 and 2 and stands in for the street elsewhere.
- **Noor's children**, two. Seen, not voiced, except the younger one's drawing (v1).
- Unnamed and kept so: the bank guard; Castellan's night manager; Brandt's two men with the
  crate; Dace's men; reporters.

### The pixel game: who will not let it go

In the pixel game, once everybody has been heard, somebody insists, once, before the decree is
signed (`<prefix>.press` in `src/pixel/story/short/`). It is mostly for a decree that costs the city
later, and mostly from somebody the player likes, with a reason that is true: Wren (register, file,
refuse, deport, pass, build), Ruth (order, arrest), Noor (pay Castellan), Pau (follow), Teo (the deal),
Dace (arrest tonight). Two insist on a decree that holds: Wren on the railway, Hollis on fewer doors.
Keep that mixture. If whoever insists were always wrong, insisting would be the answer.
Nobody takes it back afterwards, and nothing says who was right.

### The pixel game: what comes up at night

Things that a ruler signed and nobody took back. The ruler is buried; the paper gets up at night and
looks for whoever holds the seal. Lockjaw is an old curfew. The Empty Chair is the last ruler's: he
would not get out of it, and was buried without it. Wren tells this a line at a time in the
briefings of days 1, 3, 5, 7, 9, 11 and 12, while the chair climbs from the cellar to the lamp.
Nobody draws the moral.

### The pixel game: what is on its way

The disasters are heard of before they come: gray ships (day 4), Castellan's other customer (day 5),
the river running pink (day 7), savers at the counter (days 4 and 12).

## 4. Locations

Five plates, one camera. All exteriors, with open arcades where v1 needs an interior, so the
same plate serves day, evening and night. Four plates are painted at one scale. Bank Row is
painted with depth (the street runs away to the tower), so people and props there are drawn
smaller the further up the street they stand (`depth` in the plate's JSON). Every plate
records which way its painted shadows fall (`sun`); people's shadows on the ground are laid
the same way, and fade under lamps and in rain.

The Market is never empty by day: three stallholders at the stalls and two women with a child
shopping, each with a line or two that follows the city (the van, a thin season). They are gone
at night, the shoppers stay away when prosperity is low, and nobody keeps a stall after the
catastrophe.

| # | Location | What is on the plate | v1 places it covers |
|---|---|---|---|
| A | **Assembly Square** | The old assembly hall's steps and arcade; on the terrace above the arcade, in the open, the Ruler's desk; a notice wall; a fountain; the radio mast behind | "the old assembly hall", "your desk", "your door", the city offices |
| B | **Market and Antenna Hill** | The market street and its stalls; a stair up to Noor's street; above it Teo's roof with antennas | the market; `noor-street`; `teo-roof` |
| C | **Bank Row** | The bank's arcade with Ruth's counter; the service door; an outside stair to the roof; a basement grating; Castellan's glass tower at the end of the street | the bank, vault, service door; `bank`, `bank-roof`, `castellan-tower` |
| D | **Harbor Yard and Dock Street** | Rails, a signal box, the platform end; Hollis's balcony above the yard; across the tracks, Dock Street and the warehouse door; a laundry on the corner | the railway and station; `freight-yard`; `dock-street`; Hollis's balcony; the laundry |
| E | **The Old Fort** | The fort courtyard: charge desk under an arch, three cells behind bars, a record room, a door marked for the camera room | the police station and cells; `police`; the camera room's copy |

Travel is by the **city map**: the existing aerial painting, with five pins.

## 5. Staging table

Twelve days in four seasons. A day opens at the Ruler's desk with Wren and the day's matter
(v1's prompt, in the journal from the first morning of the season). Lead-in scenes are
optional conversations; the decision scene needs none of them. `bank-account` and its day are
skipped if Noor was detained.

| Day | Season | v1 dilemma | Where, when | In the room | Lead-ins (each side is heard) |
|---|---|---|---|---|---|
| 1 | I | `papers-please` | B market, morning | Dace, Noor, three stallholders, Dunya; Wren at the desk | Dace at the stall with the license rule, the stamped baker's question and the porter's lost deposit (detain). Noor, not yet cuffed, on bread, the printer's copy and what a board is (release). Wren at the desk and the fish seller in the street: write her down like the rest of us (register); Noor on what half of being written down is worth. The decision cannot be taken before Noor has been heard. |
| 2 | I | `bank-account` | C bank arcade, midday | Noor, Ruth; Wren | Ruth at the counter: what a missing history has cost depositors before, and who is liable (back-ruth). Wren: one signature (order). Noor on a napkin: a network nobody has to be let into (open-payments); Ruth on what it costs. |
| 3 | I | `teo-bill` | A loggia, afternoon | Teo; Wren, Dace | Teo reads the two clauses that matter (sign). Wren: the council's mood this month (file). Dace: a boy does not write statute alone, and he would rather know who is using him (question). |
| 4 | I | `brandt-elections` | A hall steps, noon | Brandt and crowd; Wren, Dace | Brandt in the hall before the speech: a mandate is a shield you do not have (elections). Wren: harbour works mid-season (refuse). Dace: he loses narrowly and never accepts it; let him lose clearly (rigged). |
| 4 eve | I | *walk-1* | map: B roof, B street, C bank, D yard, E fort, D Dock St | per v1 | — |
| 5 | II | `railway-audit` | D yard, morning | Hollis; Vale, Wren | Hollis at the relay (audit). Vale with the contract and what the certificate insures (certificate); Wren on the lawsuit. Hollis, lower: or nobody needs to know (secretly). |
| 6 | II | `noor-castellan` | A loggia, evening | Noor; Vale | Noor with the proof and the offer letter (publish; hire: she would rather build than burn). Vale: fix it before anyone can use it, and say nothing (pay-castellan). |
| 6 | II | `castellan-favor` | A loggia, morning | Vale; Wren, Dace; Noor at her door (B) | Vale: theft, and a discount with a number on it (deport); Wren on what the number pays for. Dace: she served her week (decline). Noor through the chain, if you go (hear): she is not a figure on the plate, her door is the hotspot, and the decree for `hear` is signed there once she agrees. |
| 7 | II | `brandt-law` | A hall, afternoon | Brandt; Ruth, Teo, Wren | Brandt: order, and gratitude (pass). Ruth with page 212: she has to apply it at a counter (plain). Teo: put it on the forums (comment). |
| 7 eve | II | *walk-2* | map: D yard, B street, D Dock St, C bank, B roof, C tower | per v1 | — |
| 8 | III | `teo-parents` | A loggia, dusk | Ines, Pau; Dace, Wren | Ines: you have ways (messages). Pau: and when he finds out? (talk). Dace: one car, three nights, nobody reads anything (follow). |
| 9 | III | `camera-grid` | D balcony, morning | Hollis, Teo; Dace | Hollis with the prototype and last month's thefts (build); Dace with the unsolved ones. Teo, or Dunya if he will not speak to you (refuse). Hollis, needled: it could count without seeing (sensors). |
| 9 eve | III | *walk-3* | map: B roof, C roof, C bank, D Dock St, E fort, B street | per v1 | — |
| 10 | IV | `teo-truth` | A loggia, midnight | Teo; then Dace, Wren, Brandt | Teo says it. Dace: tonight, before the date (arrest). Teo: I'll say it in front of everyone (trial). Wren, then Brandt himself: nobody dies, nobody is a martyr (deal). |
| 10 | IV | `teo-caught` | E fort, 3 a.m. | Dace, Teo; Wren, Brandt | Dace with the laptop (arrest). Teo silent; the logs speak (trial). Brandt, sent for (deal). Wren: charge the one you caught and keep the rest in a drawer (punish). |
| 11 | IV | `police-powers` | E courtyard, morning | Dace; Wren, Hollis | Dace: the last few months (grant). Wren: give him what the cases need and write every search down (logged). Hollis: fewer doors (simplify). |
| 12 | IV | `bank-suspicion` | C arcade, dusk | Ruth, Dace; Hollis | Ruth with the sightings (guard, arrest). Dace: I can have men there in an hour (guard). Hollis, if he will talk to you (ask). The students' proposal, in Wren's hand (bounty). |
| — | V | the walkaway | A, then the map, then each location | — | v1's death text; who takes the desk; the city years later under v1's catastrophe; six epilogues at their locations; the verdict; then the numbers, fragility included. |

An evening walk is v1's: reports on the desk first, then two visits from the map, then home.
Each visit plays v1's scene text as the spine of a short conversation. Whoever v1's scene is
with is drawn where it happens. When the scene is in a room the plate does not show, its
window or door is lit, the camera goes to it, and the Ruler is not drawn in the street until
the scene is over. Only the first evening's empty roof is drawn empty.

## 6. World state → what you see

The resolver (`src/v2/game/world.ts`) maps v1 state to overlay ids and character states.
"All" means every plate that has the anchor.

**As built, the text follows the picture.** Each overlay has one description, and a second one
for any plate that draws it differently (`here` in `world.ts`); neither mentions a person or a
thing the plate does not draw. Character lines likewise describe the one drawing each person
has (plus Noor without her basket and Brandt with the sash). Where this table promised more
than the props show, the row says what is on the plate.

| v1 state | Overlay or change | Where |
|---|---|---|
| `speech_licensing` | the message board boarded over (B); a stand with the licensing rules (A) | B, A |
| `free_press_law` | a column papered thick with handbills, two clauses of the law copied on it | A, B |
| `censor_office` | a gray loudspeaker on a pole, wired to the hall | A, B, D |
| `elections` | ballot box and bunting; Brandt's posters (unless `censor_office`) | A, D |
| `decree_power` | a board of sealed decree sheets beside the hall doors | A |
| `informant_files` | new filing cabinets by the fort's record room (E); one waiting on the hill stair (B) | E, B |
| `migrant_registry` | the register desk in the yard (E); the gray van at the corner (B) | E, B |
| `vendor_lockin` | Castellan banner and sealed kiosk (C); a banner on the platform post (D) and on the square (A) | C, D, A |
| `secret_code` | a padlocked door under the platform with light under it | D |
| `opaque_laws` | the four-hundred-page law chained to a lectern | A |
| `plain_laws` | twelve pages pinned at eye level, written on by their readers | A |
| `message_access` | a bucket of ash with a corner of circuit board in it | D, B |
| `camera_grid` | a camera mast with a red lamp | all |
| `privacy_sensors` | a small lensless box on a post, with a card saying what it counts | all |
| `cameras_refused` | an empty bracket on Hollis's balcony | D |
| `police_powers` | striped barriers set for one person and one bag at a time, where a street narrows: the hill stair (B), the far end of Bank Row (C), the Fort's gate (E) | B, C, E |
| `audited_police` | a chalked tally board of the week's searches outside the gate | E |
| `minimal_systems` | kiosks gone, pale rectangles on walls where terminals were | A, C, D |
| `open_payments` | a blue payment lantern among the stalls (B) and outside the bank (C) | B, C |
| `audited_railway` | a bedsheet screen and a projector on a crate by the platform | D |
| `open_gov_software` | a public reading terminal under the loggia | A |
| `rule_of_law` | court benches set out in the square, facing the hall | A |
| `bug_bounty` | a bounty notice on a stand at the bank's door | C |
| `vault_hole` + guard | two uniforms at the bank's door | C |
| `noor_*`, `teo_*`, `brandt_*`, `hollis_*` | presence, place, clothes, posture as in section 3 | — |
| prosperity (24–58) | three bands: stalls and boats sparse / usual / crowded; windows lit at night | B, D, all |
| stability (26–85) | three bands: a boarded kiosk (torn paper in the Fort's yard) / usual / a patrol pair | all |
| `cr` | the notice boards: scraped bare ≤ −3, usual, papered a thumb thick ≥ 3 | A, B |
| `os` | sealed vendor boxes ≤ −3, usual, open cabinets with wiring diagrams ≥ 3 | C, D |
| `pr` | shutters pulled to ≤ −3, usual, doors open and laundry out ≥ 3 | B |
| `se` | planks nailed across a door ≤ −3, usual, the plain door as painted ≥ 3 | C, E |
| fragility | **nothing until the walkaway**, then hairline cracks in every plate: short ones in the paving where somebody stood, each pointing at the next | all |

## 7. Skills and doctrines

Detail in `docs/skills.md`. Four attributes mirror the four axes without naming them: **Voice**
(C), **Source** (O), **Veil** (P), **Ward** (S); three inner voices each. Every voice turns into
its own failure when over-levelled. Doctrines are the thought-cabinet analogue.

## 8. The walkaway, staged

1. Night at the desk. v1's death text. The lamp goes out.
2. Morning. Someone else is at the desk: v1's successor person, title and text. They are
   drawn there: Teo, Brandt, Dace and Hollis as themselves, Castellan as Mr Vale, and the
   offices v1 does not name (a minister, the Censor General) as one grey figure with no face.
3. "What they inherit": the journal's decrees, re-read in v1's `legacy` lines.
4. A title card, "Years later", then the map and the plates under v1's catastrophe, with
   v1's prompt, shields, amplifiers and lacked defences as the camera visits where each
   applies. If `certain`, v1's line that it was not bad luck. Each catastrophe is shown at
   two places, with marks in the street made from the prop sheets: the rebellion at Harbour
   Yard before dawn and then the Square; the war at Harbor Yard and the Market; the great
   breach on Bank Row and the Square; the red river at the Market and the Square; the bank
   run on Bank Row and the Market; the Iron Ward at the Square and the Fort. From here on the
   city is drawn from v1's `after` state, so the overlays and the weather show what it cost.
5. Six epilogues, each at the place the person was last seen, or at the empty place.
6. v1's verdict text. Only now: the four axes, prosperity, stability and fragility.

## 9. Additions beyond v1

- Wren as a person; names for the envoy (Vale), Teo's parents (Ines, Pau) and the neighbour
  (Dunya); how each character addresses the Ruler.
- The five location layouts, the twelve-day calendar and times of day.
- Which character argues which option (section 3), where v1 names only the presenter.
- All overlay imagery in section 6 except where v1's text already describes it (the register
  van, the chalked law, the pasted-over posters, the sheet over the camera, the crate, the
  drawing on the door, the projected bugs, the locked room, the dashboards).
- The skill layer, doctrines, clock and journal.
- Day 1 as written (`day01-papers.dlg`), all connective: a licensed printer on Bank Row who
  stamps every public notice and keeps a copy; a stamped baker whose fair question to Dace at
  six that morning is what began the arrest; a fish seller who pays for her stamp in
  instalments and argues the register; a porter who lost a deposit to an unsigned dock-work
  notice "three winters back", which is Dace's reason for the rule; the magistrate sitting on
  Thursdays (v1: "Thursday, they say"); Noor's papers applied for eleven months ago and
  unanswered; her uninspected oven; Dunya's stall, her lodger and her eleven seasons at the
  market; a loaf Noor gives the Ruler. The children's ages are implied,
  never stated. The full, current list is in STATUS.md.
