# Shot list

Derived from the staging table in `docs/bible.md` (section 5) and the overlay table (section 6).
Everything is generated in Niji 8 with the locked style frame `refs/locked/STYLE.png` as the
style reference. Each kept image is logged in `refs/manifest.json`.

Shared recipe (plates): `--ar 16:9 --niji 8 --stylize 250 --hd --profile 8i65ueh --sref <STYLE>`
with "high three-quarter isometric angle, orthographic projection, empty, no people, soft
bright overcast daylight, the ground fills the whole frame, no sky, no horizon". One neutral
daylight plate per location; morning, evening and night are graded and lit in the engine.

Shared recipe (characters): the account's existing recipe for the six v1 drawings: full body,
neutral pose, plain flat light grey background, no floor shadow, `--ar 9:16`.

Shared recipe (prop sheets): several objects per sheet, plain flat light grey background, the
same isometric angle as the plates; cut out with `tools/cutout.html`.

## 1. Plates (5)

| Id | Location | Must be on the plate (anchors) | Days |
|---|---|---|---|
| `A` | Assembly Square | hall doors, steps, loggia with desk, notice wall, fountain, mast, open square | 3, 4, 6, 7, 8, 10, walkaway |
| `B` | Market and Antenna Hill | stalls, message board, stair, Noor's green door, Teo's roof with antennas | 1, walks |
| `C` | Bank Row | arcade with counter, service door, roof stair, basement grating, glass tower base | 2, 12, walks |
| `D` | Harbor Yard and Dock Street | tracks, signal box, platform end with a low door, Hollis's balcony, warehouse door, laundry | 5, 9, walks |
| `E` | The Old Fort | charge desk, three cells, record room, iron door (camera room), gate with board | 10 (caught), 11, walks |

## 2. City map (0 new)

The existing aerial painting `src/assets/backdrop/city.webp`, with five pins drawn in code.

## 3. Characters (6 new sheets; 6 existing reused)

Existing, reused as they are: Teo, Noor, Brandt, Hollis, Ruth, Dace (`assets/*.png`).

| Id | Who | Description for the prompt |
|---|---|---|
| `ruler` | the Ruler | seen from behind and from the front, long dark overcoat, collar up, wide-brimmed hat, face in shadow, gloves |
| `wren` | Wren | woman in her 40s, short dark hair, grey suit, a ledger held against the chest, standing very straight |
| `vale` | Mr Vale | slim man in his 50s, dark blue modern suit, silver tie pin, thin leather folder, courteous half-smile |
| `ines` | Ines | woman in her 40s, dock canteen apron over a blue dress, hair tied back, hands clasped hard |
| `pau` | Pau | man in his 40s, railwayman's jacket, cap in his hands, stooped, worried |
| `dunya` | Dunya | woman in her 60s, patterned shawl, a pot under one arm, sharp eyes |

## 4. Character change-states (edits of existing sheets, only what text cannot carry)

| Id | From | Change | Shown when | Outcome |
|---|---|---|---|---|
| `noor-plain` | Noor | hands folded, no bread basket | wherever she is not at her stall (a cell, the bank, a desk) | **made**: masked repaint, job `6af6628a` index 2 |
| `brandt-sash` | Brandt | a minister's sash across the waistcoat | `brandt_deal` | **made**: masked repaint, job `89c9dba7` index 0 |
| `teo-hood` | Teo | hood up, eyes down | `teo_questioned`, `teo_followed`, `teo_betrayed` | **tried twice, rejected**: redrawn as someone else, then a floating hood. Carried by text |
| `teo-jacket` | Teo | no hoodie, a borrowed grey jacket too big for him, tired | `teo_confessed`, `teo_caught` | not attempted; carried by text |
| `noor-castellan` | Noor | Castellan grey suit, badge on a lanyard, headscarf kept | signed the silence agreement | not attempted; she is off the plates in that state and the market tells it |
| `noor-city` | Noor | ink-stained sleeves, a city pass on a cord, no flour | `noor_hired` | not attempted; `noor-plain` at the desk, the pass is in the text |
| `hollis-clean` | Hollis | clean dark coat, lanyard, goggles pushed up neatly | `camera_grid` | not attempted; carried by text |
| `dace-keys` | Dace | new long coat, a heavy ring of keys at the belt | `police_powers` | not attempted; carried by text |

How the two were made: Niji 8 refuses `--oref` and `--cref`, and both `--edit` and a text-only
re-prompt lose the character (rejected, in the manifest). What works is the editor's masked
repaint: open `nijijourney.com/edit/<job>?index=<n>`, erase only the part that changes with
the smallest brush that covers it, leave the face outside the mask, describe the whole figure
in the prompt, submit. `scripts/install-variants.sh` cuts the result out with rembg
isnet-anime and writes the figure and the portrait under the change-state's id; `lookOf` in
`src/v2/content/stage.ts` decides when it is shown.

Everything else in bible section 3 is carried by placement (a cell, a doorway), by props next
to the figure (a logbook, a packed bag, a prototype in pieces), by engine tinting, and by text.

## 5. Expressions

Portraits are cut from the sheets (head and shoulders). Blink and breathing are done in code.
Expression changes that the story needs and code cannot fake:

| Character | Expressions beyond neutral |
|---|---|
| Teo | bright (heard), shut (questioned) |
| Noor | hard (cuffed, at the door on the chain), warm |
| Brandt | cold (the smile gone) |
| Hollis | furious |
| Ruth | relieved |
| Dace | weary |

Generated only after the vertical slice shows the portrait system needs them; until then the
neutral portrait carries a mood tint.

## 6. Prop sheets for world-state overlays (4 sheets)

| Sheet | Objects (each cut out separately) | Overlays served |
|---|---|---|
| `props-control` | camera mast with red lamp, loudspeaker on a pole, barrier, register desk, numbered door plaque, filing cabinet, padlocked door, grey pasted-over poster, register van | `camera_grid`, `censor_office`, `police_powers`, `migrant_registry`, `informant_files`, `secret_code` |
| `props-open` | lensless sensor box, public log board, reading terminal, court bench, ballot box with bunting, pinned twelve-page law, projected sheet on an easel, bounty notice, payment lantern | `privacy_sensors`, `audited_police`, `open_gov_software`, `rule_of_law`, `elections`, `plain_laws`, `audited_railway`, `bug_bounty`, `open_payments` |
| `props-city` | vendor kiosk, vendor banner, chained lectern with a thick book, decree sheet, brass licence plate, election poster, "stolen" rosette poster, handbill cluster, chalk writing on a wall, ash bucket, packed bag, coin jars, crate | `vendor_lockin`, `opaque_laws`, `decree_power`, `speech_licensing`, `elections`, `free_press_law`, `message_access`, character props |
| `props-life` | market crowd groups (3), boat, patrol pair, knot of people, queue, shuttered window, torn poster, laundry line, open cabinet with wiring diagram, sealed vendor box | prosperity and stability bands, `cr` / `os` / `pr` / `se` bands |

Pale rectangles where terminals were (`minimal_systems`), lit windows, the tower lit on every
floor and hairline cracks (walkaway) are drawn in code. As built, so are the torn paper in the
Fort's yard and the empty camera bracket; the sheet over the laundry's camera was dropped, with
the sentence that described it.

Whatever is part of a wall rather than standing in front of it is a *patch*: a piece of the plate
repainted from the plate's own pixels by `tools/patches.py` (no generation, nothing to log in the
manifest). As built: both notice boards scraped bare, the Square's board papered a thumb thick,
the planks across the Market's board and across the two patched doors, the shutters pulled to on
the hill, and Brandt's posters (his portrait, printed in two inks).

## 7. UI textures (0–1 sheet)

Paper, ink and brass are done in CSS. One sheet only if CSS cannot carry it: a wax seal, a
stamp, a brass pin for the map.

## Budget

5 plate grids + 6 character grids + 7 change-state edits + 4 prop sheets ≈ 22 grids, plus
retries. The style frame cost 1 grid.
