# Hero barbell — artist brief

The hero uses a procedural barbell by default. This brief is for the optional,
higher-fidelity GLB that can replace it per gym. Read the whole document before
modelling; the delivery checklist at the end is what must pass.

## What is being made

One studio barbell: a straight Olympic-style bar with two sleeves and a small
number of plates, presented as a premium object rather than gym equipment. It
floats in a dark studio, lit by violet, cyan and white strip lights. The camera
orbits slowly; the bar must look convincing from roughly 30° above the front,
from the ends and from a low angle.

Visual direction:

- Brushed, slightly worn steel for the bar and sleeves. Neutral albedo; the
  scene lights supply the violet and cyan colour.
- Plates with a clean, modern silhouette. A subtle recessed ring and readable
  hub detail are welcome. Avoid brand names, logos and text.
- PBR metal/roughness only. No baked lighting, no glow, no bloom.
- The object is elegant and restrained. It is not neon sci-fi, not rusty, and
  not a gym-equipment catalogue render.

## Technical spec

| Item | Requirement |
| --- | --- |
| Format | glTF 2.0 binary, single `.glb` |
| Units | Metres (1 unit = 1 m) |
| Up axis | +Y |
| Bar axis | +X, bar centred on the origin |
| Overall span | 2.2 m from plate face to plate face |
| Origin | Centre of the bar, at the centre of its bounding box |
| Triangle budget | 30,000 triangles or fewer, total, after LOD removal |
| Materials | 4 or fewer PBR metallic-roughness materials |
| Textures | 1024 × 1024 maximum per map |
| Texture formats | KTX2/Basis or WebP (PNG/JPEG only if the total stays under budget) |
| File size | 2 MB or less for the `.glb`, textures included |
| Compression | Draco **or** meshopt (not both), plus KTX2 for textures if used |
| Animations | None required; remove test animations |
| Cameras/lights | Remove them; the scene supplies its own |
| Rigging | None |

### Dimensions

- Bar length: approximately 2.2 m along X, including the end caps.
- Shaft diameter: 28–29 mm.
- Sleeve diameter: 49–50 mm; sleeves begin around 0.41 m from centre.
- Plate outer diameter: 0.42–0.45 m, thickness 0.03–0.05 m.
- A 4–6 plate arrangement is enough. Keep the silhouette readable; do not fill
  the bar with a wall of plates.
- The model is recentred and scaled to a 2.2 m longest dimension at load, so
  small deviations are tolerated, but a correct scale avoids surprises.

### Node names

Use these names so the file can be inspected and future code can target parts:

```
Barbell_Root
  Bar
  Sleeve_L
  Sleeve_R
  Collar_L
  Collar_R
  Plate_Left_01
  Plate_Left_02
  ...
  Plate_Right_01
  Plate_Right_02
  ...
```

- One root node, `Barbell_Root`, containing everything.
- Each plate is its own node/mesh where practical; no single merged mesh called
  "Object_0".
- Apply transforms. Do not ship hidden or zero-scale nodes.
- No negative scale.

### UVs and materials

- One non-overlapping UV set per mesh is sufficient.
- Name maps clearly (`BaseColor`, `Normal`, `ORM`) and keep the glTF
  metallic-roughness convention. Pack occlusion/roughness/metallic in one map
  when possible.
- Base colour is sRGB; normal, roughness, metallic and occlusion are linear.
- Do not use emissive maps. The glow in the page is a separate scene element.
- Test in a dark environment; the model should still read with strong
  side/rim lighting.

## Export

1. Export from metres, +Y up, +X along the bar, origin at the bar centre.
2. Remove cameras, lights, empties, animation tracks and unused materials.
3. Apply modifiers and transforms.
4. Compress geometry with Draco or meshopt. Use KTX2/Basis for textures when
   the exporter supports it; otherwise WebP.
5. Save as `hero-bar.glb`, confirm it is 2 MB or less.
6. Keep a source file (`.blend`, `.max` or equivalent) and the original
   textures. They are part of the delivery.

The site serves the Draco decoder from `/draco/` and bundles the meshopt
decoder, so either compression path works offline. Never point the loader at a
CDN.

## Integration

1. Place the file at `public/content/hero-bar.glb` (textures can live beside it
   if the exporter references external files; a single GLB with embedded
   textures is preferred).
2. Set the path in [`gym.config.ts`](gym.config.ts):

   ```ts
   hero: {
     // ...
     model: "/content/hero-bar.glb",
   }
   ```

3. Run `npm run dev` and open `/`. The procedural bar is replaced after the GLB
   loads. The poster remains visible until the first frame.
4. Regenerate the poster from the real scene so the fallback matches:

   ```bash
   npm run capture:hero
   ```

5. Run `npm run build`. The GLB loader and decoders are code-split and load only
   when `hero.model` is set.

If the file fails to load, the scene falls back to the procedural bar for that
visit. Check the browser console before signing off.

## QA checklist

- [ ] Opens in the three.js editor or `gltf-viewer` with no errors.
- [ ] 30,000 triangles or fewer; 2 MB or fewer.
- [ ] Exactly metres, +Y up, +X bar, origin at bar centre.
- [ ] Node names match the list; no `Object_0`, no hidden nodes.
- [ ] Four materials or fewer; no embedded lights or cameras.
- [ ] Bar and plates read at 1440px and at 390px (the scene scales down).
- [ ] No visible faceting on the plates' curved surfaces.
- [ ] No z-fighting at collars or plate faces.
- [ ] Looks correct with the site's violet/cyan/white lighting, not only in a
      neutral viewer.
- [ ] Reduced-motion fallback shows the real poster.
- [ ] Loads with network throttling; no layout shift when it appears.
- [ ] Drawn from a low angle without visible backfaces.

## Licence and delivery

The gym must own the rights to publish the model and its textures. Deliverables
must include:

- a written assignment or commercial licence covering web display and
  redistribution as part of the gym's website;
- confirmation that no third-party logos, trademarks, scanned products or
  AI-generated assets with unclear provenance are included;
- the GLB, the source file and the original texture files;
- a one-line credit if the licence requires attribution (state where it should
  appear).

Do not deliver assets that cannot be licensed for commercial use. Do not
include real gym branding unless the gym owns it and has approved the use.

## Reference scale diagram

```
Top view, +X to the right (not to scale)

        Plate_Left_02
        Plate_Left_01     Collar_L        Collar_R     Plate_Right_01
             |              |                |              |
  ===========[==]===========[================]==]==========[==]===========
  <------------------------------ 2.2 m ------------------------------>
  origin at centre of bar
```

The finished object should sit comfortably inside a 2.2 × 0.5 × 0.5 m box.
