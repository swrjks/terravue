# TERRAVUE: launch video plan

**What it is:** A web app that turns one optical satellite image into a digital surface model (DSM) and an interactive 3D terrain, with analysis layers and hazard simulations on top.
**For:** ISRO evaluators, SIH 2026, DepthWizard problem statement (single-image height estimation).
**What sets it apart:** It needs only one image: no stereo pair and no LiDAR. The same eight-stage pipeline works on very different terrain (a Himalayan valley and a forest river basin).
**Hook:** A calm title card with the real elevation profile of scene_01 drawing across it, then straight into the working product.
**Real UI shown:** The ingest page with its sample menu, the processing page (KPIs, stepper, stage outputs, console), and the 3D viewer (layers, fly-through, hazard dropdown, live hazard stats).
**Tone:** `polished`, with the user's direction: dark and calm, subtle motion, soft fades, a soft ambient track, no glitch effects and no hype.
**Share line:** "TERRAVUE: one satellite image in, a 3D terrain model out."

## Angle
A plain, honest product walkthrough. The app runs for real and is captured frame by frame, with a fake cursor driving the actual UI. Short lower-third captions name each stage, layer and simulation. The second scene shows the same pipeline working on different terrain.

## Visual identity (from src/style.css)
- Background `#0c0c0e`, surfaces `#151518`/`#1b1b1f`, text `#ececef`, muted `#7c7c86`
- Accent `#3ddc97` (pipeline green), data blue `#5aa9ff`
- Fonts: Geist and Geist Mono
- Captions: a dark glass lower-third pill with a mono accent label on the left and the Geist text on the right

## Storyboard (≈86 s, 1920×1080, 30 fps)

| # | Time | Scene | On-screen text |
|---|---|---|---|
| 1 | 0–4.2 | Title card. The elevation profile of scene_01 draws in; the TERRAVUE wordmark and tagline fade up; dip into the app. | TERRAVUE / Single satellite image → 3D terrain. / SIH 2026 · ISRO · DepthWizard |
| 2 | 4.2–10 | Ingest. The cursor opens **Sample scenes**, picks *Himalayan valley · scene_01.tif*, the preview redraws, then **Process scene**. | SCENE 01 · Select input image → scene_01.tif · Cartosat-3 MX · Upper Beas valley |
| 3 | 10–23 | Processing, in real time. The KPIs, stepper, stage outputs and console fill in. The caption follows each stage. | STAGE 1/8 Ingest & metadata … STAGE 8/8 3D mesh generation → DSM ready |
| 4 | 23–36 | Viewer. The terrain rises. The cursor clicks **Fly-through**, the viewport expands to full-bleed, and a slow flight runs up the valley. | Generated DSM · 3D terrain → Fly-through |
| 5 | 36–45 | Layers panel. Satellite drape, Slope, Uncertainty and Contours switch on one at a time over a slow auto-rotate. | LAYER 1/4 Satellite drape … |
| 6 | 45–63 | Hazard dropdown. Flood, Localized rainfall, Wildfire and Landslide each run in turn with live stats. | SIMULATION 1/4 Flood … |
| 7 | 63–64.5 | A dip to a section card. | Scene 02 · Barak valley forest, Assam |
| 8 | 64.5–81 | Tighter pass: select scene_02.tif, a 3× time-lapse of the pipeline, rise and short fly-through, a quick run through the layers and simulations. | SCENE 02 · Processing · 8 stages (3× time-lapse) … |
| 9 | 81–86 | Side-by-side of both terrains (satellite drape + flood, slow rotation), then a fade to the TERRAVUE logo. | Same pipeline · two terrains → Team SynapSixx · SIH 2026 |

## Sound
A soft ambient pad in D (Dmaj9 → Bm9 → Gmaj7 → A6sus at 8 s per chord), a quiet low drone and a sparse, soft pentatonic pluck, all in one reverb. UI clicks are soft muted ticks in the same room. A gentle filtered-noise swell sits under the section dips. Fade in over 2 s and out over 3 s.

## Note on length
The creative laws say 15–25 s. The user asked for 60–90 s for the evaluators, so their request takes precedence.
