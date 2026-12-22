# Research 1: how the genre works

Mechanics and structure only. No text, names, setting or art are taken from any existing game.

## Dialogue is a hub, not a tree
- A conversation has a **hub**: a list of topics you return to after each branch. Topics grey
  out when exhausted, new ones appear when a variable changes. The exit is always on the hub.
- Branches are short (3–8 lines) and end back at the hub, at a check, or at a one-way
  **decision**. One-way lines are marked before you click them.
- Consequence for us: every v1 dilemma is one hub with (a) the people arguing each side as
  topics, (b) optional checks that reveal more, (c) one decision node listing v1's options.

## Passive checks: voices interject
- A passive check is rolled silently when a line is reached: `skill level + modifiers ≥
  difficulty`. No dice shown. On success a voice speaks a line; on failure nothing appears and
  the player never knows.
- They are how the game says what the protagonist notices. They never choose for the player.
- Different builds therefore read different text for the same scene. Authoring rule: no
  passive may carry information the scene cannot be understood without.

## Active checks: white and red
- **White** (retryable): fails lock the option until the skill goes up or a new modifier is
  found. Used for "try again when you know more".
- **Red** (one-shot): cannot be retried; both outcomes continue the scene.
- Roll 2d6 + skill + modifiers against a target; double 1 always fails, double 6 always
  succeeds. The tooltip shows the percentage and lists every modifier with its source.
- **Modifiers are earned in the world**: a thing you saw, a promise kept, an item carried.
  This is where v1's clues go: each clue becomes a named modifier on later checks.

## Failure is content
- A failed check plays its own scene, often the better one. It never ends the conversation
  and never removes the route to a decision. For us this is a hard rule checked by the
  linter: every decision node must be reachable with every check failed.

## Thought cabinet
- Ideas are picked up from conversations, take in-game hours to internalise, give a penalty
  while "researching" and a permanent effect when done; slots are limited.
- Our analogue is doctrines (see bible). They change checks and unlock lines, never v1 state.

## Time
- The clock advances only when text is read or an action is taken, in fixed minute costs.
  Standing still costs nothing. Places and people have hours. Days end when the player sleeps.
- For us: the day's dilemma must be decided before the day can end; evenings are v1's walks.

## Screen layout
- World on the left ~60–65%; a fixed dialogue column on the right, about 34–40 em wide, with
  a scrolling log that keeps everything said in the scene.
- Speaker name in small caps and a colour per speaker; skill voices are styled differently
  from people (indented, coloured by attribute, with the check result in brackets).
- Portrait at the top of the column; choices are numbered at the bottom and answer to keys.
- New text appears a paragraph at a time on click/space; never a typewriter the reader has to
  wait for. Line length 60–70 characters, generous leading, serif body.

## What we deliberately do not take
- No combat, no health/morale, no inventory puzzles. Items exist only as check modifiers.
- No alignment tracker. v1's state is shown through the world only (questions.md, item 3).
