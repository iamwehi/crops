# Skill layer

The Ruler's head is crowded. Twelve inner voices, three per attribute. They notice, advise,
flatter and mislead. They change **how** you reach a decision. They never change what a v1
option does once chosen.

## 1. Attributes

| Attribute | Mirrors | It is the part of you that… |
|---|---|---|
| **Voice** | censorship resistance | speaks, listens and refuses |
| **Source** | open source | wants to see how the thing is made |
| **Veil** | privacy | knows what is not yours to know |
| **Ward** | security | asks how this breaks, and who breaks it |

At the start the player spreads 8 points over the four attributes (1–4 each). A voice's level
is its attribute plus points spent on it. Voices are capped at attribute + 4.

## 2. The twelve voices

Each has a tone you can hear in one line, and a failure mode once its level reaches 6. In
its failure mode a voice still speaks with full confidence; its lines are not marked as wrong.

| Voice | Attr. | Tone | What it gives you | Over-levelled, it becomes |
|---|---|---|---|---|
| **Soapbox** | Voice | warm, loud, second person plural | persuading a crowd or a councillor; knowing what a room will bear | *the demagogue*: it wants the applause more than the outcome and tells you the crowd agrees with you |
| **Hearsay** | Voice | quick, gossiping, "they say" | what is being said where you are not; whose name is in whose mouth | *the rumour mill*: every whisper is a fact, and it supplies the missing half itself |
| **Spine** | Voice | short sentences, no adjectives | saying no to pressure; noticing when you are being handled | *the contrarian*: it refuses because it was asked |
| **Schematic** | Source | dry, delighted by mechanisms | how a system, a relay or a ledger actually works | *the engineer of souls*: people become components and it stops hearing them |
| **Fine Print** | Source | pedantic, footnoted | what a contract, a statute or a form really permits | *the loophole*: legal becomes the same as right |
| **Commons** | Source | generous, plural, hopeful | who would help if they were allowed to look; what many eyes catch | *the innocent*: somebody will surely fix it, so nobody needs to |
| **Threshold** | Veil | quiet, formal, stops at doors | what someone is choosing not to say, and that it is theirs not to | *the averted gaze*: it looks away from what you needed to see |
| **Tell** | Veil | observant, sensual, present tense | faces, hands, the thing that changed when a name was spoken | *the voyeur*: it reads people because it can, and enjoys it |
| **Hearth** | Veil | domestic, tender, smells and kitchens | what a decision does to a household | *the sentimentalist*: one crying child outweighs the city |
| **Threat Model** | Ward | flat, enumerating, "assume" | how a tool could be turned, by whom, after you | *the paranoiac*: everyone is the adversary, including the person helping |
| **Keyring** | Ward | practical, counting, a quartermaster | who holds which key; what is simple enough to guard | *the hoarder*: the only safe key is one in your own pocket |
| **Nerve** | Ward | calm, cold, good in a fire | acting under threat; what force costs and buys | *the hard man*: it reaches for force first because force is quick |

## 3. Checks

- **Passive**: `level + modifiers ≥ difficulty`, silent. Success prints the voice's line.
  Difficulty 6 easy, 8 medium, 10 hard, 12 heroic.
- **Active, white** (retryable): 2d6 + level + modifiers ≥ target. Double 1 fails, double 6
  succeeds; but a check that only a double 1 could lose (level + modifiers + 3 ≥ target) is
  certain and shows 100%, so the dice can never take away an option once everything there is
  to find has been found. On failure the line locks until the voice's level rises or a new modifier for
  that check is found. The tooltip shows the odds and every modifier with its source.
- **Active, red** (one shot): same roll, no retry; both results continue the scene.
- **Modifiers** come from the world: v1's clues ("You remember…") each become a named
  modifier on the checks that touch the same arc; doctrines; things seen in lead-in scenes;
  the state of a relationship as v1 records it (e.g. `hollis_trusted` +2 with Hollis).
- **Failure is content.** Every failed check has its own lines. No failure removes a route
  to the decision node.

### Checks and v1's options

- An option v1 has **locked** is locked. It is shown greyed with v1's reason. No check opens it.
- An option v1 has **open** is one of two kinds, fixed per option in the staging data:
  - *by right*: the Ruler can simply order it. Always selectable. Every arc has at least one,
    and every arc's v1 always-open options include one by right, so no arc can dead-end.
  - *by consent*: someone has to agree to do it. As built there are three: Noor to stand up
    in public against Castellan (`castellan-favor/hear`), Hollis to make his cameras count
    without seeing (`camera-grid/sensors`), Ruth to open her vault's program to a bounty
    (`bank-suspicion/bounty`). It needs a white check to be offered. Fail, and the scene goes on; the
    check can be retried after a modifier is found, and every such check has at least three
    findable modifiers worth enough to make it certain at any build.
- The auto-player and the parity test run with checks forced, so coverage does not depend on
  dice. The linter proves each consent check is winnable at minimum skill with all modifiers.

## 4. Levelling

Experience comes from reading: each first-time conversation node, each discovery, each
decision made (any option, equally). 100 XP per level; a level is one point to put in a
voice. A full run yields about 14 points, so two voices can reach their failure mode and a
player who spreads evenly reaches none.

## 5. Doctrines

A doctrine is something the Ruler comes to believe. It is offered by a moment in the world,
takes in-game hours to internalise (with a small penalty while it settles), and then gives a
permanent effect on checks and adds lines. Four slots; more can be opened with points.
Doctrines never touch v1 state. Abandoning one costs a point.

| Doctrine | Offered when | While settling | Internalised |
|---|---|---|---|
| **A Steady Hand** | Wren first says the city must open on Monday | −1 Soapbox | +1 Nerve, +1 Keyring, −1 Commons |
| **Licenses Are for Printers** | you hear Noor on what a message board is | −1 Fine Print | +2 Spine |
| **Read the Whole Thing** | you sit through Teo's bill or Brandt's law | −1 Nerve | +2 Fine Print, +1 Threshold |
| **Many Eyes** | Hollis shows you a bug by ear | −1 Keyring | +2 Commons, +1 Schematic, −1 Threat Model |
| **Nobody's Business** | Pau asks what knowing will cost | −1 Hearsay | +2 Threshold, −1 Tell |
| **Assume Breach** | a report arrives from a tool of control | −1 Hearth | +2 Threat Model |
| **Fewer Doors** | Hollis or Dace talks about keys | −1 Schematic | +2 Keyring |
| **The Room Is With You** | a crowd cheers a decision | −1 Threshold | +2 Soapbox |
| **Ask Them** | you learn on a walk what a report missed | −1 Threat Model | +1 Tell, +1 Hearth, +1 Soapbox |
| **What Outlives You** | the Ruler alone at the desk in season IV | −1 Nerve, −1 Soapbox | +1 Threat Model, +1 Keyring, +1 Fine Print |
| **A Name to Knock On** | Dace tells you what the stamp is for | −1 Spine | +2 Hearsay, +1 Nerve |
| **Someone to Send the Bill To** | Vale explains what a certificate buys | −1 Schematic | +1 Fine Print, +1 Keyring, +1 Nerve |
| **Somebody Always Sees** | Dace counts last month's thefts | −1 Threshold | +2 Tell, +1 Hearsay |
| **He Knew the House** | Dace tells you about the harbour basin | −1 Fine Print | +2 Nerve, +1 Tell |

The last four are the case for the firm hand, made by the people who make it best. They weigh
the same as the others (a doctrine is worth two or three points, whichever side it argues), so
the sheet does not pay the player for agreeing with the four values.

The table is `src/v2/game/doctrines.ts`. A doctrine changes the levels of voices, and so the
odds of every check and which passive lines are heard; a line can also be written for a held
doctrine with the condition `doctrine.<id>`. Settling takes 60 to 150 in-game minutes: a
doctrine taken up in the morning is held by the next day.

## 6. What the voices may and may not say

- May: notice what v1's clue texts contain; disagree with each other; be wrong.
- May not: state a number; name the four values; say which option is right; reveal who probes
  the bank, what Hollis is doing at the vault beyond v1's walk text, or anything about the
  walkaway. A voice in failure mode may assert something false, but never something v1 later
  shows to be the hidden truth.
