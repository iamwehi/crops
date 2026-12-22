# v1 questions

Gaps, contradictions and things that cannot be staged exactly as written. Nothing here has
been fixed. Each item has the default I will stage unless you say otherwise; none of the
defaults changes a dilemma, an option, an effect or an ending rule.

Status: **items 1–4 answered on 2026-12-03**; answers recorded under each. Items 5–12 stand
on their defaults unless you object. **Item 13 is open and wants your ruling**; item 14 stands
on its default unless you object.

## Decided by you

### 1. Where is Noor during "An account of her own" if she was detained?

`papers-please/detain` puts Noor in a cell for a week. The next dilemma in the same act,
`bank-account`, has her needing an account and Ruth refusing "her". Then the evening walk
still shows her in the cell (`walk-1/police`: "Noor is in the third cell"; `walk-1/noor-street`:
"Thursday, they say"). So during the bank dilemma she is in custody.

*Default:* if `noor_detained`, the request reaches you without her in the room. The harbour
foreman who wants to hire her (v1: "the docks offered her work, but they only pay into
accounts") brings the paperwork to Ruth's desk, and you can hear Noor's side through the cell
hatch at the fort beforehand. Same three options, same effects.

**Your answer:** remove the arc in that case. *Done:* `bank-account` is skipped when Noor was
detained (inventory, section 14, change 1). Such a run has 11 decisions; the open payment
network and the bank's decree are not on offer in it.

### 2. Endings that contradict themselves: stage as written?

All reachable under v1's rules, none prevented by the engine:

- **Teo as Steward after you charged him.** `teo_heard` (you signed his law) makes him the
  Steward even with `teo_punished` (juvenile court) or `teo_betrayed` (you read his messages).
  The first-match epilogue then says he "became the ruler after you" and the "left the city at
  eighteen" line never shows.
- **Brandt inherits the chair and Brandt's rebellion rises against the chair.** Brandt is the
  Ministry of Truth or the Opportunist whenever he is neither arrested nor exposed, which
  includes the `punish` route where the rebellion is certain, and the `deal` route where it is
  possible.
- **A Steward with levers.** "You left no tools of control worth seizing" can be said of a city
  with up to two tools, e.g. warrantless police plus Castellan lock-in.
- **Rigged elections count as elections.** `rigged` sets the `elections` safeguard ("Your
  successor can be voted out") and makes the Iron Ward possible.

*Default:* stage them exactly as v1 computes them, with v1's own text. I add no bridging
lines that would explain the contradiction away.

**Your answer:** "feel free to fix it". *Done, minimally* (inventory, section 14, changes 2
and 3): a charged Teo no longer becomes the Steward; Brandt takes the chair only by his deal
and his rebellion cannot rise while he holds it. *Left alone as design, not error:* a Steward
with up to two tools, and rigged elections counting as elections. Say so if you want those
changed too.

### 3. v1 shows the scores live; your brief says no good/evil meter.

v1 displays the four axes, prosperity and stability on charts during play, plus the list of
tools and safeguards and a decision tree with the roads not taken. It hides only fragility and
the per-option numbers.

*Not asked separately; the default follows your brief.* v2 shows **no numbers** during play. Axes, prosperity and stability are read from
the city and its people. Tools and safeguards appear in the journal as decrees in force, with
v1's labels and no good/bad colouring. The numbers and fragility appear on the walkaway
screen. This hides more than v1 did and reveals nothing v1 hid.

### 4. What is the protagonist called?

v1 only ever says "you" and "the ruler". Your brief says "the steward", but in v1 *The
Steward* is the name of the good successor. Using it for the player would give the ending
away and collide with v1's text.

*Default:* "the Ruler" in system text; characters address you by office in ways that fit them
(Dace: "sir"; Brandt: "my friend"; Teo: nothing at all). No name, no gender, no portrait of
your face.

**Your answer:** the Ruler.

## Open: wants your ruling

### 13. Three v1 options are not free to sign in v2

In v1 every unlocked option is one click. In v2 forty-one of the forty-four are too: the Ruler
may sign them *by right* as soon as the scene is reached. Three are offered *by consent*: the
option only opens once somebody in the scene has agreed to it, and that takes a skill check.

| option | who has to agree | the check |
| --- | --- | --- |
| `castellan-favor/hear` (hear her side, and publish what she shows you) | Noor, to tell a ruler she does not trust | white, Hearth 9 |
| `camera-grid/sensors` (counting sensors instead of cameras) | Hollis, that his owl can be made blind | white, Commons 9 |
| `bank-suspicion/bounty` (publish the bank's code with a bounty) | Ruth, to open her own code | white, Fine Print 9 |

Each check is white (it can be tried again), has at least three modifiers that can be found by
talking and looking in that scene, and is *certain* for any Ruler who finds them (the linter
enforces this, and a certain check cannot be lost even on a double one). So the option can
never be closed for good, the auto-player reaches all three on every route, and parity holds.
But it is true that a player who does not look around may see the option greyed out with a
reason, where v1 would simply have let them take it; and v1's own lock on `bounty` (os ≥ 2)
still applies on top.

The critic of round 3 flagged it as a possible breach of "every v1 option reachable". I think
it is within it, and it is the only place the skill system touches a decision at all, which
is why I kept it. It is your call:

- **Keep** (what is built): three options by consent, as above.
- **By right, with the check for colour**: all 44 options signable at once; the three checks
  stay as conversations that change only what is said, never what can be signed.
- **Remove the checks** from these three scenes altogether.

## Settled by default unless you object

### 5. What counts as "every ending" for the done-when list

v1 has no ending enum. I define coverage as: all 92 reachable (verdict, successor person,
catastrophe) combinations, every reachable epilogue line (41 of 44), every reachable successor
person (11 of 13) and all 4 deaths. The parity test replays one path per item through v1 and
through v2 and compares final state and the whole walkaway result.

### 6. Content v1 defines but can never reach

Successor persons *The Readers* and *The Integrator*; the fallback epilogues of Teo, Brandt
and Ruth. They stay in the data (the engine is untouched) and v2 will not reach them either.
*The General* is reachable only together with the rebellion.

### 7. Previewing a whole act

v1 lets you open every arc of the current act, options and locks included, before deciding the
first. Staged over several days, v2 lists the season's open matters in the journal with v1's
prompt text from the first morning. Options are seen when you reach the scene; a locked option
appears greyed with v1's reason.

### 8. The evening walk in an explorable city

v1: after acts 1–3, two visits out of six places, no revisits, flags only. v2 keeps exactly
that: on those three evenings you may enter two of the v1 places, each plays v1's scene as a
conversation, and the flags are applied by v1's own `choose`. Daytime exploration never plays
those scenes and never sets a v1 flag.

### 9. Which version is v1

`src/` is the authored four-act story. `archive/v2-random-dilemmas/` is an older random-draw
design that nothing imports. I treat `src/` as canon and ignore the archive.

### 10. The warehouse and the laundry

With the camera grid, walk 3 shows Brandt's people have left Dock Street for a laundry. Act 4's
`teo-caught` still says Dace caught Teo "in Brandt's warehouse by the docks". *Default:* v1's
prompt text stands; the scene is staged at the warehouse.

### 11. Technology level

v1 mixes carriages, lamps and physicians with laptops, face-matching cameras and an encrypted
messenger; the existing art mixes a walled Mediterranean port with glass towers and satellite
dishes. I take the anachronism as intended and keep it.

### 12. `hire` leaves `secret_code` set

`railway-audit/secretly` then `noor-castellan/hire` gives a city with open government software
*and* secret code (the secretly reverse-engineered railway). `publish` clears it; `hire` does
not. Consistent enough to stage (two different systems); noted in case it is an oversight.

### 14. Noor's status line while she is still in the cell

v1's cast panel shows the first matching status line, and for `noor_detained` that is "Released
from your cells", from the moment the decree is signed. v1's own walk the same season still has
her in the third cell ("Thursday, they say"), and v2 draws her there until the season ends.
*Default:* while she is drawn in the cell, the journal's People page says "In the third cell of
the Old Fort, until the magistrate sits"; from the next season on it shows v1's line. No state
changes; `@v1 status noor` and the walkaway still print v1's text.

### 15. "Brandt's people" while Brandt is in a cell

Ruth's and Hollis's epilogues for `vault_hole` say the bank was robbed by "Brandt's people".
v1 prints the same lines in runs where Brandt himself was arrested (`brandt_arrested`) and, at
the time of the robbery, is in the Old Fort; nothing in v1 says who leads his people then. A
fresh reader in round 5 took it for a slip. *Default:* v1's text stands as written (his people
do not need him free to use a hole), and v2 adds nothing to explain it. If you would rather
the line changed for those runs, say so and I will ask what it should say.

### 16. v1 spells some words two ways

v1's text has "harbor" three times and "harbour" three times, "neighbor(s)" twice and
"neighbour" three times; everything else of the kind is American ("favor", "license",
"rumor", "defenses"). v2's own lines were British and sat oddly beside v1's printed text, so
in round 5 I rewrote v2's lines in the American spelling v1 mostly uses (the location is now
"Harbor Yard"). *Default:* v1's own six British spellings stay exactly as v1 has them. If you
would like them made uniform, that is a change to v1's text and needs your word.
