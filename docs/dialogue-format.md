# The dialogue format

All of v2's writing lives in `src/v2/content/dialogue/*.dlg`: plain text, one file per day or
place, compiled at load into one graph of nodes (`src/v2/game/script.ts`). Nothing here can
change v1's state except a **decision**, which names a v1 dilemma and option and lets v1's own
engine apply the effects.

Check your work with `bun run v2:lint` (structure, names, reachability, staging) and
`bun run v2:play` (plays every ending headlessly and reports which nodes nobody read).

## A node

```
# a comment
=== pp.dace.hub
DACE: Sir.                                  a spoken line; the label is a cast id in capitals
YOU: I heard you the first time.            the Ruler
He does not look at her.                    anything else is narration
TELL 8: His thumb finds the key.            a voice, shown only if Tell is good enough (passive check)
TELL 8 fail: Something about his hands.     shown only when that same check fails
SPINE: You are being handled.               a voice that always speaks
[heard_noor] DACE: She told you, then.      any line may start with a [condition]
@set met_dace                               a command
[seen.pp.noor.board] -> pp.dace.more        a conditional jump, taken as soon as it is reached
* {once} "Who complained?" -> pp.dace.who   choices
-> pp.dace.hub                              where the node goes if it has no choices; `-> END` closes the conversation
```

Node ids are lower case with dots. A node written here with the same id as a generated one
(see "Scaffold" below) replaces it.

## Voices and passive checks

The twelve voices and their labels: `SOAPBOX HEARSAY SPINE` (Voice), `SCHEMATIC FINE PRINT
COMMONS` (Source), `THRESHOLD TELL HEARTH` (Veil), `THREAT MODEL KEYRING NERVE` (Ward). See
`docs/skills.md` for what each one notices and how it is wrong.

A passive check passes when `level + 6 >= difficulty`. A new Ruler has levels 1 to 4, so:
8 is heard by almost everyone, 9 by a Ruler who put a point there, 10 by a specialist,
11 and up only after levelling. A voice never names Censorship Resistance, Open Source,
Privacy or Security; the linter warns if one does.

## Choices

```
* [condition] {tag} {tag} Text of the choice -> target
```

The condition comes first, then the tags, in that order.

| tag | meaning |
| --- | --- |
| `{once}` | disappears once taken |
| `{white voice N id}` | active check, 2d6 + level + modifiers against N; on failure it locks until the bonus improves. Two targets: `-> success \| failure` |
| `{red voice N id}` | the same, but one attempt only |
| `{arc dilemma-id}` | on a check: each v1 clue the Ruler recalls for that dilemma counts +1 |
| `{decide dilemma/option}` | signs the v1 option. Text is optional: v1's own label is shown. The player is asked to confirm |
| `{needs name: reason}` | shown but closed, with the reason, until `name` is true |

Modifiers follow a check, indented, each with the line the tooltip shows:

```
* {white soapbox 10 dace_who} "Who asked you to make an example?" -> pp.dace.who | pp.dace.who.fail
    + 1 [heard_noor] Noor told you about the board
    + 1 [saw_board] You read the board yourself
    - 1 [doctrine.the-room] He can see you want the crowd
```

Double one always fails, double six always succeeds. The tooltip shows the odds.

**House rule for decisions.** Every v1 option is offered either *by right* (the Ruler may
simply sign it) or *by consent* (behind a white check with at least three findable modifiers,
winnable by a Ruler with the minimum in that voice). At least one option of every dilemma is
by right. The linter enforces this, so no v1 option can ever be closed for good.

How the linter decides which is which: a variable that is `@set` only in nodes that are the
success target of a check is a *won variable*. An option is by right if its `{decide}` choice
can be reached and is open with every won variable false. Otherwise there must be one white
check, itself reachable by right, whose success opens the option, with at least three positive
modifiers and `minimum level + modifiers + clue + 3 >= target`. The usual shape is a check that
sets a variable and a decision choice that needs it:

```
* [cg_keeps] {white commons 9 hollis_count} {arc camera-grid} "Could it count without seeing?" -> cg.hollis.count | cg.hollis.count.fail
    + 2 [heard_dace_cases] …
...
* {needs hollis_count: It is his owl. Nobody has asked him whether it could be made blind.} {decide camera-grid/sensors} -> cg.after.sensors
```

A check's id is not a variable: the success node must `@set` it. `{needs}` and `{decide}` may
stand on one choice; if v1 has locked the option, v1's reason is shown first. The three options
by consent are `castellan-favor/hear`, `camera-grid/sensors` and `bank-suspicion/bounty`.

## Conditions

`!  &  |  ( )  ==  !=  >=  <=  >  <` over numbers; a bare name is true when it is not zero.

| name | reads |
| --- | --- |
| `flag.x` | a v1 flag |
| `opt.dilemma/option` | that v1 option was chosen |
| `arc.dilemma` / `done.dilemma` | that dilemma is the open one / has been decided |
| `walk.id`, `visited.place` | the evening walk in progress, places visited |
| `locked.dilemma/option` | v1 itself locks that option in this state |
| `clues.dilemma` | number of v1 clues recalled for it |
| `stat.x` | a v1 number. Use for staging only; never show it |
| `seen.node.id` | that node has been read |
| `voice.x`, `attr.x`, `doctrine.x`, `has.item` | the Ruler's sheet and pockets |
| `day`, `act` (1 to 4), `hour`, `night` | the calendar |
| anything else | a v2 variable set with `@set` / `@add` |

## Commands

| command | effect |
| --- | --- |
| `@set x`, `@unset x`, `@add x 2` | v2 variables (saved; invisible to v1) |
| `@time 20` | minutes pass |
| `@xp 10` | experience |
| `@task id text`, `@done id` | the journal's "Matters" |
| `@item id Name` | something in the Ruler’s papers |
| `@doctrine id` | offers a doctrine (see `src/v2/game/doctrines.ts`) |
| `@card Title \| subtitle` | a full-screen title card |
| `@go loc anchor` | moves the Ruler (walkaway and set pieces) |
| `@home who loc anchor` | moves the view to wherever that resident is standing in the state as it is (the walkaway's last look at each of them); `loc anchor` is where to look if they are no longer on any plate |
| `@light 17` | sets the hour for the lighting |
| `@fade` | a cut to black that comes straight back up: time has passed (`@fade out` / `@fade in` hold it) |
| `@portrait who` / `@portrait none` | turn the column's portrait and nameplate to somebody, or to nobody |
| `@cracks` | after the Ruler's death: lets v1's fragility show on the plates |
| `@look overlay-id` | narrates a world-state overlay if the state has put it there |
| `@v1 what [arg]` | prints v1's own text, unaltered: `prompt act clues result status walkintro reports scene death successor legacy catastrophe impact epilogue verdict numbers` |

`@v1 result` belongs in every aftermath, so that v1's consequence text is always read in v1's
words. `@v1 status who` and `@v1 epilogue who` take one of v1's six characters.

## Scaffold

`src/v2/game/scaffold.ts` generates a plain node for everything v1 needs staged, from v1's own
text: `day.<dilemma>.brief`, `arc.<dilemma>.scene` (all options by right), `arc.<dilemma>.after.<option>`,
`walk.<walk>.desk`, `walk.<walk>.<place>`, `amb.<who>`, `ov.<overlay>`, each hotspot's look, and
`walkaway.*`. The game is therefore complete and parity-tested before a line of it is written;
writing a node with the same id replaces the generated one. `bun run v2:lint --scaffold` lists
what is still generated.

Conventions for written scenes: `pp.` (two or three letters per dilemma) prefixes that
dilemma's nodes; `<prefix>.<who>` is the conversation staged for a bystander (named in the
staging table in `src/v2/content/stage.ts`); `look.<plate>.<thing>` is a hotspot.
