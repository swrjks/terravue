# FRTS-Height — Single-View RGB → DSM & Interactive 3D Flythrough
### SIH 2026 · Problem Statement 26175 "DepthWizard" (ISRO) · Master Solution Document v2

> **Working name:** FRTS-Height Suite (extension of our Field Recon Terrain System)
> **Problem:** Single-view optical RGB remote-sensing image → high-precision elevation (rDSM / absolute DSM) → navigable 3D terrain, deployed as a standalone application.
> **Scoring:** 50% DSM accuracy & validation (RMSE / MAE / correlation, stable across urban / sparse / hilly / forested) + 50% visualization (projection accuracy, fidelity, navigability, UX, stability, standalone deployment).
> **Evaluation reality (organiser FAQ, see §0):** final test imagery is **Cartosat-2S RGB at 0.6 m**; GeoTIFF outputs are scored as **absolute DSM against SRTM / Copernicus**; **no reference data is supplied**; the evaluation set is **separate** from any public sample; scoring is **relative to other teams**; a **locally hosted web app** counts as standalone.
> **Status legend:** ⚠ = verify before relying on it (dataset licence/access, library version, hyperparameter = starting point, not a tuned result). **No accuracy numbers in this document are claimed results**; every number we present will come from our own frozen-test-set evaluation, with confidence intervals.
> **What changed in v2:** design re-aligned to the organiser FAQ (§0); GAMUS adopted as the primary training set (§6); model GSD moved to 0.6 m; DEM-exact fusion with block-mean guarantee (§9.1b); multi-DEM support incl. ISRO CartoDEM (§9.8); cross-DEM independence validation (§12.6–12.7); roof regularisation and shadow-geometry check (§8.5, §9.7); local web app as the primary deployment (§15); team-of-6 plan with MVP / should / stretch tiers (§18); round-1 deck plan and judge Q&A (§19).

---

## TABLE OF CONTENTS
0. Organiser constraints (official FAQ) and what each one changes
1. Requirements traceability
2. Design rationale
3. System architecture
4. Technology stack (with reasons)
5. Repository layout & reuse map from FRTS
6. Data strategy (training, evaluation, DEM sources)
7. Model design & training recipe
8. Inference pipeline (ingestion, tiling, TTA, refinement)
9. Scale calibration module (the math)
10. Non-georeferenced path (rDSM)
11. Output formats & geospatial correctness
12. Validation protocol & metrics
13. Backend API specification
14. Visualization platform (3D engine, navigation, tools)
15. Packaging & standalone deployment
16. Testing, QA & stability
17. Risks & mitigations
18. Work plan (team of 6, scope tiers)
19. Round-1 submission, demo script, checklist, anticipated questions
20. Appendices (code skeletons, glossary, references to verify)

---

## 0. ORGANISER CONSTRAINTS (OFFICIAL FAQ) AND WHAT EACH ONE CHANGES

Source: problem repository `IMG-PROCESS-SAC/SIH-DepthWizard-2026` (README + FAQ in issue #1). Statements are paraphrased; re-read the issue before each submission because answers may be added.

| # | Organiser statement (paraphrased) | Design consequence | Where |
|---|---|---|---|
| C1 | Final evaluation uses **Cartosat-2S imagery at 0.6 m** | Model trained and run at **0.6 m GSD**; Cartosat-style radiometric augmentation (pan-sharpening artefacts, haze, 10/11-bit stretch); off-nadir building lean handled explicitly | §6.2, §7.4, §8.1 |
| C2 | GeoTIFFs are evaluated as **absolute DSM against SRTM or Copernicus** | Fusion guarantees the DSM's block means **equal the reference DEM** at its own grid; user selects the DEM so it can match the judges' reference; datum recorded | §9.1, §9.1b, §9.8 |
| C3 | For GeoTIFF, **values must match DEM heights**; for non-GeoTIFF, relative heights at any acceptable scale | Absolute path is DEM-anchored by construction; rDSM path normalised and clearly labelled | §9, §10 |
| C4 | **No reference data** will be provided; teams source their own | We build a reference pack: GAMUS test LiDAR (object heights), open LiDAR for non-urban biomes, four independent DEMs for Indian scenes | §6.3, §12.6 |
| C5 | Evaluation uses a **separate held-out dataset** | Frozen test regions, no per-scene tuning, generalisation tests on unseen countries/biomes | §6.3, §12.4 |
| C6 | Scoring is **relative to other teams** | Optimise worst-case robustness (no scene fails) rather than a single best number; every stage has a fallback | §13.2, §17 |
| C7 | **Any DEM** may be used (not only SRTM) | Support SRTM, Copernicus GLO-30, **CartoDEM (ISRO/Bhuvan)**, ALOS AW3D30, or any user DEM | §9.8, §15.4 |
| C8 | **Any backbone** is acceptable, incl. a foundation model fine-tuned for height | Depth Anything V2 fine-tuned to regress metric height | §7 |
| C9 | A **locally hosted web app** or a desktop executable both count as standalone | Primary: one-click offline local web app; Electron installer is optional polish | §15 |
| C10 | **GAMUS** is the recommended training dataset (others allowed) | GAMUS is the primary training set; other sources only fill biome gaps | §6.1 |
| C11 | Round-1 submission: problem understanding, implementation idea, architecture, plus **one slide** of preliminary work; detailed documentation after selection | This document is the post-selection technical documentation; §19.0 defines the round-1 deck | §19.0 |

### 0.1 The one open question we will ask the organisers
C2 leaves one detail that changes the numbers: **is the submitted DSM compared at its native 0.6 m grid (against an upsampled 30 m DEM), or resampled to the DEM grid?**

- At the **DEM grid**, our DSM agrees with the chosen DEM by construction (§9.1b), which is exactly what "values match DEM heights" asks for.
- At the **native grid**, any genuine DSM (one that contains buildings and trees) differs from a smooth 30 m surface by the real sub-30 m structure. That difference is the product's value, not an error, and every team that produces real detail pays the same cost.

We will post this question on the FAQ issue together with "which DEM and vertical datum will be used". Until answered, we deliver **both** `dsm.tif` (native, full detail) and `dsm_demgrid.tif` (aggregated to the reference DEM grid), and report metrics at both grids (§12.6). We will not degrade the product to game a metric; we report the trade-off transparently.

---

## 1. REQUIREMENTS TRACEABILITY

| # | Requirement (source) | Where solved | Acceptance test |
|---|---|---|---|
| R1 | Accept PNG / JPG / TIFF single-view optical imagery (PS) | §8.1, §11 | Each format loads; GeoTIFF CRS preserved; TIFF without CRS → relative path |
| R2 | Non-georeferenced → Relative DSM (PS) | §10 | rDSM written, flagged relative, viewable in 3D |
| R3 | Georeferenced → Absolute DSM in metres (PS) | §9, §11 | COG with CRS + transform, metre units, datum tag |
| R4 | Pre-trained monocular depth backbone (PS) | §7 | Depth Anything V2 weights loaded, fine-tuned on GAMUS |
| R5 | Scale calibration via DEM / GCP / scene stats / semantic priors (PS) | §9 | Ablation shows each tier's effect |
| R6 | Drape optical image on 3D mesh (PS) | §14.3 | Shared UV grid; zero measurable misregistration |
| R7 | First-person navigation + height & slope analysis (PS) | §14.5–14.6 | Walk / fly / orbit, probe, slope overlay, profile |
| R8 | Standalone deployment (PS, FAQ C9) | §15 | One-click offline local web app on a clean machine |
| R9 | Upload imagery and validate heights vs reference (PS) | §12.5, §14.7 | Upload reference DSM → live metrics + error map |
| R10 | Source code + technical documentation (PS) | §5, §19 | Repo + this doc + API / EVAL / DEPLOY docs |
| R11 | Stability across urban / sparse / hilly / forested (PS) | §6.3, §12 | Per-biome table, no failure on any biome |
| R12 | GeoTIFF heights match DEM heights (FAQ C2/C3) | §9.1b | Block-mean residual vs DEM ≤ 0.05 m on every valid cell (automated test) |
| R13 | Works on Cartosat-2S 0.6 m RGB (FAQ C1) | §6.2, §7.4, §8.1 | Model GSD 0.6 m; Cartosat-like test scenes run without failure |
| R14 | No reference data supplied → self-sourced validation (FAQ C4) | §6.3, §12.6–12.7 | Reference pack + cross-DEM report in `EVAL.md` |
| R15 | Imagery never leaves the machine (ISRO data handling) | §13.2, §15 | No outbound network calls during processing (tested with network disabled) |

---

## 2. DESIGN RATIONALE

The straightforward pipeline is: pretrained Depth Anything → one global scale/shift fitted to SRTM → surface plot. It has three failure modes, and each one maps directly to a scoring line.

1. **Domain gap.** Depth models trained on ground-level photos misread nadir geometry (shadows, roofs, tree crowns) and output relative disparity, not metres. → *Fine-tune on GAMUS (LiDAR-derived nDSM) and regress metric height above ground directly.*
2. **Terrain vs object height.** A single nadir image carries little terrain-relief information; a DEM carries a lot. One global affine fit breaks in hills and is ill-conditioned in flat scenes. → *DEM-exact decomposition: low frequencies from the DEM, high frequencies (buildings, trees) from the network in metres. At the DEM grid the result equals the DEM (§9.1b), which is what the organisers score.*
3. **Tile seams and scale drift** on large Cartosat scenes. → *Network output is already metric, so tiles are feather-blended with no per-tile rescaling; calibration is a smooth field over the whole scene.*

What this gives ISRO reviewers that they can check themselves:
- **Guaranteed DEM agreement** at DEM scale, with the residual reported per scene.
- **Independent validation** without Indian LiDAR: fuse with one DEM, evaluate against a different, independently produced DEM (SRTM, Copernicus, CartoDEM, AW3D30) (§12.7).
- **Object-height accuracy** measured against LiDAR on GAMUS held-out tiles and non-urban LiDAR regions (§12).
- **Interactive GCP calibration**: click a point, enter a known elevation, the DSM recalibrates in seconds (no network re-run).
- **Per-pixel uncertainty** from test-time augmentation.
- **Live validation panel**: upload any reference DSM → RMSE / MAE / r, error map, scatter, swipe and profile comparison.
- **Fully offline**, one-click launch, imagery never leaves the machine.

---

## 3. SYSTEM ARCHITECTURE

```mermaid
flowchart TD
    subgraph Client["Browser UI (served locally) — React + Three.js"]
        UI["Upload / Job panel"]
        VIEW["3D Viewer: terrain, drape, walk/fly/orbit"]
        TOOLS["Analysis: probe, slope, profile, viewshed, validation, GCP"]
    end

    subgraph Server["Local server (bundled Python): FastAPI + ONNX Runtime, 127.0.0.1 only"]
        ING["Ingestion: rasterio, CRS/GSD → 0.6 m, nodata"]
        TILE["Tiler: 518 px tiles, overlap, feather"]
        NET["Height network (ONNX fp16) + TTA"]
        REF["Refinement: guided filter, roof regularisation"]
        CAL["Calibration: DEM-exact fusion, GCP, priors"]
        OUT["Writers: COG DSM, DEM-grid DSM, rDSM, uncertainty, GLB, tile pyramid"]
        VAL["Validation engine: metrics, error rasters, cross-DEM report"]
        CACHE["Job store + raw-prediction cache"]
    end

    subgraph Data["Local data (offline)"]
        DEMS["DEM library: SRTM / Copernicus / CartoDEM / AW3D30 / user DEM"]
        W["Model weights (.onnx)"]
        SAMPLES["Bundled demo scenes + reference rasters"]
    end

    UI -->|REST + SSE| ING --> TILE --> NET --> REF --> CAL --> OUT
    DEMS --> CAL
    W --> NET
    OUT -->|tile pyramid + metadata| VIEW
    VIEW --> TOOLS
    TOOLS -->|GCPs / reference raster| CAL
    TOOLS --> VAL
    NET --> CACHE
    CAL --> CACHE
```

An optional Electron wrapper (§15.3) hosts the same UI and server as a desktop window; nothing in the pipeline depends on it.

### 3.1 Data flow (georeferenced case)
1. Read image, transform, CRS; compute GSD in metres (degrees → metres at scene-centre latitude, or `pyproj.Geod`).
2. Resample to the model GSD **0.6 m/px** (matches Cartosat-2S; apparent object size is the main monocular height cue, so GSD must match training). Native 0.55–0.65 m inputs are used as-is.
3. Tile → network (with TTA) → metric **height above local ground (nDSM)** + per-pixel spread.
4. Blend tiles → full-scene raw prediction (cached).
5. Edge refinement and roof regularisation (§8.4–8.5).
6. Load the selected DEM (§9.8), crop to scene bounds, reproject to an image-aligned DEM-resolution grid.
7. DEM-exact fusion (§9.1, §9.1b) + optional GCP correction → absolute DSM.
8. Write COG products on the input grid, plus the DEM-grid product and `report.json` (§11).
9. Build the tile pyramid (float32 height + RGB JPEG) for the viewer.

### 3.2 Data flow (non-georeferenced case: PNG, JPG, or TIFF without CRS)
Steps 1–5 (GSD from user input, else 0.6 m assumed with a visible warning) → rDSM normalised to [0,1] per image (plus an approximate metric hint) → viewer uses relative height with adjustable vertical exaggeration and a persistent "RELATIVE" badge.

---

## 4. TECHNOLOGY STACK (WITH REASONS)

### 4.1 ML / Geospatial (Python 3.11)
| Layer | Choice | Why |
|---|---|---|
| DL framework | PyTorch 2.x (+ AMP/bf16) | Training + existing FRTS CUDA env |
| Backbone | Depth Anything V2 (DINOv2 ViT-S/B encoder + DPT head), via `transformers` or official repo ⚠ (licence: Small is Apache-2.0, larger sizes non-commercial — fine for hackathon, note in docs) | Strong pre-trained geometry priors; patch size 14 → 518 px tiles |
| Fine-tuning | Full fine-tune with layer-wise LR, or LoRA (`peft`) for low VRAM | Adapt to nadir imagery |
| Optional encoder | DINOv3 satellite-pretrained variant ⚠ (check availability/licence) | Remote-sensing pretraining could reduce the domain gap |
| Geo I/O | `rasterio` (bundles GDAL), `pyproj`, `shapely` | Already used in FRTS |
| Raster ops | `numpy`, `scipy.ndimage`, `opencv-python-headless`, `scikit-image` | Filtering, guided filter, resampling |
| Edge refinement | Guided/joint-bilateral filter (`cv2.ximgproc` from opencv-contrib, or own implementation) | Sharp building edges from RGB guidance |
| Inference runtime | ONNX Runtime (`onnxruntime-directml` on Windows for any GPU; `onnxruntime-gpu` for CUDA; CPU fallback) | Small, no PyTorch in shipped app |
| Serving | FastAPI + Uvicorn, SSE for progress | Async, typed, auto docs |
| Job/cache | On-disk job dirs + SQLite (metadata) | Zero external services |
| Datum | `pyproj` with bundled geoid grids (EGM96, EGM2008) ⚠ | Offline vertical-datum conversion |
| Outputs | COG GeoTIFF (rasterio + GDAL COG driver), GLB (`trimesh`), PNG16 | Standard formats |

### 4.2 Frontend
| Layer | Choice | Why |
|---|---|---|
| UI | React 19 + TypeScript + Vite + Tailwind v4 | Reuses existing FRTS HUD |
| 3D | Three.js via `@react-three/fiber` + `drei` | Custom shaders, LOD, pointer-lock |
| State | Zustand | Light, works with R3F |
| Charts | `uPlot` or Recharts (profile, scatter) | Fast, small |
| Delivery | Static build served by the local FastAPI server, opened in the default browser | Accepted as standalone by the organisers (FAQ C9); fewest moving parts |
| Optional desktop shell | Electron + electron-builder (NSIS installer) wrapping the same UI and server | Desktop window and icon; added only after the primary build is green |
| Launcher | Start script picks a free port, starts the bundled server, health-polls `/health`, opens the browser | Simple, robust, works offline |

### 4.3 Dev/Ops
`uv` or `pip-tools` (locked deps), `pytest`, `ruff`, `mypy`, `vitest`, Playwright (viewer smoke tests), GitHub Actions (build portable zip + Docker image), DVC or plain scripts for datasets/weights, Docker (alternative deployment), MkDocs or this Markdown as docs.

---

## 5. REPOSITORY LAYOUT & REUSE MAP FROM FRTS

```
frts-height/
├── README.md                     # benchmark tables, quickstart, screenshots
├── docs/                         # this doc, API.md, EVAL.md, DEPLOY.md
├── ml/
│   ├── data/                     # dataset builders, co-registration, GSD normalisation
│   │   ├── build_gamus.py        # primary set (organiser-recommended), official splits
│   │   ├── build_dfc2019.py      # off-nadir supplement
│   │   ├── build_3dep_naip.py
│   │   ├── build_swisstopo.py
│   │   ├── build_ahn_pdok.py
│   │   └── coregister.py         # sub-pixel shift search between image and LiDAR
│   ├── models/
│   │   ├── height_net.py         # DA-V2 backbone + height head (+ optional seg head)
│   │   └── losses.py             # berHu, gradient, SSI, edge
│   ├── train.py                  # AMP, EMA, checkpointing
│   ├── eval.py                   # per-biome benchmark → JSON/markdown
│   └── export_onnx.py            # fixed 518x518, fp16
├── engine/                       # python package used by the local server
│   ├── ingest.py                 # formats, CRS, GSD, nodata, band handling
│   ├── tiler.py                  # tiles, cosine feather, stitching
│   ├── infer.py                  # ORT session, TTA, variance
│   ├── calibrate.py              # DEM fusion, block-mean projection, GCP, priors, shadow check
│   ├── dem.py                    # DEM library (SRTM/Copernicus/CartoDEM/AW3D30/user), void fill, geoid
│   ├── refine.py                 # guided filter, roof regularisation
│   ├── writers.py                # COG, rDSM, uncertainty, hillshade, GLB, pyramid
│   ├── validate.py               # metrics + error rasters
│   └── viewshed.py               # optional LOS analysis
├── server/
│   ├── main.py                   # FastAPI app
│   ├── jobs.py                   # queue, progress, cancel, cache
│   └── schemas.py                # pydantic models
├── app/                          # React + Three.js (+ optional Electron)
│   ├── src/
│   │   ├── viewer/               # Terrain, ChunkLOD, shaders, controls
│   │   ├── panels/               # Upload, Jobs, Calibration, Validation, Tools
│   │   └── hud/                  # reused FRTS tactical components
│   └── electron/                 # optional desktop wrapper (stretch)
├── samples/                      # demo scenes + reference DSMs (small, licensed)
├── scripts/                      # build_server.ps1, build_zip.ps1, start scripts, fetch_dem.py
└── tests/
```

### 5.1 What to lift from FRTS
| FRTS asset | Reuse in FRTS-Height |
|---|---|
| `preprocessing.py` (rasterio read, NoData handling, degree→km scaling) | `engine/ingest.py`, GSD computation (fix hard-coded Windows paths; use `pathlib`) |
| `region_extraction/subset_creation.py` (bbox crop) | DEM crop by scene bounds |
| Slope math (`np.gradient`) + hazard classes (<15° / 15–30° / >30°) | Slope overlay & stats in the viewer |
| React HUD components (`HazardEstimation`, `TerrainAnalysis`, `SatelliteData`, `SystemTelemetry`) | Side panels; SatelliteData → image metadata (GSD, CRS, sensor) |
| PyInstaller experience (`dist/`) | Local server build |
| `psutil` telemetry | Perf/health panel (GPU/CPU/RAM during inference) |
| A* + cost model | Optional bonus: "safest route over estimated DSM" (not scored; do last) |

### 5.2 What to retire
- `heightmap.json` (nested JSON, normalised 0–1, ~450² after 8× decimation): loses metres and detail. Replace with float32 tile pyramid + COG.
- Plotly `go.Surface` viewer: cannot handle real resolution, textured drape, or first-person navigation.
- `current_tif.txt` pointer / multi-server ports: replace with the job model (§13).

---

## 6. DATA STRATEGY

### 6.1 Training data (image ↔ height pairs)
Goal: RGB at ~0.3–1.0 m GSD (resampled to 0.6 m) paired with LiDAR-derived height above ground, covering all four rubric biomes.

**Primary: GAMUS (organiser-recommended).** Co-registered RGB and **nDSM derived from LiDAR (DSM − DTM)** with pixel-wise labels in six classes (ground, low vegetation, building, water, road, tree). 11,507 tiles of 1024×1024 from five US cities (Oklahoma, Washington D.C., Philadelphia, Jacksonville, New York City); official split 6,304 train / 1,059 val / 4,144 test. Licence CC-BY-4.0 on Hugging Face (`earthflow/GAMUS`, `.h5` files; PyTorch loader in `EarthNets/RSI-MMSegmentation`). ⚠ Confirm per-city GSD from the paper/metadata before resampling to 0.6 m.

What GAMUS gives us: exactly the target quantity (metric nDSM), class labels for the auxiliary head (§7.1) and per-class metrics, and a public test split other researchers use, so our numbers are comparable.

What GAMUS does **not** give us: it is **urban-only, US-only**. The rubric also scores sparse, hilly and forested scenes, and the final test is Indian Cartosat imagery. So we add small, targeted supplements:

| Source | Content | Fills gap | Notes |
|---|---|---|---|
| USGS 3DEP LiDAR + NAIP imagery (1 m) ⚠ | LiDAR DSM/DTM + ortho | **Forest, mountain, desert, farmland** | Build pairs ourselves; main non-urban source |
| swisstopo swissSURFACE3D + SWISSIMAGE ⚠ | DSM/DTM + 10 cm ortho | **Alpine relief, forest** | Open data; resample to 0.6 m |
| IEEE GRSS DFC 2019 (US3D) ⚠ | WorldView-3 RGB, LiDAR above-ground height, labels | **Off-nadir satellite views** | Off-nadir satellite geometry resembles an agile platform like Cartosat-2S |
| AHN4 + PDOK (Netherlands) ⚠ | 0.5 m DSM/DTM + ortho | Flat rural / sparse | Clean, large, open |
| Copernicus GLO-30, SRTM 1″, CartoDEM, AW3D30 ⚠ | 30 m-class DEMs | DEM prior | Used at inference; simulated at training (§6.2.7) |

**No open dense LiDAR exists for most of India** — the docs state this plainly. Indian scenes are evaluated at DEM scale against independent DEMs (§12.7) and qualitatively for object structure, and users can calibrate locally with their own DEM or GCPs.

### 6.2 Pair construction (must-do steps)
1. **Common GSD 0.6 m** (matches Cartosat-2S): area-average when downsampling, bicubic when upsampling. Record native GSD per tile.
2. **Height target: nDSM in metres.** GAMUS already provides it; for other sources compute DSM − DTM; morphological ground estimate only as a fallback (flagged noisier).
3. **Co-registration** for self-built pairs: sub-pixel phase correlation between image-gradient and height-gradient maps per scene; discard tiles with poor correlation.
4. **Temporal filtering:** drop tiles where image edges and height edges disagree (construction, tree growth, season).
5. **Voids & outliers:** mask water and LiDAR voids; clip nDSM to [0, 200 m] (tunable); mask cloud / no-data.
6. **Tiling & split:** 518×518 random crops from GAMUS 1024² tiles; keep the **official GAMUS split**; for supplements **split by geography** (whole regions held out) to avoid spatial leakage.
7. **Simulated DEM prompts (stretch model, §7.5):** downsample DSM to 30 m, add noise, bias and voids imitating SRTM / GLO-30.

### 6.3 Evaluation sets — frozen before training, never tuned on
| Set | Content | Measures | Reference |
|---|---|---|---|
| **E1 Urban (object heights)** | GAMUS official test split | Building / tree height accuracy | LiDAR nDSM |
| **E2 Non-urban (object + terrain)** | Held-out 3DEP / swisstopo regions: sparse, hilly, forested | Stability across the rubric's four biomes | LiDAR DSM |
| **E3 Off-nadir** | Held-out DFC2019 scenes | Robustness to satellite view angle | LiDAR |
| **E4 India, DEM scale (mirrors the official scoring)** | ≥ 8 Indian scenes (e.g. dense city, peri-urban, Western Ghats forest, Himalayan foothills, Deccan plateau, coastal delta, desert, farmland) from openly available 0.5–1 m RGB ⚠ | Absolute DSM vs SRTM / Copernicus, cross-DEM independence | SRTM, Copernicus, CartoDEM, AW3D30 |

E4 imagery sources ⚠ (verify licence and availability): Bhuvan / NRSC open products, Maxar Open Data scenes over South Asia, or any openly licensed Cartosat-like product. If an ISRO sample Cartosat-2S scene is published, it is added to E4 immediately.

### 6.4 Vertical datums & reference reality
- SRTM: orthometric heights, EGM96 geoid. Copernicus GLO-30: EGM2008. CartoDEM and AW3D30: check product documentation ⚠. LiDAR: often NAVD88 or ellipsoidal. Constant offsets between sources are normal.
- The output DSM inherits the **datum of the DEM used for fusion**, written into the file metadata. If the user selects a different target datum, a geoid conversion is applied with `pyproj` (EGM96 ↔ EGM2008 ↔ ellipsoid) ⚠ (bundle the geoid grids for offline use).
- Metrics are reported **raw and bias-removed**, clearly labelled. Raw measures absolute accuracy; bias-removed measures shape.
- SRTM and Copernicus are 30 m **surface** models (they include smoothed canopy and buildings). We treat them as the low-frequency prior, not as bare earth; this is why the fusion in §9.1 subtracts the network's own low-frequency content before adding the DEM.

---


## 7. MODEL DESIGN & TRAINING RECIPE

### 7.1 Architecture
```
RGB (3×518×518, ImageNet-normalised)
   └─ DINOv2 encoder (ViT-S or ViT-B, patch 14) — init from Depth Anything V2
        └─ DPT decoder (multi-scale features from 4 layers)
             ├─ Height head: conv → softplus → ×H_scale  →  h (metres above local ground)
             ├─ (optional) Log-variance head: heteroscedastic uncertainty
             └─ (optional) Segmentation head: GAMUS 6 classes (ground, low veg., building, water, road, tree)   [aux: masks, roof regularisation, per-class metrics]
```
- Input tiles are at **0.6 m GSD** (Cartosat-2S, FAQ C1).
- Output normalised as `h_norm = h / 100 m` (softplus keeps ≥ 0). Predict at full tile resolution.
- Start with **ViT-S** (fast to iterate, ~25 M params), scale to **ViT-B** if time/VRAM allow. Ship whichever wins on the frozen test set within the latency budget.
- Depth Anything outputs affine-invariant *disparity*; for nadir views higher disparity ≈ taller. Replacing the head with direct metric-height regression removes this sign/scale ambiguity.

### 7.2 Losses
```
L = L_berHu(h, h*)                       # metric, robust to outliers
  + λ_g · L_grad(h, h*)                  # multi-scale gradient matching → sharp edges
  + λ_ssi · L_SSI(h, h*)                 # scale-shift invariant term (helps mixed-GSD/datasets)
  + λ_e · L_edge(h, RGB)                 # optional: edge-aware smoothness, off strong image edges
  + λ_nll · L_NLL(h, h*, logσ²)          # only if uncertainty head enabled
  + λ_seg · L_CE(seg)                    # only if aux head enabled
```
Starting weights ⚠: `λ_g=0.5, λ_ssi=0.2, λ_e=0.05, λ_seg=0.1`. berHu threshold `c = 0.2·max|error|` per batch.

### 7.3 Training procedure ⚠ (starting points)
| Item | Value |
|---|---|
| Init | Depth Anything V2 (S or B) pretrained weights |
| Stage 1 | Freeze encoder, train decoder + new head, ~3–5k steps, LR 1e-4 |
| Stage 2 | Unfreeze all; LR encoder 5e-6, decoder/head 5e-5 (10×); AdamW, wd 1e-2; cosine decay; warmup ~500 steps |
| Precision | bf16 AMP; gradient clipping 1.0; EMA of weights (0.999) |
| Batch | 8–16 @ 518² (accumulate if VRAM-limited); LoRA (r=16) if < 12 GB |
| Steps | 20–60k depending on data size; early-stop on frozen **validation** split (separate from test) |
| Data | GAMUS train split (primary) + non-urban and off-nadir supplements (§6.1); 518² random crops from 1024² tiles |
| Sampling | Balance biomes (urban/sparse/hilly/forest ≈ equal), not raw pixel volume — otherwise GAMUS urban tiles dominate |
| Sanity baseline | Any public GAMUS-fine-tuned DA-V2 checkpoint (e.g. TerraHeight-S ⚠ licence) evaluated on our frozen E1 split, to confirm our training is at least on par; not shipped unless licence allows |

### 7.4 Augmentation (aerial-specific)
- Rotate 0/90/180/270 + arbitrary rotation with reflect pad; flips (height is invariant).
- GSD jitter ±20% (scale) — but **keep height labels unchanged** (metres don't scale with resampling).
- Sun/shadow: photometric jitter, brightness/contrast/gamma, mild hue; simulate 8-bit/16-bit sensors; JPEG compression; slight blur/noise.
- **Cartosat-style radiometry:** pan-sharpening artefacts (colour bleeding at edges, slight blur of the colour channels relative to luminance), haze / low contrast, 10–11-bit input stretched to 8-bit, compression artefacts ⚠ (tune against any available Cartosat sample).
- **Off-nadir cues:** keep DFC2019 off-nadir tiles in every epoch so the model sees building facades and displaced roofs.
- Random cutout (small) to avoid over-reliance on single cues.
- Do **not** vertically flip *height* without flipping image (kept consistent by joint transform).

### 7.5 Training-time DEM prompt (stretch goal, "Prompt-DA-style" fusion)
Add a 1-channel low-res DEM branch (upsampled to tile grid, normalised, injected into decoder stages via small conv + add). Train with simulated DEM noise (§6.2.7). At inference: if a DEM exists, feed it; else zeros with a "no-DEM" flag channel. This lets the network learn terrain-conditioned height jointly. Keep the analytic fusion (§9) as the safe default and A/B them in the ablation.

### 7.6 Export
- Export **fixed 518×518** input (avoid dynamic-shape ViT positional-embedding export issues), opset ≥ 17, then fp16 conversion (`onnxconverter-common`) and verify max abs error vs PyTorch < 0.05 m on a validation batch.
- ONNX Runtime providers order: `["CUDAExecutionProvider", "DmlExecutionProvider", "CPUExecutionProvider"]`.
- Record model card: training data, GSD, valid range, licence, known failures.

---

## 8. INFERENCE PIPELINE

### 8.1 Ingestion (`engine/ingest.py`)
- **Formats:** PNG/JPG (no geo) via `cv2`/PIL; TIFF/GeoTIFF via `rasterio`.
- **Bands:** use first 3 as RGB (or read colour interpretation); drop NIR/alpha; if 1-band, replicate to 3 with a warning; scale 16-bit to 8-bit with percentile stretch (2–98%).
- **NoData/alpha:** build validity mask; inpaint/fill for network input, mask outputs.
- **CRS/transform:** keep the original transform; if CRS is geographic (degrees), compute pixel size in metres at scene-center latitude (`111_320·cos φ` m/deg for x, `110_574` m/deg for y — or use `pyproj.Geod` for exactness).
- **Rotated/skewed transforms:** reject or warp to north-up with a warning.
- **GSD policy:** resample to **0.6 m** (model GSD = Cartosat-2S evaluation imagery). Support range: best 0.4–1.0 m; 1–5 m is degraded (vegetation/relief only); > 5 m warn that building heights are unresolvable.
- **Unknown GSD (PNG/JPG/TIFF without CRS):** ask the user (input box), else assume 0.6 m and label the output *relative*.
- **Cartosat specifics ⚠:** 10/11-bit data stored in 16-bit containers → percentile stretch; pan-sharpened RGB expected; the platform is agile, so scenes may be off-nadir — read view angles from metadata when present and record them in `report.json`.
- **Metadata capture:** sun elevation / azimuth and view angles, when present in TIFF tags or a sidecar metadata file, are stored for §9.7.

### 8.2 Tiling & blending
- Tile 518×518, **overlap 128 px**; cosine (Hann-like) 2D window for weights; accumulate `Σ w·pred` and `Σ w`, divide.
- Reflect-pad image borders so edge tiles are full size.
- Memory: stream tiles to a memory-mapped float16 array on disk for large scenes; process rows of tiles; never hold the full-resolution float32 stack for > ~10⁸ pixels.

### 8.3 Test-time augmentation & uncertainty
- 8 dihedral transforms (4 rot × flip) → invert each prediction → mean = final height, **variance = epistemic proxy**. Default TTA = 4 (fast) or 8 (quality) selectable.
- Store `h_mean`, `h_std` in the job cache (float16) so recalibration never re-runs the network.

### 8.4 Edge refinement
Joint/guided filter of `h_mean` with the luminance image as guide (radius ~4–8 px, ε ~1e-3): sharpens building outlines without altering flat areas. Gate by uncertainty so it doesn't hallucinate structure. Keep it optional and report ablation.

### 8.5 Roof regularisation (building masks from the auxiliary head)
Monocular height maps render buildings as soft "melted" blobs, which hurts both building-height RMSE and the walk-on-a-roof experience. For each building instance (connected component of the predicted building mask, split further where height jumps > 2 m):
1. Fit a **flat roof** (robust median) and a **single plane** (RANSAC) to the pixels in the instance; keep the plane only if it lowers the robust residual by > 30 % (pitched roofs), else keep flat.
2. Replace heights inside the instance with the fitted surface; blend over a 1–2 px boundary so walls stay sharp but do not ring.
3. Skip instances that are tiny (< 20 m²), highly uncertain (TTA std above threshold) or where the fit is poor; trees and low vegetation are never regularised.

Reported as its own ablation row (A5b); switched off automatically if it does not help on the frozen test set.

---

## 9. SCALE CALIBRATION MODULE (THE MATH)

Inputs: `h(x)` metric-ish height above local ground from the network (Regime A), or relative depth `d(x)` from a pretrained-only model (Regime B, baseline/fallback); DEM `z_dem` (30 m); optional GCPs.

### 9.1 DEM-consistent decomposition (default for fine-tuned model)
Because the DEM is a smooth surface and `LP(·)` denotes low-pass at the DEM scale:
```
DSM(x) = DEM_up(x) − LP(h)(x) + h(x)  =  DEM_up(x) + [ h(x) − LP(h)(x) ]
```
- Low frequencies of the final DSM equal the DEM (so hills are right to DEM accuracy).
- High frequencies (buildings, trees, structures) come from the network in metres.
- Implementation of `LP`: area-downsample `h` to the DEM grid (ratio = 50 for 0.6 m → 30 m), then bicubic upsample (fast, avoids a 60-px Gaussian).
- Mask water/voids in the DEM (fall back to network-only `DSM = ground_est + h` there, where `ground_est` = smoothed DEM).

### 9.1b DEM-exact guarantee (block-mean projection)
The organisers require GeoTIFF heights to match DEM heights (FAQ C3) and score against SRTM / Copernicus (C2). The low-pass/high-pass decomposition above makes this true approximately; this step makes it **exact** and testable.

1. Reproject the selected DEM onto an **image-aligned grid** whose cell size is an integer multiple `k` of the working pixel (k = 50 for 0.6 m → 30 m), using bilinear resampling. Pad the image to a multiple of `k`.
2. Iterate: compute the area-mean of the DSM in every `k×k` block; compute the residual `DEM − block_mean`; add the residual back as a **smooth bicubic field** (so no block edges appear); repeat until every block is within tolerance (typically 2–3 iterations after the §9.1 fusion, capped at 20).
3. Log per scene: max and RMS block residual, and fail the automated check (R12) if any valid block differs by > 0.05 m.

Result: aggregated to the DEM grid, the DSM equals the chosen DEM; everything finer than one DEM cell is the network's metric structure. Code in Appendix I.

### 9.2 Metric correction from GCPs / scene stats
The DEM cannot fix the *scale* of `h` (its high-frequency part averages to ~0 at DEM scale). Sources of scale:
1. **The network itself** (trained in metres at fixed GSD) — default.
2. **GCPs** (§9.4) — fit `h' = s·h + o(x)` on the residual at GCP locations.
3. **Scene-level statistics** (fallback for out-of-distribution scenes): compare distribution of `h` (e.g. 95th/99th percentile over "tall" pixels) against class-typical heights from the aux segmentation head (buildings ~ 6–30 m in urban, trees ~ 10–35 m) and shrink `s` toward 1 with a robust prior. Report as "prior-based, low confidence".

### 9.3 Regime B — relative depth + DEM affine (baseline / ablation / fallback)
Global robust affine on DEM grid: `z ≈ a·d + b` with Huber IRLS and ridge toward a prior `(a₀, b₀)`. **Local** version: windows of ~32×32 DEM cells, stride 16; in each window solve the same problem with ridge toward the global `(a_g, b_g)`. **Confidence gating** — if DEM std in the window is below `τ` (flat area, e.g. 1.5 m) or R² low, the local solution collapses to the global one (shrinkage weight → ∞). Smooth the `(a, b)` fields (Gaussian / bilateral), upsample to full res. This is the "ill-conditioned in flat scenes" fix.

Tile consistency for Regime B: unknown per-tile `(a_t, b_t)` minimising overlap disagreement, `Σ_{t,u} ‖a_t d_t + b_t − a_u d_u − b_u‖²` over shared pixels, plus a weak anchor to the DEM fit; solve as one sparse least-squares problem. (Regime A tiles are already metric → just feather blend.)

### 9.4 GCP handling
- Input: `[(lon/lat or pixel x,y, elevation_m), …]` (CSV or clicked in viewer).
- 0 GCP: no correction. 1 GCP: constant offset `o`. 2–3: `s` and `o` (robust). ≥ 4: `s`, `o` + smooth residual field via thin-plate spline / RBF (or kriging) on GCP residuals, with a length-scale limit so it can't wildly extrapolate; damp far from GCPs.
- Always show GCP residuals and leave-one-out cross-validation error in the UI so the user sees whether the correction is trustworthy.

### 9.5 Code skeletons
```python
import numpy as np
from scipy.ndimage import gaussian_filter, zoom
import cv2

def robust_affine(d, z, w=None, iters=6, k=1.345, ridge=(0.0, 0.0), prior=(1.0, 0.0)):
    """Huber-IRLS fit z ≈ a*d + b with ridge shrinkage toward `prior`."""
    d, z = d.ravel(), z.ravel()
    m = np.isfinite(d) & np.isfinite(z)
    d, z = d[m], z[m]
    w0 = np.ones_like(d) if w is None else w.ravel()[m]
    a, b = prior
    for _ in range(iters):
        r = a * d + b - z
        s = 1.4826 * np.median(np.abs(r - np.median(r))) + 1e-6
        u = np.abs(r) / (k * s)
        W = w0 * np.where(u <= 1, 1.0, 1.0 / u)
        A = np.array([[np.sum(W*d*d) + ridge[0], np.sum(W*d)],
                      [np.sum(W*d),              np.sum(W) + ridge[1]]])
        y = np.array([np.sum(W*d*z) + ridge[0]*prior[0],
                      np.sum(W*z)   + ridge[1]*prior[1]])
        a, b = np.linalg.solve(A, y)
    return float(a), float(b)

def lowpass_dem_scale(h, ratio):
    """Area-downsample to DEM grid then bicubic-upsample back (ratio = DEM_px / image_px)."""
    H, W = h.shape
    h_lr = cv2.resize(h, (max(1, int(W / ratio)), max(1, int(H / ratio))), interpolation=cv2.INTER_AREA)
    return cv2.resize(h_lr, (W, H), interpolation=cv2.INTER_CUBIC)

def dem_consistent_fusion(h, dem_up, dem_valid, ratio):
    lp = lowpass_dem_scale(h, ratio)
    dsm = dem_up + (h - lp)
    ground_fallback = gaussian_filter(dem_up, 5)          # where DEM invalid
    dsm[~dem_valid] = ground_fallback[~dem_valid] + h[~dem_valid]
    return dsm

def local_affine_field(d_lr, z_lr, win=32, stride=16, tau=1.5, lam=50.0):
    a_g, b_g = robust_affine(d_lr, z_lr)
    H, W = d_lr.shape
    ny, nx = (H - win) // stride + 1, (W - win) // stride + 1
    A = np.full((ny, nx), a_g); B = np.full((ny, nx), b_g)
    for i in range(ny):
        for j in range(nx):
            sl = (slice(i*stride, i*stride+win), slice(j*stride, j*stride+win))
            zz = z_lr[sl]
            if np.nanstd(zz) < tau:                      # flat → keep global
                continue
            A[i, j], B[i, j] = robust_affine(d_lr[sl], zz, ridge=(lam, lam), prior=(a_g, b_g))
    A = gaussian_filter(A, 1.5); B = gaussian_filter(B, 1.5)
    return A, B                                          # upsample to full res with cv2.resize(…, INTER_CUBIC)
```

### 9.6 Semantic priors (optional aux head)
Use predicted ground/building/tree/water masks to (a) mask water (force flat), (b) flag implausible heights (e.g. "ground" pixels with h > 3 m → clamp/shrink), (c) compute per-class metrics, (d) drive the statistical scale prior in §9.2.3. Keep as *soft* constraints; log every clamp.

### 9.7 Shadow-geometry check (stretch; needs sun elevation)
If the product metadata provides sun elevation θ (or the user enters it), an isolated building on flat ground casting a shadow of ground length `L` along the sun azimuth has height `h ≈ L · tan θ` (nadir approximation; off-nadir viewing changes the visible shadow length ⚠). We measure `L` only where it is reliable (clear shadow, flat ground, compact building, low uncertainty) and use the median ratio `h_shadow / h_network` over such buildings as an **independent scale check**: shown in `report.json` and the UI, and used as a weak prior only in the fallback regime (§9.2.3). Never applied silently.

### 9.8 DEM source selection & datum
- Supported: **SRTM 1″ (EGM96)**, **Copernicus GLO-30 (EGM2008)**, **CartoDEM (ISRO, via Bhuvan)** ⚠, **ALOS AW3D30** ⚠, or any GeoTIFF DEM the user supplies.
- Default: the DEM the organisers name for scoring (SRTM unless clarified otherwise — §0.1); the user can switch in the DEM Manager.
- Voids (common in SRTM over steep terrain and water) are filled from the next available DEM, then from smoothed network ground; filled cells are flagged in the output mask.
- The output DSM carries the DEM's vertical datum in its metadata; optional conversion to another geoid or the ellipsoid with bundled `pyproj` grids.

---

## 10. NON-GEOREFERENCED PATH (rDSM)

- Applies to PNG, JPG and TIFF files without a CRS.
- Same network + tiling + TTA + refinement; **no DEM, no CRS**.
- Output: `rdsm.png` (16-bit, min-max normalised per image using robust 1–99 percentile), `rdsm.tif` (float32, *no* CRS; tags `RELATIVE=1`, `NORMALISATION=p1_p99`), `uncertainty.png`.
- If user supplied GSD, also store `height_m_hint.tif` (network's metric output) flagged "approximate — no external scale check".
- Viewer: uses relative height with a **vertical exaggeration slider** and shows a persistent "RELATIVE — heights not metric" badge.
- Evaluation for rDSM (when reference exists): **scale-and-shift-invariant** metrics — fit per-image affine to the reference, then report AbsRel, RMSE, δ₁ (`max(ŷ/y, y/ŷ) < 1.25` on positive normalised heights), and Pearson/Spearman correlation. Do not compare raw RMSE for rDSM.

---

## 11. OUTPUT FORMATS & GEOSPATIAL CORRECTNESS

| Artefact | Format | Notes |
|---|---|---|
| `dsm.tif` | COG, float32, LZW/DEFLATE + predictor 3, nodata = -9999 | CRS + transform **copied from input**; units metres; band description "DSM (m, vertical datum per DEM source)" |
| `dsm_demgrid.tif` | COG float32 | DSM aggregated (block mean) to the fusion DEM's grid — directly comparable with SRTM / Copernicus (§0.1, §12.6) |
| `dsm_uncertainty.tif` | COG float32 | TTA std (m), same grid |
| `ndsm.tif` | COG float32 | Height above ground (network output) |
| `rdsm.png/.tif` | see §10 | non-geo |
| `hillshade.tif` | 8-bit | Multi-directional hillshade for QA/2D map |
| `terrain.glb` | glTF binary | Decimated mesh + texture (for external viewers); optional |
| `tiles/` | height float32 `.bin` + RGB `.jpg` pyramid | Feeds the viewer |
| `report.json` | metrics, params, DEM source + datum, block-mean residual (R12), GCP residuals, shadow check, view/sun angles, provenance | Reproducibility |

Correctness checks (automated): output grid == input grid (or documented resample); `rasterio` reopen → same CRS/transform; no NaN outside nodata mask; height range plausible; datum + DEM source recorded in metadata tags; **block-mean residual vs DEM ≤ 0.05 m** (R12).

---

## 12. VALIDATION PROTOCOL & METRICS

### 12.1 Metrics (computed on valid mask, metres)
| Metric | Definition | Why |
|---|---|---|
| RMSE | `sqrt(mean((ŷ−y)²))` | Required by rubric |
| MAE | `mean(|ŷ−y|)` | Required by rubric |
| Pearson r | corr(ŷ, y) | Required ("correlation") |
| Bias (ME) | `mean(ŷ−y)` | Reveals datum/scale offset |
| ubRMSE | RMSE after removing bias | Shape accuracy independent of datum |
| NMAD | `1.4826·median(|e − median(e)|)` | Robust to outliers |
| δ₁ | fraction with `|e| < 1 m` (also 2 m, 5 m) | Interpretable thresholds |
| Building-height RMSE | On pixels where `y > 3 m` | Aggregate RMSE hides object errors |
| Ground RMSE | On pixels where `y ≤ 1 m` | Terrain fidelity |
| Edge F1 | Height-edge detection vs reference | Boundary sharpness |
| Slope error | RMSE of slope (°) from ŷ vs y | Matters for the slope analysis feature |
| Runtime | s / km² and peak RAM | Deployability |

```python
def metrics(pred, ref, mask):
    e = (pred - ref)[mask]; r = ref[mask]; p = pred[mask]
    rmse = float(np.sqrt(np.mean(e**2))); mae = float(np.mean(np.abs(e)))
    bias = float(np.mean(e)); ub = float(np.sqrt(np.mean((e-bias)**2)))
    nmad = float(1.4826*np.median(np.abs(e-np.median(e))))
    r_ = float(np.corrcoef(p, r)[0,1])
    d1 = float(np.mean(np.abs(e) < 1)); d2 = float(np.mean(np.abs(e) < 2))
    return dict(rmse=rmse, mae=mae, bias=bias, ubrmse=ub, nmad=nmad, pearson=r_, d1m=d1, d2m=d2, n=int(mask.sum()))
```

### 12.2 Reporting layout (put in README)
Rows = biome (Urban / Sparse / Hilly / Forested / All); columns = RMSE, MAE, r, ubRMSE, NMAD, Building RMSE, Ground RMSE, runtime. Two tables: **raw** and **bias-removed**, for E1–E3 against LiDAR. A third table for E4 (India) against SRTM / Copernicus at both grids (§12.6), and the cross-DEM matrix (§12.7). Add per-scene rows in an appendix so nothing is hidden.

### 12.3 Ablation table (the credibility asset)
| Config | Change | Purpose |
|---|---|---|
| A0 | Pretrained DA-V2 (no fine-tune) + global affine to DEM | Naive baseline |
| A1 | A0 + local gated affine | Shows local calibration value |
| A2 | Fine-tuned metric height net, no DEM (network only) | Domain adaptation gain |
| A3 | A2 + DEM-consistent fusion | Terrain correctness gain |
| A3b | A3 + block-mean projection (§9.1b) | DEM-exactness at no accuracy cost |
| A4 | A3b + TTA×8 | Variance/accuracy gain |
| A5 | A4 + guided-filter refinement | Edge gain |
| A5b | A5 + roof regularisation (§8.5) | Building-height and visual gain |
| A6 | A5b + GCP correction (1, 3, 5 GCPs) | Calibration path |
| A7 (stretch) | DEM-prompted network | Learned fusion |

Report every row per biome. If a row doesn't help, say so and drop it — honesty is worth more than a padded table.

### 12.4 Statistical hygiene
Frozen test regions, seeds logged, bootstrap 95% CI (resample tiles, not pixels), no test-set tuning, save raw predictions so anyone can recompute.

### 12.5 In-app validation (Requirement R9)
Inputs: reference raster (GeoTIFF DSM/DEM, or CSV of point elevations). Steps: reproject/resample reference to DSM grid → optional datum bias removal toggle → compute metrics → return error raster + scatter sample + profile data. UI details in §14.7.

### 12.6 Evaluation-mirroring protocol (what the organisers will compute)
For every E4 scene (India) and every E2 scene (LiDAR available), compute metrics against SRTM and against Copernicus in two ways, and report both:
- **DEM grid:** aggregate our DSM to the reference DEM grid by block mean → RMSE / MAE / r. With the same DEM used for fusion this is a *consistency* check (≈ 0 by §9.1b) and is labelled as such, not as accuracy.
- **Native grid:** bilinear-upsample the reference DEM to 0.6 m → RMSE / MAE / r. We also report the **detail energy** `RMS(h − LP(h))`, which explains why any DSM with real buildings and trees differs from a 30 m surface at native resolution.

Where LiDAR exists (E2, E3), the native-grid comparison against **LiDAR DSM** is the true absolute-accuracy number, and it is the headline figure in the README.

### 12.7 Cross-DEM independence test (answers "it's just SRTM")
Fuse with DEM A, evaluate against an independently produced DEM B, for all pairs of {SRTM (C-band radar), Copernicus (X-band radar), CartoDEM (optical stereo), AW3D30 (optical stereo)} available for the scene.
- The **noise floor** is `RMSE(DEM A vs DEM B)` at the DEM grid — how much two professional DEMs disagree.
- Pass criterion: our `RMSE(DSM_A vs DEM B)` at the DEM grid stays within a small margin of that floor, i.e. the fusion adds no error at DEM scale.
- This test shows we do not damage DEM-scale accuracy; improvement *below* 30 m is shown separately against LiDAR (E1–E3). Both claims are kept distinct in every table.

---

## 13. BACKEND API SPECIFICATION (FastAPI, `http://127.0.0.1:<random_port>`)

Base path `/api/v1`. All long work is a **job**; the UI never blocks.

| Method & Path | Body / Params | Response |
|---|---|---|
| `GET /health` | – | `{status, model, providers:["DmlExecutionProvider",…], version}` |
| `GET /system` | – | CPU/RAM/GPU usage (reuses FRTS psutil idea) |
| `POST /jobs` | multipart: `image`, optional `dem`, `gcps` (JSON/CSV), `options` JSON `{tta:4|8, gsd_m, mode:"auto|abs|rel", refine:bool, roofs:bool, model:"s|b", dem_source:"srtm|copernicus|cartodem|aw3d30|user", datum:"dem|egm96|egm2008|ellipsoid"}` | `{job_id}` |
| `GET /jobs/{id}` | – | `{state: queued|running|done|failed|cancelled, stage, progress, warnings[], meta}` |
| `GET /jobs/{id}/events` | SSE | progress stream (stage names: ingest, tile, infer, calibrate, refine, write, pyramid) |
| `DELETE /jobs/{id}` | – | cancel |
| `GET /jobs/{id}/meta` | – | bounds, CRS, GSD, min/max height, mode (abs/rel), datum, DEM source, model card |
| `GET /jobs/{id}/tiles/{layer}/{z}/{x}/{y}` | `layer ∈ {height, rgb, uncertainty, slope}` | binary float32 tile / JPEG |
| `POST /jobs/{id}/gcps` | `[{x,y,z}|{lon,lat,z}]` | Recalibrates from cached raw prediction (seconds), returns `{residuals, loo_rmse, version}`; viewer refreshes tiles |
| `POST /jobs/{id}/validate` | multipart `reference` + `{remove_bias:bool}` | `{metrics, scatter_sample, error_tiles_url, profile_api}` |
| `GET /jobs/{id}/profile` | `x1,y1,x2,y2,n` | sampled DSM (+ reference/err) along a line |
| `GET /jobs/{id}/viewshed` | `x,y,eye_h,radius` | visibility raster (bitmask tile) |
| `GET /jobs/{id}/download/{artifact}` | `dsm.tif, dsm_demgrid.tif, rdsm.tif, uncertainty.tif, hillshade.tif, terrain.glb, report.json` | file |
| `GET /dems` | – | available DEM sources, coverage, datum |
| `GET /samples` | – | bundled demo scenes list |

### 13.1 Job skeleton
```python
# server/main.py
from fastapi import FastAPI, UploadFile, File, Form, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
app = FastAPI(title="FRTS-Height")
app.add_middleware(CORSMiddleware, allow_origins=["http://127.0.0.1", "http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])

@app.post("/api/v1/jobs")
async def create_job(image: UploadFile = File(...), dem: UploadFile | None = File(None),
                     gcps: str | None = Form(None), options: str = Form("{}")):
    job = jobs.create(image, dem, gcps, options)      # writes to job dir, validates, returns Job
    jobs.submit(job)                                   # thread/process worker; one GPU job at a time
    return {"job_id": job.id}
```
Design notes: one worker process for GPU; queue others; cancel via flag checked between tiles; all stages write progress to SQLite + SSE; failures return actionable messages ("CRS missing → produced rDSM instead").

### 13.2 Robustness rules
- Validate file magic bytes, max size, max pixels (configurable; tile-stream beyond).
- Graceful degradation: no DEM found → network-only DSM (label "no external scale check"); GPU error → CPU retry; OOM → smaller tile batch.
- Deterministic outputs (seed, fixed TTA order); `report.json` contains all parameters.
- Binds to 127.0.0.1 only, random port passed to the UI (no exposed service); **no outbound network calls** during processing (R15).

---

## 14. VISUALIZATION PLATFORM

### 14.1 Goals mapped to rubric
| Rubric item | Design decision |
|---|---|
| Projection accuracy | Height and RGB share **one grid & UV set** → drape is registered by construction |
| Visual fidelity | Per-pixel normals from height texture, PBR-ish lighting, shadows, anisotropic texture filtering, no faceting |
| Navigability | Pointer-lock walk/fly, orbit, click-teleport, minimap, speed control |
| Interface intuitiveness | Guided upload → progress → auto-fly-in; tooltips; keyboard cheat-sheet overlay |
| Software stability | Chunked LOD, memory budget, context-loss recovery, error boundaries |
| Standalone deployment | One-click offline local web app; optional Electron wrapper (§15) |

### 14.2 Data delivery to the viewer
- The server builds a **tile pyramid** (e.g., 256×256 samples per tile, quadtree levels 0…N): `height` as float32 (`.bin`, optionally zstd) and `rgb` as JPEG q≈90, plus optional `uncertainty`.
- Viewer streams tiles by camera distance (LOD) with an LRU cache and a hard memory budget (e.g., 1–1.5 GB GPU-side; watch `renderer.info.memory`).
- Metadata gives metre-per-sample spacing so all tool readouts are in real units (georeferenced) or "relative units" (rDSM).

### 14.3 Terrain rendering (GPU-displaced grid)
- Each chunk = a flat grid mesh (e.g., 129×129 vertices at LOD0, halves per LOD) displaced in the **vertex shader** from a float height texture.
- Float32 R-channel textures (`RedFormat`, `FloatType`), `NearestFilter`; do manual bilinear with 4 `texelFetch` (linear filtering of float32 needs an extension; avoid dependence).
- **Crack prevention** between LODs: vertical skirts or edge-vertex snapping to the coarser neighbour.
- **Normals**: compute in the fragment shader from height texture central differences (metres-aware), not from the low-res mesh → smooth lighting even at coarse LOD.
- **Texture**: RGB tile texture with mipmaps + max anisotropy; sRGB colour space.
- **Steep-wall stretching** (drape of nadir imagery onto near-vertical faces): darken by slope (`smoothstep(60°,85°)`), optionally blend a procedural facade tint; clamp UV derivatives. Document this as a known nadir-imagery limit.
- **Lighting**: directional sun (user-adjustable azimuth/elevation), hemispheric ambient, cheap shadow-map or horizon-based ambient occlusion, fog/atmosphere for depth.

```glsl
// vertex (simplified)
uniform sampler2D uHeight; uniform vec2 uTexSize; uniform float uZScale, uSpacing;
attribute vec2 uvGrid;                       // 0..1 across chunk
varying vec2 vUv; varying float vH;
float bilinear(vec2 uv){
  vec2 p = uv*(uTexSize-1.0); ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  float a = texelFetch(uHeight, i, 0).r;               float b = texelFetch(uHeight, i+ivec2(1,0), 0).r;
  float c = texelFetch(uHeight, i+ivec2(0,1), 0).r;    float d = texelFetch(uHeight, i+ivec2(1,1), 0).r;
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
void main(){
  vUv = uvGrid; vH = bilinear(uvGrid) * uZScale;
  vec3 pos = position; pos.y = vH;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos,1.0);
}
// fragment: normal from finite differences on uHeight (dx = uSpacing), slope = degrees(acos(n.y)),
// then mix(rgb, slopeRamp(slope), uSlopeOverlay). Ramp thresholds = FRTS hazard classes (15°, 30°).
```

### 14.4 Picking & measurement (important gotcha)
GPU-displaced vertices are **not** in the CPU mesh, so `THREE.Raycaster` won't hit the true surface. Keep a CPU copy of the coarse-enough heightfield (per active chunk) and **ray-march** it (fixed step in metres, then bisection) for clicks, probes, walking, and viewshed. This is also what makes walk-mode terrain-following exact.

### 14.5 Navigation modes
| Mode | Controls | Details |
|---|---|---|
| **Walk** (first-person) | WASD, mouse-look (PointerLock), Shift sprint, Space jump, C crouch | Eye height 1.7 m above sampled surface, smoothed (critically damped); optional max climbable slope; on buildings you walk on roofs (DSM) |
| **Fly** | WASD + Q/E vertical, wheel = speed | Speed auto-scales with altitude AGL |
| **Orbit** | drag/rotate/zoom/pan | Around cursor-picked point |
| **Teleport** | Double-click terrain / minimap click | Smooth fly-to with easing |
| **Bookmarks / tour** | Save viewpoints; "Auto-tour" spline path | Good for demo video |

Also: minimap with camera frustum, compass, scale bar, coordinate/altitude HUD (lat/lon or pixel coords, height in m), FPS + memory in a debug toggle.

### 14.6 Analysis tools
1. **Height probe:** click → DSM height, ground height (DEM), object height (nDSM), uncertainty ± value.
2. **Two-point measure:** horizontal distance, Δheight, slope %, and bearing.
3. **Slope overlay:** colour by degrees; thresholds 15° / 30° (from FRTS `HazardEstimation`); legend + area % per class.
4. **Elevation profile:** draw a line → chart of DSM (and reference/DEM if loaded), with hover synced to a 3D marker.
5. **Contours & hillshade toggles.**
6. **Viewshed / line-of-sight:** from observer point with eye height & radius; shaded visible area (CPU ray-march or GPU horizon algorithm); ties into the defense angle.
7. **Vertical exaggeration** slider (essential for rDSM).
8. **Building-height readout:** hover on a roof → height above surrounding ground (from nDSM).
9. **Uncertainty overlay:** blend or side-by-side.

### 14.7 Validation & calibration panels
**Validation panel**
- Drop a reference DSM/DEM (or point CSV) → run `/validate`.
- Show: metrics table (raw & bias-removed), scatter/density plot (pred vs reference with y=x), histogram of errors, per-class stats.
- **Error heatmap** draped on terrain (diverging colormap, ±5 m default, adjustable).
- **Swipe compare** (estimate vs reference) with a draggable divider; **profile compare** in the profile chart.
- Export `validation_report.json` + PNG figures.

**GCP calibration panel**
- Click terrain → prompts for known elevation (or import CSV) → `POST /gcps` → viewer hot-reloads tiles.
- Table with residuals, leave-one-out RMSE, enable/disable each GCP.
- Before/after toggle for instant visual effect.

### 14.8 UI/UX flow
1. **Landing:** drag-and-drop image (PNG/JPG/TIF) or pick a bundled sample; optional "Add DEM" and "Add GCPs" chips.
2. **Detection card:** shows detected georeferencing (CRS, GSD, bounds) or "No geo metadata → relative mode"; user can enter GSD.
3. **Progress:** staged progress bar with ETA + preview thumbnail of the DSM as it forms.
4. **Auto fly-in:** camera flies to a default oblique view.
5. **Workspace:** left = layers & tools, right = inspector/validation, bottom = profile, top = HUD (reuse FRTS tactical styling; add a "light" theme toggle for readability).
6. **Export:** DSM COG, rDSM, GLB, report.

Accessibility/UX polish: keyboard shortcuts (`?` overlay), tooltips, undo for measurements, persistent settings, clear error toasts, WebGL-unsupported fallback message, and never a blank screen (skeleton states).

### 14.9 Performance targets ⚠ (set, then measure on judge-like hardware)
- ≥ 30 FPS at 1080p on an integrated/mid GPU for scenes ~10⁷–10⁸ px total (LOD-dependent).
- Initial scene visible < 5 s after processing completes (coarse LODs first).
- GPU memory budget enforced by LRU eviction; no unbounded growth over a 30-min session (test).
- WebGL context loss handler: rebuild from cached tiles.

---

## 15. PACKAGING & STANDALONE DEPLOYMENT

"Standalone deployment" is an explicit scoring item. The organisers accept either a locally hosted web app or a desktop executable (FAQ C9). We ship the **local web app as the primary deliverable** because it has fewer failure points, and add a desktop wrapper only when the primary build is green on a clean machine. Running `npm run dev` plus `python app.py` in separate terminals does not count as either.

### 15.1 Primary target: one-click offline local web app
- A single folder (portable `.zip`) containing: the bundled Python server (PyInstaller one-folder build), the pre-built React app (static files served by FastAPI), ONNX weights, geoid grids, sample scenes and a starter DEM library.
- `Start-FRTS-Height.bat` (Windows) / `start.sh` (Linux): picks a free port, starts the server bound to **127.0.0.1**, waits for `/health`, opens the default browser. Closing the console window stops everything.
- Runs with **no internet, no Python / Node / CUDA installed**, on GPU (DirectML/CUDA) or CPU.
- **Docker alternative:** `docker run -p 8000:8000 frts-height` serving the same app, for evaluators who prefer containers.

### 15.2 Build chain
1. **Server:** `pyinstaller` in one-folder mode (faster start, fewer antivirus false positives than one-file) bundling `server/`, `engine/`, models, data.
   - `rasterio` / GDAL / PROJ: bundle `gdal_data` and `proj_data`; at startup set `GDAL_DATA` and `PROJ_DATA` under `sys._MEIPASS`; use `--collect-all rasterio`. This is the most common packaging failure for geospatial Python — spike it in week 1 and test on a clean VM every week.
   - `onnxruntime-directml` for broad Windows GPU support with CPU fallback; CUDA variant only for known NVIDIA targets. PyTorch is **not** shipped (training only).
2. **Frontend:** `vite build` → static assets served by FastAPI (`StaticFiles`), no dev server.
3. **Launcher script:** port selection, health-poll with timeout and a readable error log if startup fails, clean shutdown.
4. **CI:** GitHub Actions builds the zip and the Docker image on every tagged release; smoke test runs the Playwright suite (§16) against the built artefact.

### 15.3 Optional desktop wrapper (stretch, only after 15.1 is green)
Electron + electron-builder (NSIS installer) spawning the same server and loading the same UI. Adds a desktop icon and window; no pipeline change. Unsigned installers trigger a SmartScreen warning — document the click-through.

### 15.4 Offline data & DEM library
- Bundled: sample scenes with reference rasters, and starter DEM tiles for the sample areas.
- **DEM Manager** UI: point to a local folder of DEM tiles (SRTM / Copernicus / CartoDEM / AW3D30 naming handled), or drag-drop any GeoTIFF DEM; pick which one is used for fusion (§9.8).
- A documented one-line script pre-downloads DEM tiles for a bounding box when internet is available.

### 15.5 Data handling
No telemetry, no analytics, no cloud APIs, no model downloads at runtime. The server listens only on 127.0.0.1. Uploaded imagery and all products stay in a local job folder the user can delete from the UI. This matters for sensitive imagery and is tested (network disabled during the full clean-machine run).

### 15.6 Size & startup budget ⚠
- Portable build < ~1.5 GB (ViT-S fp16 is small; ViT-B optional "full" build).
- Cold start to usable UI < 10 s; model warm-up shown as a loading state.
- Model files hash-checked at startup.

### 15.7 Clean-machine acceptance checklist
- [ ] Fresh Windows 10/11 VM and a fresh Ubuntu VM, no dev tools, **network disabled**: unzip → start → open sample → fly around.
- [ ] PNG / JPG / TIFF-without-CRS → rDSM path works.
- [ ] Cartosat-like GeoTIFF + DEM → DSM, DEM-grid DSM, validation panel works; R12 check passes.
- [ ] No GPU → CPU fallback completes (slower, no crash).
- [ ] 8 GB RAM machine completes a large GeoTIFF via tile streaming.
- [ ] Closing the app leaves no orphan processes.

---


## 16. TESTING, QA & STABILITY

| Area | Tests |
|---|---|
| Ingestion | Fixture files: PNG, JPG, 1-band TIFF, 4-band TIFF, 16-bit TIFF, geographic-CRS TIFF, UTM TIFF, rotated transform, nodata borders, huge dimensions |
| Geometry | Round-trip: write DSM → reopen → CRS/transform equal; GSD calc within 0.1% vs pyproj Geod |
| Tiler | Blend of constant image is constant; seam continuity test (max |Δ| across seams < ε) |
| Calibration | Synthetic: known `a,b` recovered; flat-DEM scene → falls back to global (no blow-up); outlier GCP rejected; LOO error computed |
| Model | Regression test on 3 golden tiles: metrics within tolerance; ONNX vs PyTorch diff bound |
| API | Job lifecycle, cancel, SSE ordering, corrupt upload, oversize upload, concurrent jobs |
| Viewer | Playwright smoke: load sample, walk 10 s, probe, measure, toggle slope, validate, GCP add; screenshot diffs |
| Soak | 30-min flythrough: memory flat, no context loss crash |
| DEM consistency | Block-mean residual ≤ 0.05 m on synthetic and real scenes; void fill; geoid conversion round-trip |
| Isolation | Full pipeline with network disabled; no outbound connections (socket monitor) |
| Cross-hardware | Integrated GPU laptop, discrete GPU, CPU-only |

Stability rules: every worker stage wrapped with typed errors; every UI panel behind an error boundary; log files rotate; a one-click "Copy diagnostics" button (versions, GPU, providers, last 200 log lines).

---

## 17. RISKS & MITIGATIONS

| Risk | Impact | Mitigation |
|---|---|---|
| Judges' comparison grid / DEM / datum differs from our assumption | Unexpected RMSE | Ask on FAQ issue (§0.1); ship native + DEM-grid products; user-selectable DEM and datum; report both grids |
| "The absolute DSM is just SRTM" critique | Credibility | At 30 m it equals the DEM *by requirement* (C3); value added is sub-30 m structure, measured vs LiDAR (E1–E3); cross-DEM test shows no added error at DEM scale (§12.7) |
| GAMUS is urban and US-only | Weak on forest / hills / India | Supplements for non-urban biomes (§6.1); DEM fusion carries terrain; per-biome reporting; uncertainty overlay; GCP path |
| Cartosat radiometry differs from training imagery | Accuracy drop on final test | Train at 0.6 m; pan-sharpening / haze / bit-depth augmentation (§7.4); percentile stretch at ingest; test on Cartosat-like scenes early |
| Off-nadir view: roofs displaced from footprints | Misplaced heights, "leaning" buildings | Off-nadir training data (DFC2019); documented limit; roof regularisation keeps roofs flat where they appear in the image |
| Fine-tuning time / compute short | Weaker accuracy | Staged: A0 baseline first; ViT-S; LoRA; keep A0/A1 selectable in the app as fallback |
| DEM missing offline | No terrain prior | Bundled DEM library + DEM Manager; network-only fallback with a clear "no external height check" label |
| Datum mismatch | Constant bias | Datum written to metadata; geoid conversion; GCP offset; raw + bias-removed metrics |
| Flat scenes → ill-conditioned calibration | Wild scale | Metric network does not depend on DEM variance; gated local fits (§9.3) only in fallback regime |
| Tile seams | Visible artefacts | Metric output + feathered blending; automated seam test |
| Steep-wall texture stretch (nadir imagery on vertical faces) | Fidelity complaints | Slope-based shading, documented as a physical limit of single nadir imagery |
| Packaging breaks (GDAL / PyInstaller) | Not standalone | Week-1 spike, weekly clean-VM test; Docker fallback |
| Judge machine GPU variance | Crash / slow | DirectML + CPU fallback, LOD, memory budget, WebGL context-loss recovery |
| Licences | Complaints / disqualification | Third-party notice file; DA-V2 Small (Apache-2.0) is the shipped default; GAMUS CC-BY-4.0 attribution; supplement licences recorded |
| Overclaiming accuracy | Credibility | Only measured numbers with 95 % CIs; limitations section in README |
| Scope creep | Core unfinished | MVP / should / stretch tiers (§18); stretch work only after the MVP gate |

---


## 18. WORK PLAN (TEAM OF 6, SCOPE TIERS)

### 18.1 Roles
| Member | Owns |
|---|---|
| M1 — ML data | GAMUS + supplement loaders, co-registration, GSD normalisation, frozen test sets |
| M2 — ML model | Fine-tuning, losses, augmentation, ONNX export, model card |
| M3 — Calibration & evaluation | DEM fusion, block-mean projection, GCP, DEM library, metrics, cross-DEM report, ablations |
| M4 — Backend & packaging | Ingestion, tiler, API, jobs, writers, launcher, Docker, clean-VM tests |
| M5 — 3D engine | Chunked terrain, shaders, LOD, navigation modes, picking, performance |
| M6 — UX, validation UI, docs & demo | Upload flow, panels, validation/GCP UI, README, EVAL/DEPLOY docs, round-1 deck, demo video |

### 18.2 Scope tiers (build in this order; do not start a tier until the previous gate is green)
| Tier | Contents |
|---|---|
| **MVP (must)** | PNG/JPG/TIFF/GeoTIFF ingest; fine-tuned ViT-S (A0 as fallback); DEM-exact fusion with block-mean check; COG outputs; web viewer with drape, orbit / fly / walk, probe, slope overlay, profile; validation panel; one-click offline launch |
| **Should** | TTA uncertainty; GCP calibration; roof regularisation; cross-DEM report; DEM Manager; minimap, bookmarks, auto-tour; Docker image |
| **Stretch** | Electron installer; ViT-B; DEM-prompted network (§7.5); viewshed; shadow-geometry check; A* route over DSM |

### 18.3 Phases
| Phase | ML (M1, M2) | Calibration & eval (M3) | Backend (M4) | 3D + UX (M5, M6) | Gate |
|---|---|---|---|---|---|
| **0. Spike** | Load GAMUS; run pretrained DA-V2 on 5 tiles | Fusion on one Indian scene with Copernicus | rasterio I/O, FastAPI, PyInstaller + GDAL spike | Displaced plane from float array; round-1 deck | Round-1 deck with one real preliminary result |
| **1. Vertical slice** | A0 baseline numbers on E1 | Block-mean projection + test | `/jobs`, tiler, COG writer | Chunked terrain + drape + orbit | Upload GeoTIFF → 3D end-to-end |
| **2. Eval harness** | Freeze E1–E4 | Metrics, per-biome tables, cross-DEM matrix | `/validate`, error rasters | Validation panel v1 | First per-biome table exists |
| **3. Core accuracy** | Fine-tune ViT-S on GAMUS + supplements; ONNX | A2/A3 ablations | ORT integration, TTA | Walk / fly, probe, slope, profile | Fine-tuned model beats A0 on E1 and E2 |
| **4. Calibration & UX** | Cartosat-style augmentation round | GCP, DEM library, datum handling | `/gcps`, non-geo path, GLB | GCP panel, uncertainty overlay, minimap | MVP + should tier complete |
| **5. Hardening** | Retrain / ViT-B if time | Final numbers with CIs | Launcher, Docker, CPU fallback, logs | LOD / memory, context loss, polish | Clean-machine checklist (§15.7) green |
| **6. Submission** | Model card | EVAL.md | DEPLOY.md, API.md | Demo video, screenshots | §19.2 checklist green |

Cadence: a working end-to-end build at the end of every phase; feature freeze at ~80 % of available time; the last 20 % is testing, documentation and the demo.

---


## 19. ROUND-1 SUBMISSION, DEMO SCRIPT, CHECKLIST, ANTICIPATED QUESTIONS

### 19.0 Round-1 deck (idea submission)
The organisers asked for problem understanding, implementation idea, proposed architecture, and **one slide** of preliminary work (FAQ C11). Use the official SIH idea-submission template ⚠ (slide titles and count as the template defines); map content as follows:

| Slide | Content (drawn from this document) |
|---|---|
| Title | PS 26175 DepthWizard, team name, one-line promise: "Calibrated metric DSMs from a single Cartosat image, explorable in 3D, fully offline." |
| Problem understanding | Relative depth vs metric height; domain gap; terrain vs object height; the FAQ constraints we designed for (0.6 m Cartosat-2S, scoring vs SRTM/Copernicus, no reference data) |
| Proposed solution | Fine-tuned DA-V2 metric-height network + DEM-exact fusion (one diagram of low-frequency DEM + high-frequency network); rDSM path for non-geo inputs |
| Architecture | The §3 flowchart, simplified to 6 boxes |
| Technical approach | Stack table (§4) condensed; validation plan (E1–E4, cross-DEM); visualization features |
| Feasibility & risks | Top 5 risks from §17 with mitigations; offline deployment; team roles |
| Impact | Low-cost 3D from existing single-view archives; disaster response, urban planning, terrain analysis; offline handling of sensitive imagery; CartoDEM support |
| Preliminary work (one slide) | A real result: pretrained vs fine-tuned height on a GAMUS test tile (measured numbers), an Indian scene fused with Copernicus, and a Three.js screenshot. No projected or unmeasured numbers. |
| References | GAMUS, Depth Anything V2, DEM sources, FAQ link |

### 19.1 Demo flow (≈ 5 min, finals)
1. **(30 s)** Problem and approach in one sentence each.
2. **(45 s)** Non-geo PNG → rDSM → 3D in seconds, "RELATIVE" badge visible.
3. **(90 s)** Cartosat-like GeoTIFF of an Indian city: absolute DSM → walk onto a roof, probe height, two-point measure, slope overlay, profile.
4. **(60 s)** Hilly / forested scene: naive global fit vs our fusion, side by side; show the block-mean check passing.
5. **(45 s)** Validation: drop a reference DSM → metrics, error heatmap, swipe; show the cross-DEM table.
6. **(30 s)** GCP click-to-calibrate → error drops live; uncertainty overlay.
7. **(20 s)** Clean machine, network off: unzip → start → running.

### 19.2 Submission checklist
- [ ] Source code (tagged release), build scripts, lockfiles
- [ ] Technical documentation: this document, `API.md`, `DEPLOY.md`, `EVAL.md`
- [ ] Portable offline zip + Docker image (+ installer if built)
- [ ] Model weights, model card, third-party licence notice (incl. GAMUS CC-BY-4.0 attribution)
- [ ] Per-biome benchmark tables (raw + bias-removed, 95 % CIs), ablation table, cross-DEM matrix
- [ ] Frozen test-set description and split lists
- [ ] Sample data + reference rasters for reproduction
- [ ] Demo video (walkthrough + clean-machine start)
- [ ] Known limitations section (single-view limits, off-nadir lean, GSD range, datum caveats, wall stretching)

### 19.3 Mapping to evaluation criteria
| Criterion (weight) | Evidence we show |
|---|---|
| DSM accuracy & validation (50 %) | Block-mean agreement with SRTM/Copernicus; per-biome RMSE / MAE / r vs LiDAR; cross-DEM independence; ablations; error maps; uncertainty; live validation panel |
| Rendering quality (part of 50 %) | Shared-grid drape, per-pixel lighting, LOD stability, screenshots |
| User experience (part of 50 %) | Guided upload, walk / fly / orbit, tools, keyboard help, clear errors |
| Stability & deployment (part of 50 %) | Clean-machine offline run, CPU fallback, soak test, Docker |

### 19.4 Anticipated reviewer questions (prepared answers)
| Question | Answer |
|---|---|
| "Isn't your absolute DSM just SRTM?" | At the DEM's 30 m scale it agrees with the DEM by design, because the organisers require GeoTIFF heights to match DEM heights. Everything below 30 m (buildings, trees, embankments) comes from the network and is validated against LiDAR on E1–E3. The cross-DEM test shows we add no error at DEM scale. |
| "Trained on US cities — will it work on Indian Cartosat imagery?" | GSD matched to 0.6 m, Cartosat-style augmentation, non-urban supplements, terrain carried by the DEM, per-pixel uncertainty shown, GCP calibration available. We report India results at DEM scale and state honestly that no open Indian LiDAR exists for object-level validation. |
| "How do you measure accuracy without Indian LiDAR?" | Object heights: LiDAR test sets (E1–E3). Absolute heights over India: independent DEM comparisons (E4, §12.7), using the same references the organisers use. |
| "Which vertical datum is the output in?" | The datum of the fusion DEM, written into the file; conversion via bundled geoid grids. |
| "What if there's no DEM for the area?" | Bundled library + any user DEM; otherwise network-only output clearly labelled as without external height check; GCPs can still anchor it. |
| "Off-nadir images?" | Off-nadir satellite data in training; building lean is a documented physical limit of single-view imagery. |
| "Why not stereo?" | The problem is single-view by definition; the pipeline accepts any single image, including archives where no stereo partner exists. |
| "Does our imagery leave the machine?" | No. Local server on 127.0.0.1, no network calls, tested with network disabled. |
| "How long per scene?" | Measured s/km² on CPU and GPU reported in `EVAL.md` (§12.1). |
| "Licences?" | Shipped model is DA-V2 Small (Apache-2.0) fine-tuned by us; GAMUS CC-BY-4.0 attributed; all third-party licences listed. |

---


## 20. APPENDICES

### A. Height-net skeleton (PyTorch)
```python
import torch, torch.nn as nn, torch.nn.functional as F
from transformers import AutoModelForDepthEstimation   # ⚠ or official Depth-Anything-V2 repo

class HeightNet(nn.Module):
    def __init__(self, ckpt="depth-anything/Depth-Anything-V2-Small-hf", h_scale=100.0):
        super().__init__()
        self.base = AutoModelForDepthEstimation.from_pretrained(ckpt)
        self.h_scale = h_scale
        self.refine = nn.Sequential(nn.Conv2d(1, 32, 3, padding=1), nn.GELU(), nn.Conv2d(32, 1, 3, padding=1))

    def forward(self, x):                       # x: B×3×518×518 (normalised)
        d = self.base(pixel_values=x).predicted_depth.unsqueeze(1)          # B×1×H'×W'
        d = F.interpolate(d, size=x.shape[-2:], mode="bilinear", align_corners=False)
        h_norm = F.softplus(self.refine(d))      # normalised height ≥ 0 (h / h_scale)
        return h_norm * self.h_scale             # metres above local ground
```
*(Skeleton only — in practice replace the tiny `refine` with a proper decoder head/fine-tune the DPT head; keep the normalised output `h_norm = h / h_scale` internally and multiply on output.)*

### B. Loss sketches
```python
def berhu(pred, tgt, mask):
    e = (pred - tgt).abs()[mask]; c = 0.2 * e.max().clamp(min=1e-3)
    return torch.where(e <= c, e, (e**2 + c**2) / (2*c)).mean()

def grad_loss(pred, tgt, mask, scales=4):
    loss = 0
    for s in range(scales):
        k = 2**s
        p, t, m = pred[..., ::k, ::k], tgt[..., ::k, ::k], mask[..., ::k, ::k]
        dx = (p[..., :, 1:] - p[..., :, :-1]) - (t[..., :, 1:] - t[..., :, :-1])
        dy = (p[..., 1:, :] - p[..., :-1, :]) - (t[..., 1:, :] - t[..., :-1, :])
        loss = loss + dx.abs().mean() + dy.abs().mean()
    return loss / scales
```

### C. Tiling / feather blend
```python
def hann2d(n):
    w = np.hanning(n).astype(np.float32); w = np.maximum(w, 1e-3)
    return np.outer(w, w)

def stitch(preds, coords, H, W, tile=518):
    acc = np.zeros((H, W), np.float32); wsum = np.zeros((H, W), np.float32); win = hann2d(tile)
    for p, (y, x) in zip(preds, coords):
        acc[y:y+tile, x:x+tile] += p * win; wsum[y:y+tile, x:x+tile] += win
    return acc / np.maximum(wsum, 1e-6)
```

### D. Walk-mode terrain following (viewer)
```ts
// per frame: sample surface under camera (bilinear on CPU heightfield), damp toward eye height
const ground = sampleHeight(cam.position.x, cam.position.z);
const target = ground + (crouch ? 1.0 : 1.7);
cam.position.y += (target - cam.position.y) * (1 - Math.exp(-12 * dt));
// slope limiter: reject horizontal step if (Δground/Δxz) > tan(maxClimbDeg)
```

### E. Ray-march pick (viewer)
```ts
function pickTerrain(origin: Vec3, dir: Vec3, maxDist = 1e5, step = 2) {
  let t = 0, prev = origin.y - sampleHeight(origin.x, origin.z);
  while (t < maxDist) {
    t += step; const p = origin.clone().addScaledVector(dir, t);
    const dh = p.y - sampleHeight(p.x, p.z);
    if (dh <= 0) { /* bisect between t-step and t */ return refine(origin, dir, t - step, t); }
    step = Math.max(1, Math.min(50, dh * 0.5));       // adaptive step
  }
  return null;
}
```

### F. Environment (starting pins ⚠ — verify against your working env)
```
python 3.11
numpy, scipy, opencv-python-headless, scikit-image
rasterio (wheels bundle GDAL), pyproj, shapely, trimesh
torch (training only), transformers, peft
onnx, onnxruntime-directml (or -gpu), onnxconverter-common
fastapi, uvicorn[standard], pydantic v2, sse-starlette, python-multipart
pyinstaller (local server build)
node 20+, vite, react 19, typescript, tailwind 4, three, @react-three/fiber, @react-three/drei, zustand, uplot
playwright (tests); electron, electron-builder (optional desktop wrapper)
```

### G. Glossary
- **DSM** digital surface model (includes buildings/vegetation); **DEM/DTM** bare-earth model; **nDSM** DSM − DTM (height above ground).
- **rDSM** relative DSM, unitless/normalised. **GSD** ground sample distance (m/px). **GCP** ground control point.
- **COG** Cloud-Optimized GeoTIFF. **TTA** test-time augmentation. **LOD** level of detail.
- **Cartosat-2S** ISRO high-resolution optical satellite; final evaluation imagery (0.6 m). **CartoDEM** ISRO's 30 m-class DEM from Cartosat-1 stereo.
- **berHu** reverse Huber loss. **NMAD** normalised median absolute deviation. **ubRMSE** unbiased RMSE.

### H. References / things to verify before citing ⚠
- Organiser repository `IMG-PROCESS-SAC/SIH-DepthWizard-2026`: README and FAQ (issue #1) — re-check before each submission.
- GAMUS: Xiong et al., "GAMUS: A Geometry-aware Multi-modal Semantic Segmentation Benchmark for Remote Sensing Data", arXiv:2305.14914; Hugging Face `earthflow/GAMUS` (CC-BY-4.0) — confirm GSD per city.
- Cartosat-2S sensor characteristics (GSD, bit depth, pan-sharpening, off-nadir capability) from ISRO/NRSC product documentation.
- CartoDEM (Bhuvan) and ALOS AW3D30 access terms and vertical datum.
- Depth Anything V2 (model sizes, licences per size), Prompt Depth Anything (low-res LiDAR prompting), DINOv2/DINOv3 (incl. satellite-pretrained weights availability).
- IEEE GRSS DFC 2019 / 2023 data terms; ISPRS Potsdam/Vaihingen terms; USGS 3DEP + NAIP access; swisstopo open-data terms; AHN4/PDOK; Copernicus GLO-30 access and vertical datum; SRTM datum; Cartosat/Bhuvan access.
- ONNX Runtime DirectML provider support for your exact ops (DPT + ViT) — test early.
- Guided filter implementation (opencv-contrib `ximgproc`) or own implementation to avoid the contrib dependency.

### I. DEM-exact block-mean projection & shadow height (sketches)
```python
import numpy as np, cv2

def enforce_dem_block_means(dsm, dem_k, valid_k, k, max_iters=20, tol=0.05):
    """dsm: H×W at working GSD (H, W multiples of k).
    dem_k: (H/k)×(W/k) DEM already reprojected onto the image-aligned k-pixel grid.
    Adds a smooth correction until every valid k×k block mean equals the DEM cell (±tol m)."""
    H, W = dsm.shape
    for it in range(max_iters + 1):
        block_mean = dsm.reshape(H // k, k, W // k, k).mean(axis=(1, 3))
        resid = np.where(valid_k, dem_k - block_mean, 0.0).astype(np.float32)
        if np.abs(resid[valid_k]).max() <= tol or it == max_iters:
            break
        dsm = dsm + cv2.resize(resid, (W, H), interpolation=cv2.INTER_CUBIC)
    report = dict(iterations=it, max_abs=float(np.abs(resid[valid_k]).max()),
                  rms=float(np.sqrt(np.mean(resid[valid_k] ** 2))))
    report["pass"] = report["max_abs"] <= tol
    return dsm, report

def shadow_height(shadow_len_m, sun_elev_deg):
    """Nadir, flat-ground approximation: h = L * tan(sun elevation)."""
    return shadow_len_m * np.tan(np.radians(sun_elev_deg))
```
Note: bicubic upsampling of the residual does not preserve block means exactly in one pass, which is why the loop iterates and the final residual is measured and reported rather than assumed. In our synthetic tests (1000² px, k = 50) a realistic smooth DEM converged to ≤ 0.05 m in 2 iterations; a deliberately adversarial random-noise DEM needed 11.

---
*End of document.*
