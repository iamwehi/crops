# Research 4: Niji as it is today

Checked live on 2026-12-03 in the signed-in tab (nijijourney.com/imagine), plus the site's
help centre and blog. Not assumed from memory.

## Version and settings found
- **Niji 8** is the current model (blog post "Welcome to Niji 8!", dated 2026-11-24). It is
  the selected version in this account. **HD** is on (`--hd`).
- Settings panel: aspect ratio; Stylization, Weirdness, Variety sliders; Version
  (Standard/HD, Niji 8); Raw (Standard/Raw); Speed (Relax/**Fast**, Fast selected); video
  resolution and batch size.
- The account's prompts carry `--profile 8i65ueh` ("Global Niji V8 Profile"): a
  **personalization** profile is active and applied by default.
- Speed: Fast consumes fast minutes (≈1 fast minute per 4-image grid; video ≈8 per grid).
  Relax consumes none but needs a Standard-or-higher plan. I have not opened the
  subscription pages, so the remaining quota is unknown; I leave Speed as it is set.

## Reference features that exist right now
| Feature | In the UI | Use for us |
|---|---|---|
| **Style reference** (`--sref`) | "Style reference: use the style of an image" slot | lock the look to `STYLE.png` for every later generation |
| **Image prompt** | "Image Prompts: use the elements of an image" slot | composition and camera for location plates |
| **Edit / attach to prompt** (`--edit`) | "Attach to prompt: edit or combine images" slot; "Edit Reference" button on each job | **the character-consistency tool in Niji 8.** Combine a character sheet with a second image and an instruction ("take the character from image 1 …") |
| Character reference (`--cref`) | not present for Niji 8 | the blog says outright that cref from Niji 6 was dropped and the edit feature replaces it |
| **Moodboards** | sidebar → Moodboards | optional; a board of the locked images would be a second style anchor |
| **Personalization** | sidebar → Personalize; `--profile` | already on; keep the same profile on every prompt for consistency |
| **Style Creator / Explorer** | sidebar → Style Creator | walks the style space and yields style codes; not needed once a style image is locked |
| **Editor** (region editing) | sidebar → Edit, "Open in Editor" | repaint a region of a kept plate (remove a baked figure, fix a door) instead of regenerating |
| **Animate** (video) | "Animate" slot, start/end frame | motion reference only, per the brief; expensive (≈8 fast minutes per grid) |
| Weights | sliders appear per attached image | tune how hard a reference pulls |
| Negative prompt (`--no`) | typed | the account's earlier prompts already use it |

## Behaviour notes from the Niji 8 post
- Niji 8 deliberately gives **variety for the same words**; the same prompt does not give the
  same character. Longer prompts are read as stronger intent and vary less. So: long,
  specific prompts, and consistency through references, not through repeated wording.
- Edit works best with **two images** ("character from image 1 into image 2") and is
  sensitive to input quality.
- Spatial instructions are followed far better than in earlier versions.

## What is already in the account (style candidates before generating anything)
- The six character prompts that produced `assets/*.png`: long physical descriptions,
  "anime character art, soft cel shading, clean linework, isolated on a plain flat light grey
  background", `--chaos 10 --ar 9:16 --niji 8 --stylize 250 --hd --profile 8i65ueh`, and a
  `--no` list. v2 reuses this recipe for new characters so they match the six.
- The aerial city painting (`assets/crops-city-…png`) and eight further variations of it
  ("walkable minimap of this town … view from the above"). The aerial is a 3-point
  perspective establishing shot: right as the **city map** and as a style anchor, wrong as a
  walkable plate.

## Constraints for the pipeline
- Uploading local files goes through a native file picker, which the browser tools may not
  be able to drive. References should therefore be images that already live in the Niji
  library (earlier generations and the uploaded city), selected from the picker grid.
- Downloads need your permission per the session rules; I will ask once for the batch.
- Rules from the brief, restated: no real people, no existing characters or franchises, no
  artist names; never touch plan, credits or account settings; stop and report if the quota
  runs out.
