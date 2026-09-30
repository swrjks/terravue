# SIH 2026 · PS 26175 "DepthWizard" — Idea PPT Content + Claude Design Prompt

> Template rule: **max 6 slides including title**, points/diagrams (no paragraphs), keep the template's heading pointers unchanged, export as **PDF**. Delete the "Important Instructions" slide (slide 7).
> Items in `[square brackets]` are placeholders **you** must fill (team details, real preliminary results). Never put an accuracy number on a slide that you have not measured.

---

## SLIDE 1 — TITLE PAGE

- **Problem Statement ID** – SIH26175
- **Problem Statement Title** – DepthWizard: Single-View Height Estimation and 3D Flythrough
- **Theme** – Disaster Management
- **PS Category** – Software
- **Team ID** – 171599
- **Team Name (Registered on portal)** – SynapSixx

**Solution name + tagline (hero text on the title slide):**
**TERRAVUE**
*From a single image to a world in 3D.*
Sub-line: Calibrated **metric DSM** reconstruction from a **single Cartosat-2S RGB image**, with **immersive 3D terrain flythroughs**, operating **100% offline**.

---

## SLIDE 2 — IDEA TITLE / PROPOSED SOLUTION

**Idea Title:** **TERRAVUE: Single-View RGB → Metric DSM → Immersive 3D Flythrough**

### Detailed explanation of the proposed solution
An **end-to-end, offline software suite**: upload **one** optical image (**PNG / JPG / TIFF / GeoTIFF**) → a **fine-tuned foundation model** predicts **height in metres** → a **DEM-exact calibration** anchors it to real elevation → the result is **draped as a navigable 3D world** in the browser.

- **GeoTIFF input →** **Absolute DSM (metres)**, Cloud-Optimised GeoTIFF with the input CRS and vertical datum preserved.
- **PNG / JPG input →** **Relative DSM (rDSM)** with a **vertical-exaggeration slider** and a permanent **"RELATIVE"** badge.

### How it addresses the problem (PAIN → SOLVED) — render as a 2-column comparison
| ✖ Pain point today | ✔ How TERRAVUE solves it |
|---|---|
| **Stereo, LiDAR and InSAR** are **costly, sensor-dependent and slow** to acquire | Needs **only one image**. It also works on **archived single-view scenes** that have no stereo partner |
| Depth models are trained on **ground-level photos** and output **relative depth, not metres** | **Depth Anything V2** fine-tuned on **GAMUS LiDAR nDSM** at **0.6 m GSD (same as Cartosat-2S)** to predict **metres directly** |
| One global scale fit **breaks on hills** and **blows up on flat terrain** | **DEM-Exact Fusion:** terrain comes from the **DEM**, buildings and trees come from the **network**. Heights **match the DEM by construction** |
| Large scenes show **tile seams and scale drift** | Tiles are already metric, so they are **cosine-feathered** together with **no per-tile rescaling** |
| Height maps are **static images** that users can't explore or measure | A **GPU terrain engine** lets you **walk, fly and orbit** and measure **height, slope and profiles** in real units |
| Sensitive imagery **can't be sent to cloud tools** | **Fully offline** local app. Imagery **never leaves the machine** |

### Innovation and uniqueness (USP chips / icons)
1. **DEM-Exact Guarantee.** Block means equal SRTM / Copernicus / **CartoDEM** within **≤ 0.05 m**, checked automatically on every scene.
2. **Cross-DEM Independence Test.** We fuse with one DEM and validate against a *different* one, so **"it's just SRTM" is disproved** with data.
3. **Click-to-Calibrate GCPs.** Click a point and enter a known height; the DSM **recalibrates in seconds** without re-running the model.
4. **Per-pixel Uncertainty Map** from **8× test-time augmentation**, so users see where the model is confident.
5. **Built-in Validation Lab.** Drop any reference DSM to get **RMSE / MAE / r**, an **error heatmap** and a **swipe compare**.
6. **Roof Regularisation.** Crisp **flat or pitched roofs** instead of "melted blobs", so you can **walk on rooftops**.
7. **Suited to ISRO:** **CartoDEM** support, **Cartosat-style radiometric training**, **zero data egress**.

**Key equation (small highlight box beside the table):**
**DSM = DEM↑ + [ h − LowPass₃₀ₘ(h) ]**
Terrain comes from the DEM. Buildings and trees come from the network, in metres.

**3D Flythrough (one-line strip):** **Walk / Fly / Orbit / Teleport** · **height probe** · **slope hazard overlay (15° / 30°)** · **elevation profile** · **viewshed** · **shared UV grid → zero misregistration**

---

## SLIDE 3 — TECHNICAL APPROACH  ⟵ RESERVED FOR YOUR FLOWCHART + SYSTEM ARCHITECTURE (LLD)

**Layout:** keep the template headings. About **80 % of the slide is an EMPTY canvas** for the team's own flowchart and LLD diagram. The only content is one slim tech-stack strip along the bottom, which covers the template pointer "Technologies to be used".

- Heading pointer: **Methodology and process for implementation (Flow Charts/Images/ working prototype)**
- Empty canvas with a light dashed border and one faint centred label: `[Flowchart + System Architecture (LLD) — to be inserted by team]`
- Bottom strip, **Technologies to be used**, one line of small icon + label pairs:
  **PyTorch · Depth Anything V2 · ONNX Runtime · rasterio/GDAL · pyproj · FastAPI · React + TypeScript · Three.js + GLSL · PyInstaller · Docker**

### Reference content for drawing your LLD (not printed on the slide)
**Pipeline (flowchart):**
1. **Ingest.** Detect format and CRS, resample to **0.6 m GSD**, stretch 16-bit data, mask no-data
2. **Tile.** 518 px tiles with 128 px overlap and cosine feathering
3. **Height Net + TTA ×8.** Output is **metres above ground** plus **uncertainty**
4. **Refine.** Guided-filter edges and **roof regularisation**
5. **Branch:** GeoTIFF → **DEM-Exact Fusion + GCPs** → **Absolute DSM** | PNG/JPG → **rDSM**
6. **Output.** DSM COG, DEM-grid DSM, uncertainty, GLB, tile pyramid → **Three.js viewer**

**System architecture (3 swim-lanes):**
- **Browser UI (React + Three.js):** Upload/Job panel · 3D Viewer (terrain, drape, walk/fly/orbit) · Analysis tools (probe, slope, profile, viewshed, validation, GCP)
- **Local server (FastAPI + ONNX Runtime, 127.0.0.1 only):** Ingestion → Tiler → Height Net + TTA → Refinement → Calibration → Writers · Validation engine · Job store + prediction cache
- **Local data (offline):** DEM library (SRTM / Copernicus / CartoDEM / AW3D30 / user DEM) · model weights (.onnx) · demo scenes + reference rasters
- **Connections:** UI ⇄ Server via **REST + SSE** · DEM library → Calibration · Weights → Height Net · Writers → **tile pyramid** → Viewer · Tools → **GCPs / reference raster** → Calibration and Validation (feedback loop)

---

## SLIDE 4 — FEASIBILITY AND VIABILITY

### Analysis of the feasibility of the idea
- **Proven building blocks:** open **pretrained backbone** + **open LiDAR training data** + a **standard geospatial stack**. We don't train from scratch.
- **Training recipe:** stage 1 trains the head, stage 2 fine-tunes the full model · **berHu + gradient + scale-invariant losses** · **biome-balanced sampling** · **Cartosat-style augmentation**. Data: **GAMUS** plus 3DEP, swisstopo, DFC2019 and AHN4 for forest, hill, off-nadir and rural scenes.
- **Light enough to deploy:** ViT-S fp16 is about **25 M parameters**. It **runs on CPU**, and on any GPU through DirectML.
- **Deployment-ready from day one:** a **one-click offline bundle** with **CPU fallback**, tested every week on a **clean machine with the network off**. Judges can run it with **no setup**.
- **Clear build plan:** **6 members** with dedicated roles (Data · Model · Calibration & Eval · Backend · 3D Engine · UX & Docs), a working build at **every phase gate**, and **MVP → Should → Stretch** scope tiers.
- **Evaluation-aligned:** built for the organiser FAQ (**Cartosat-2S 0.6 m** imagery, scored against **SRTM / Copernicus**, **no reference data supplied**).

### Potential challenges & risks → Strategies for overcoming them (render as risk → mitigation rows)
| Risk | Mitigation |
|---|---|
| Training data is **US-urban only (GAMUS)** | Add **forest, hill and rural LiDAR** sets. The **DEM carries terrain**. Results are reported **per biome** |
| **Cartosat radiometry** differs from training images | Train at **0.6 m** with **Cartosat-style augmentation** and percentile stretch at ingest |
| **No Indian LiDAR** for validation | **Cross-DEM test** (SRTM, Copernicus, CartoDEM, AW3D30) plus LiDAR test sets for object heights |
| **Off-nadir** building lean | **DFC2019 off-nadir** training data and roof regularisation. The remaining limit is documented honestly |
| **Vertical datum** mismatch | Datum written to the file, **geoid conversion**, GCP offset, raw and bias-removed metrics |
| Packaging fails on **judge machines** | Clean-VM tests every week, **CPU fallback**, **Docker** backup, WebGL context-loss recovery |

### Validation plan (small strip)
Frozen test sets **E1 Urban · E2 Non-urban · E3 Off-nadir · E4 India** → **RMSE, MAE, Pearson r, NMAD, Building-RMSE** with **95 % bootstrap confidence intervals**, plus a full **ablation table** (baseline → fine-tuned → fusion → TTA → refinement).

### Preliminary work (dashed inset, right side — proves feasibility)
[Screenshot of our Three.js terrain] · [pretrained vs fine-tuned height on 1 GAMUS test tile, with the RMSE you actually measured] · [one Indian scene fused with Copernicus]

---

## SLIDE 5 — IMPACT AND BENEFITS

### Potential impact on the target audience (icon grid)
- **ISRO / NRSC / SAC:** turns **existing single-view Cartosat archives** into **3D height data**
- **NDMA / SDMAs (Disaster Management):**
  - **Floods:** estimate **inundation depth** and **safe high ground**
  - **Landslides:** **slope > 30° hazard zones** at 0.6 m detail
  - **Cyclones and earthquakes:** a quick **3D situational picture** of the affected area
  - **Rescue planning:** **line-of-sight / viewshed** for relay and helipad siting
- **Urban planners (Smart Cities):** building heights, skyline and density analysis
- **Forest department:** **canopy height** for forest and biomass monitoring
- **Defence:** terrain reconnaissance and viewshed, with **no data leaving the system**

### Benefits of the solution
- **Economic:** **no LiDAR flights or stereo tasking** needed. One image is enough, and it runs on a **standard laptop**.
- **Social:** **faster disaster response**. A 3D view is **understandable by non-experts** and field officers.
- **Environmental:** canopy and terrain monitoring without extra sensor missions.
- **Strategic (Atmanirbhar Bharat):** **CartoDEM-native**, **fully offline**, **data sovereignty**, and open standard outputs (**GeoTIFF, GLB**).

### Mapped to the evaluation rubric (small 2-box callout)
- **DSM Accuracy (50 %)** → DEM-exact fusion · LiDAR-validated object heights · cross-DEM test · uncertainty maps
- **Visualization (50 %)** → zero-misregistration drape · walk / fly / orbit · analysis tools · **one-click offline standalone app**

---

## SLIDE 6 — RESEARCH AND REFERENCES

### Research insights that shaped our design (3 short bullets)
- Monocular depth models give **affine-invariant relative depth**, so we **replace the head** to **regress metric height**.
- A 30 m DEM captures **terrain** but not **buildings or trees**, so we use **frequency-split fusion** instead of one global scale fit.
- **Ground-sample distance drives the height cues**, so we **train at the evaluation GSD (0.6 m)**.

### References
1. Organiser repository & FAQ — github.com/IMG-PROCESS-SAC/SIH2026
2. Yang et al., **Depth Anything V2**, NeurIPS 2024 — arXiv:2406.09414
3. Oquab et al., **DINOv2**: Learning Robust Visual Features without Supervision — arXiv:2304.07193
4. Ranftl et al., **Vision Transformers for Dense Prediction (DPT)**, ICCV 2021 — arXiv:2103.13413
5. Xiong et al., **GAMUS**: Geometry-aware Multi-modal Semantic Segmentation Benchmark — arXiv:2305.14914 · huggingface.co/datasets/earthflow/GAMUS
6. Lin et al., **Prompt Depth Anything** — arXiv:2412.14015
7. He et al., **Guided Image Filtering**, IEEE TPAMI 2013
8. Laina et al., **Deeper Depth Prediction with FCRNs (berHu loss)**, 3DV 2016
9. IEEE GRSS **Data Fusion Contest 2019** (US3D) — Bosch et al., WACV 2019
10. DEMs: **SRTM** (Farr et al., Rev. Geophys. 2007) · **Copernicus GLO-30** (ESA) · **CartoDEM** (ISRO / Bhuvan) · **ALOS AW3D30** (JAXA) · **USGS 3DEP**
11. Image credits: Encyclopædia Britannica (contour diagram), Razinkov / Creative Market (wireframe art)

---
---

# PROMPT FOR CLAUDE DESIGN (copy everything below)

```
Build a 6-slide, 16:9 presentation in the EXACT format of the attached "SIH2026-IDEA-Presentation-Format.pptx" template for Smart India Hackathon 2026, Problem Statement SIH26175 "DepthWizard" (ISRO). This is our round-1 idea submission, and it decides whether we reach the Grand Finale. The evaluators are ISRO remote-sensing scientists. The deck must look premium, technical and credible, and it must be easy to scan in a PDF.

TEMPLATE FIDELITY (non-negotiable)
- Keep the template's structure: same slide order, and same slide titles and sub-heading pointers word-for-word (TITLE PAGE; IDEA TITLE / Proposed Solution…; TECHNICAL APPROACH; FEASIBILITY AND VIABILITY; IMPACT AND BENEFITS; RESEARCH AND REFERENCES).
- Keep the SIH 2026 logo in the same position on every slide, plus the footer "@SIH Idea submission- Template", the page number, and our team name in the footer.
- Keep the template's blue (#0070C0) for headings and its grey (#808080) for footer text.
- Exactly 6 slides. Delete the "Important Instructions" slide. The final output will be exported to PDF.

VISUAL LANGUAGE
- Keep the template's slide backgrounds, header area and title placement unchanged. The palette below applies only to the content elements you add (cards, tables, chips, diagrams).
- Palette: dominant deep slate/navy (#1F2F3D) and white. Headings in template blue #0070C0. Two semantic accents taken from the SIH logo: ORANGE #F26B21 = "Pain / Problem" and GREEN #1E8E3E = "Solved / Our solution". Use these two colours consistently on every slide wherever a problem is contrasted with our fix.
- Motif: topographic contour lines and a wireframe terrain mesh, used as subtle low-opacity textures (8–15 %) in slide backgrounds and corners, never behind dense text.
- Fonts: use EXACTLY the template's fonts, and no other font anywhere.
  • Slide titles (IDEA TITLE, TECHNICAL APPROACH, …): Times New Roman, Bold, same size and position as the template (36 pt).
  • Title-slide "SMART INDIA HACKATHON 2026": Garamond, Bold, as in the template.
  • Sub-headings (e.g. "Proposed Solution (Describe your Idea/Solution/Prototype)") and title-page field labels: Arial, Bold, in the template's dark theme colour.
  • All body text, tables, chips and captions: Arial. The template's pointer size (28 pt) can be reduced to fit, with sub-headings 16–18 pt, body 11–13 pt, and never below 10 pt.
  • Footer ("@SIH Idea submission- Template", team name, page number): leave exactly as the template has it.
- Wherever the content has **double asterisks**, render that text in BOLD (and for key terms, optionally in the heading blue). Do not show the asterisks.
- Use icons (line icons in small coloured circles) for tech stack rows, USPs and impact items. Use cards, tables, flow arrows and callout boxes. Avoid paragraphs.
- Content-rich but uncluttered: 0.4" minimum margins, consistent gaps, and no text overflow.

IMAGES (attached; use them as described)
1. "download (31).jpg" (dark green contour texture): title slide, as a right-side half-bleed panel. Do not place it over the template's background or logo. It can also be reused as a thin texture strip on slide 5.
2. "contour-lines.png" (yellow 3D hill over a 2D contour map): slide 2, as the hero visual next to the solution explanation, with the caption "Flat image → 3D surface: what TERRAVUE does from a single view".
3. "download (33).jpg" (black-and-white 3D wireframe and contour surfaces): slide 4 (NOT slide 3, which stays empty). CROP to the top 3D wireframe surface ONLY (panel a). Remove the page header "92 DIFERENCIACIÓN", the axis labels where possible, and the Spanish caption at the bottom. Use it as a subtle visual near the Preliminary Work inset.
4. "Abstract vector landscape background…jpg" (grey wireframe mountains; the two files are identical, so use only one): CROP OUT the "ABSTRACT BACKGROUND / EPS10" watermark text at the top left, keeping only the lower wireframe terrain band. Use it as a low-opacity decorative strip along the bottom of slides 4 and 6.
5. "diagram-contour-lines-elevation-relief-points.webp" (side view + top view of a contoured peak): slide 5, as a visual for the "Elevation profile / height probe" tool. Keep the "© Encyclopædia Britannica" credit visible (small), or crop it and make sure the credit appears on slide 6.
6. The SIH 2026 logo stays exactly as it is in the template.

SLIDE-BY-SLIDE LAYOUT
Slide 1 – TITLE PAGE: keep the template fields (Problem Statement ID, Title, Theme, PS Category, Team ID, Team Name). Add hero text "TERRAVUE", the tagline "From a single image to a world in 3D." (italic), and the sub-line below it. Put image 1 as a right-side panel, not over the template's own background or logo.
Slide 2 – PROPOSED SOLUTION: top strip with the idea title and a 2-line explanation, with 2 small mode badges (GeoTIFF → Absolute DSM (m) | PNG/JPG → Relative DSM). Centre: a 6-row PAIN (orange ✖ column) → SOLVED (green ✔ column) comparison table; this is the most important element of the deck. Right: image 2, with the small key-equation box "DSM = DEM↑ + [ h − LowPass₃₀ₘ(h) ]" under it. Bottom: the 7 USPs as compact numbered icon chips titled "Innovation & Uniqueness", then the one-line 3D Flythrough strip. This slide is dense, so tighten the spacing but keep body text ≥ 10 pt.
Slide 3 – TECHNICAL APPROACH: DELIBERATELY LEFT MOSTLY EMPTY. The team will insert its own flowchart and system-architecture (LLD) diagram. Keep the slide title and the pointer "Methodology and process for implementation (Flow Charts/Images/ working prototype)". Fill about 80 % of the body with an EMPTY, white, light-grey dashed-border canvas holding only one faint centred label: "[Flowchart + System Architecture (LLD) — to be inserted by team]". Add no diagram, image, texture or other content inside the canvas. Along the bottom, add one slim strip titled "Technologies to be used" with a single row of small icon + label pairs: PyTorch · Depth Anything V2 · ONNX Runtime · rasterio/GDAL · pyproj · FastAPI · React + TypeScript · Three.js + GLSL · PyInstaller · Docker. Do NOT use the "Reference content for drawing your LLD" section on this slide; that section is for the team only.
Slide 4 – FEASIBILITY AND VIABILITY: left column: feasibility points with check icons (including the training-recipe point). Right: the 6-row Risk (orange) → Mitigation (green) table. Bottom left: a validation-plan strip showing E1 Urban | E2 Non-urban | E3 Off-nadir | E4 India as 4 small tiles, followed by the metrics list. Bottom right: a small dashed-border inset titled "Preliminary Work" containing the bracketed placeholders exactly as given. Image 3 (the cropped wireframe) can sit behind this inset at low opacity, or be dropped if space is tight.
Slide 5 – IMPACT AND BENEFITS: top: target-audience icon grid (ISRO/NRSC, NDMA/SDMA with 4 disaster sub-points, Urban Planners, Forest Dept, Defence). The Disaster Management card is visually largest, because Disaster Management is our theme. Middle: 4 benefit cards (Economic, Social, Environmental, Strategic). Bottom: a 2-box rubric callout "DSM Accuracy 50 %" | "Visualization 50 %".
Slide 6 – RESEARCH AND REFERENCES: top: 3 "research insight" cards. Below: a numbered reference list in 2 columns, small font, with image credits last.

RULES
- Use ONLY the text I provide below. Do not invent statistics, accuracy numbers, costs, or claims.
- Keep every [bracketed placeholder] visible exactly as written.
- Equal visual polish on all 6 slides. It must read cleanly when exported to PDF.

CONTENT
The slide text is in the attached file "SIH2026_PPT_Content_and_Design_Prompt.md", sections "SLIDE 1" to "SLIDE 6". Use those sections only. Ignore the "Reference content for drawing your LLD" section and the "PROMPT FOR CLAUDE DESIGN" section (this prompt) as slide content.
```
