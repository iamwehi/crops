# Research 3: three.js specifics

Installed: `three@0.187.0` (already a v1 dependency). v1's stage already uses
`EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass`, `FXAAPass`, `OutputPass`
from `three/examples/jsm/`, so the post chain is proven in this toolchain.

## Camera
- `OrthographicCamera` looking straight down −Z at planes in the XY plane. The "isometric"
  look is in the painting; the engine is a 2D compositor with a depth axis. One world unit =
  one plate pixel. Zoom by changing `camera.zoom` (then `updateProjectionMatrix()`); pan by
  moving the camera in XY.
- Soft limits: clamp the target to the plate rect plus a margin and ease back with a
  critically damped spring rather than a hard stop.

## Layers and sorting
- Plate: one quad, `depthTest:false`, `renderOrder` 0.
- Everything else (occluders, overlays, characters, light sprites) is a quad with alpha.
  Transparent sorting in three is by distance to camera, so **z = −baselineY × ε** gives a
  correct painter's order for free; no manual sort needed. `depthWrite:false` everywhere.
- Fog/weather/light sprites live on a separate scene pass above the world.

## Textures and memory
- Decode cost dominates. A 4096×2304 RGBA plate is 38 MB on the GPU uncompressed (51 MB
  with mipmaps). Budget: one plate + overlays ≤ ~120 MB per location; dispose the previous
  location's textures on travel (`texture.dispose()`, and geometry/material too).
- Plates never minify much (zoom range 0.75–1.5), so `generateMipmaps=false`,
  `minFilter=LinearFilter` saves a third of the memory.
- `colorSpace = SRGBColorSpace` on colour textures; the renderer outputs sRGB via
  `OutputPass`. Custom `ShaderMaterial`s receive linear values.
- Load with `ImageBitmapLoader` (`imageOrientation: 'flipY'`) so decode happens off the
  main thread; WebP for plates (q≈86), WebP with alpha for cutouts.
- Lazy loading per location: dynamic `import()` of a per-location manifest + its assets.

## Shaders on painted art
- Plate material: sample plate, apply time-of-day grade (lift/gamma/gain per channel or a
  3-stop colour ramp by luminance), then add an **emissive mask** (a second low-res texture
  marking windows and lamps) scaled by a night factor. Painting the mask is cheaper and
  better looking than v1's procedural window grid.
- Character material: sample cutout, multiply by location ambient × time-of-day, add rim:
  `rim = smoothstep(edge) × max(dot(n2d, lightDir2d), 0)` where the fake normal comes from
  the alpha gradient (sample alpha at ±1 texel). Vertex stage does sway: displacement =
  `weight(uv) × sin(time × f + phase)` with weights in a vertex attribute per part.
- All time-of-day values come from one uniform block updated once per frame.

## Picking and movement
- No raycaster needed for the ground: unproject the pointer to plate coordinates with the
  inverse of the orthographic transform, then test hotspot polygons and the walk mesh in 2D.
  (`Raycaster` works with orthographic cameras too, but 2D tests are cheaper and exact.)

## Post-processing
- Chain: `RenderPass` → grade/vignette `ShaderPass` → small `UnrealBloomPass` (threshold
  high, for lamps only) → `OutputPass`. FXAA is unnecessary for textured quads.
- Integrated GPUs: render at `min(devicePixelRatio, 1.5)`, bloom at half resolution, and skip
  the composer entirely when nothing needs it. Render on demand when the scene is idle
  except for breathing (cap idle animation at 30 fps).

## 60 fps budget on integrated graphics
- Draw calls: plate 1 + occluders ~10 + overlays ~30 + characters ~8 × ~8 parts. Under 150.
- Overdraw is the real cost: large transparent quads. Trim cutouts to their bounds.
- Particles (rain, dust, smoke) as one `Points` or instanced quad mesh, ≤ 2000 instances.
- No per-frame allocations in the loop; reuse vectors; text UI is DOM, not canvas.
