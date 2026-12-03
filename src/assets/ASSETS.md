# Assets

Drop files here. The file name is the slot. If a slot is empty, the game draws
a procedural placeholder, so you can add assets one at a time and in any order.

- Files are found when the app builds (`import.meta.glob` in `src/stage/assets.ts`).
  `bun run dev` picks up new files on reload. `bun run build` copies them into
  `dist/` with hashed names.
- Open the game with `?debug=1` to see the **asset checklist** at the bottom of
  the page: every slot, which ones are filled, and any file that fills no slot
  (usually a typo in its name or folder).
- If a slot has several image formats, the first match in this order wins:
  `.webp`, `.avif`, `.png`, `.jpg`, `.jpeg`.
- Ids come from the content JSON, so new characters, catastrophes or flags get
  new slots on their own.

## From raw art

`scripts/prepare-art.sh [folder=assets]` turns raw art into these slots
(macOS 14+ and `cwebp`):

- an image whose file name contains a character's name (e.g. `Teo.png`, a
  full-body drawing on a plain background) is cut out into `figures/<id>.webp`,
  and its head is cropped into the portrait `characters/<id>.webp`;
- an image with `city` in its name becomes `backdrop/city.webp`.

## 2D images

| Slot | Where it shows | Size | Notes |
|---|---|---|---|
| `characters/<id>.webp` | cast panel, arc cards, floating card above the figure in the 3D scene | 512×512 | Square head-and-shoulders portrait, face centred. It is cropped to a **circle**, so keep the head within the middle ~80%. |
| `figures/<id>.webp` | the character standing in the 3D scene (in place of the 3D figure) | ~1200 px tall | Full body, **transparent background**, trimmed to the figure, feet at the bottom edge. Shown 1.8 m tall. |
| `backdrop/city.webp` | the painted city behind the stage | ~2560×1440 | See *Painted backdrop* below. |
| `successors/<id>.webp` | walkaway screen, successor box | 512×512 | Same circle crop. |
| `catastrophes/<id>.webp` | walkaway screen, above the impact card | 1600×900 | 16:9, cropped with `object-fit: cover`. |
| `textures/ground.webp` | ground of the procedural city | 1024×1024 | Must **tile** seamlessly. It repeats 28× across the ground. |

Character ids: `teo`, `noor`, `brandt`, `hollis`, `ruth`, `dace`.
Successor ids: `steward`, `opportunist`, `big-brother`, `ministry-of-truth`, `vendor-king`, `strongman`.
Catastrophe ids: `war`, `rebellion`, `great-breach`, `red-river`, `bank-run`, `iron-ward`.

## 3D models (`.glb` only)

Use binary glTF (`.glb`) with embedded textures. A `.gltf` with separate
`.bin`/image files is not supported. Meshopt compression (`gltfpack -cc`) is
supported. Draco and KTX2 are not, because they need decoder files at runtime.
Units are **metres**, **+Y is up**, and the model **faces +Z** (toward the camera).
If the file has animations, the first clip loops (use it for an idle).

| Slot | What | Fitting |
|---|---|---|
| `characters/<id>.glb` | a figure standing in the square | Scaled to 1.75 m tall, feet on the ground, centred. |
| `props/<flag>.glb` | an institution that appears in the square once it exists | Scaled so its largest side is 2.5 m, base on the ground. |
| `landmarks/<id>.glb` | fixed buildings: `bank`, `hall`, `tower`, `castellan`, `station` | Used **as authored**: origin = its spot on the ground. |
| `city/city.glb` | the whole city | Used as authored. It replaces the procedural ground, plaza and buildings. See below. |

Prop flags (from `src/content/flags.json`):

- tools of control (placeholder: dark obelisk, red band), placed on the left
  of the square: `speech_licensing`, `decree_power`, `censor_office`,
  `informant_files`, `migrant_registry`, `vendor_lockin`, `secret_code`,
  `opaque_laws`, `message_access`, `camera_grid`, `police_powers`;
- safeguards (placeholder: white pillar, teal halo), placed on the right:
  `open_payments`, `free_press_law`, `elections`, `audited_railway`,
  `open_gov_software`, `plain_laws`, `privacy_sensors`, `rule_of_law`,
  `audited_police`, `cameras_refused`, `minimal_systems`, `bug_bounty`.

`camera_grid` also raises camera poles with blinking lights across the city.

### `city/city.glb` conventions

The stage places everything on **anchors**. Add empties (Blender: *Add → Empty*)
with these exact names to move them; any anchor you leave out keeps its default
spot. Position and rotation are both used.

| Empty name | Moves |
|---|---|
| `anchor_camera`, `anchor_target` | camera position, and the point it looks at |
| `anchor_char_<id>` | where each character stands (e.g. `anchor_char_teo`) |
| `anchor_prop_<flag>` | where each institution appears (e.g. `anchor_prop_camera_grid`) |
| `anchor_landmark_<id>` | where each landmark file is placed |
| `anchor_searchlight_0`, `anchor_searchlight_1` | searchlight sources (top of a tower) |
| `anchor_fire…` (any number, e.g. `anchor_fire_1`) | where catastrophe fires burn (rooftops) |

A mesh named **`river`** gets the water shader, which turns red in the
red-river catastrophe. Landmarks without their own file are assumed to be
part of `city.glb`, so their placeholders are removed.

## Painted backdrop

With `backdrop/city` the stage stops drawing the procedural city. It becomes a
rooftop terrace in front of the painting:

- the painting fills the frame (cover fit) and drifts slowly;
- only the characters in the arc being decided stand on the terrace, side by
  side; they step on and off as arcs change;
- institutions stand along the terrace edges (tools left, safeguards right);
- the 3D is cel-shaded with ink outlines, and tone mapping is Neutral so the
  painting keeps its colours.

The painting is assumed to be **midday**. The shader in
`src/stage/shaders/backdrop.frag.glsl` re-lights it for the game state: dawn,
dusk and night colours (`paint` in `PALETTE`), lit windows after dark, smoke,
fire glow, and the red river. It finds the sea by colour (strong blue) inside a
region on the left of the picture, and the sky as the top band. **If you swap in
a different painting, check those two masks** (the `region` and `sky` lines).

## Lighting (`.hdr`)

| Slot | Used for |
|---|---|
| `env/<act-id>.hdr` | image-based lighting during that act: `act-cr`, `act-os`, `act-pr`, `act-se` |
| `env/walkaway.hdr` | the walkaway test (night, catastrophe) |
| `env/default.hdr` | any act without its own map |

Equirectangular Radiance `.hdr`. 1k–2k is plenty, because it is only used
for reflections and fill light. The sky itself stays procedural, so time of day
and storms still work.

## What the scene does with the game state

So you know what each asset will be lit by:

| Game state | On stage |
|---|---|
| act and decision | time of day: dawn (act 1) to dusk (act 4), night for the walkaway test |
| characters in the current arc | spotlight, light cone, gold pulsing ring on their card · with a backdrop: they are the only ones on stage |
| a character in custody | card goes grey with bars |
| a character gone (deported) | figure and card fade out |
| prosperity | how many windows are lit at night, colour saturation |
| stability | cloud cover, haze, how fast the train runs |
| CROPS average | warm grade (positive) or cold grade (negative) |
| tools of control | vignette, contrast, edge fringing; searchlights at high control |
| catastrophe | war/rebellion: rooftop fires, smoke, camera tremor · great breach: glitch, blackouts · red river: red water · bank run: blackout, grey · iron ward: searchlights, steel-blue grade |
| fragility (revealed at the end) | cracks spreading in from the frame edges |

The look of each catastrophe is a table in `src/stage/model.ts`
(`CATASTROPHE_FX`), and the colours of the times of day are `PALETTE` in
`src/stage/stage.ts`. The shaders are in `src/stage/shaders/`.
