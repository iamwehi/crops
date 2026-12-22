# Research 2: painted isometric backdrops with characters

## The classic recipe
1. **One painting per location**, drawn from a fixed pseudo-isometric camera (true
   isometric is 35.26° elevation; most painted games use a dimetric 2:1 look, ~30°, because
   it tiles on pixel grids; hand-painted plates only need to be *consistent*).
2. **A walk mesh** authored on top of the painting: polygons in plate pixel space marking
   where feet may be. Characters are positioned in this 2D space, not in a 3D world.
3. **Depth = screen Y of the feet.** Further up the plate is further away. Characters sort
   among themselves and against occluders by the Y of their ground contact point.
4. **Occluders** are pieces cut from the plate (a column, a stall awning, a doorway arch),
   each with a *baseline*: the plate Y where it touches the ground. A character whose feet
   are above the baseline (further away) is drawn behind it.
5. **Scale by depth**: with an orthographic plate there is no perspective, so character size
   is constant. That is the reason to insist on orthographic plates: one rig size, one
   walk speed, no per-location scale curves.
6. **Hotspots**: polygons or points with an interaction and a stand-point on the walk mesh.

## Matching characters to a painting
- Characters must be lit like the plate: same key direction, a contact shadow blob under
  the feet, a colour multiply from a per-location ambient, and a rim light on the side the
  plate's light comes from. Without the contact shadow they float.
- Line weight and saturation must match. Niji characters are line-and-cel; the plates must
  keep visible linework or the figures look pasted on.
- Character height in plate pixels is fixed globally (we use one number for every location);
  doors in every plate must be painted to that height. This goes into every plate prompt as
  a scale reference and is checked in the annotator with a ghost figure.

## What generated plates get wrong, and the countermeasures
- **Perspective drift.** Image models tend toward a wide-angle 3-point view. Countermeasure:
  prompt for "isometric, orthographic, no perspective, no horizon, no sky", reject any plate
  with a visible horizon or converging verticals, and use the locked plate as an image
  reference for the camera on later ones.
- **Inconsistent scale.** Countermeasure: include the same prop of known size (doors, market
  stalls) and reject plates whose doors differ by more than ~15% from the figure height.
- **Baked people.** Crowds painted into the plate cannot change with state. Prompt for empty
  streets; crowds are overlays.
- **Baked time of day.** Prompt for neutral overcast-bright daylight with soft shadows so the
  plate can be graded to morning, evening and night. Hard cast shadows fight the grading.

## World-state overlays
- Anything that changes with state is its own cutout on a flat background (cameras on poles,
  banners, posters, boarded shutters, stalls, crowd clumps, a mural and its painted-over
  version), placed by the annotator with a baseline like any occluder.
- Keep overlays small and reusable; a camera pole is one image placed twenty times.

## Pathfinding on a walk mesh
- Polygon walk area with holes → triangulate once (ear clipping) → A* over triangle
  adjacency → funnel (string-pulling) for the straight path. Clicks outside the mesh snap to
  the nearest point on it. For plates this small a visibility graph on polygon corners is
  equally fine and simpler; we use navmesh + funnel because the annotator already produces
  polygons.

## Cutout animation
- A figure is one image split into a few parts along natural overlaps (head, torso, upper
  and lower arms, legs/skirt, hair, coat tail), each with a pivot. A walk cycle is rotations
  on those pivots plus a vertical bob; breathing is a scale on the torso; sway is a vertex
  displacement weighted by distance from the pivot.
- A full-frontal 3/4 standing figure cannot turn. Convention: mirror for left/right, and
  accept that characters face the camera side. For walking away we flip and darken slightly.
