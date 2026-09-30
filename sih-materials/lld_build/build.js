const pptxgen = require("pptxgenjs");
const path = require("path");

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 — same as the SIH template
const s = pres.addSlide();
s.background = { color: "FFFFFF" };

const T = (f) => path.join(__dirname, "thumbs", f + ".png");
const FONT = "Arial";
const NAVY = "1F2F3D", MUTED = "4A5B6C";
const C = {
  lane: "F3F8FD", laneLine: "BFD6EE",
  white: ["FFFFFF", "C9D9EA"], purple: ["F1ECFC", "B9A6E8"], green: ["EAF7EE", "86CB9C"],
  blue: ["EAF3FD", "9CC3EE"], orange: ["FFF3E6", "F2B46B"],
  aBlue: "2F7FD8", aGreen: "1E8E3E", aOrange: "EE8A1F", aPurple: "8B3FD9",
};
// font sizes (pt)
const F = { title: 14, lane: 10.5, laneSub: 8.5, card: 9, sub: 8, inTitle: 8.5, inSub: 7.5, label: 7.5, tag: 7.5 };

// ---------- helpers ----------
function box(x, y, w, h, [fill, line], opts = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: opts.r ?? 0.06,
    fill: { color: fill }, line: { color: line, width: opts.lw ?? 0.9, dashType: opts.dash },
  });
}
function text(t, x, y, w, h, o = {}) {
  s.addText(t, {
    x, y, w, h, isTextBox: true, margin: 0, fontFace: FONT, fontSize: o.size ?? F.sub,
    color: o.color ?? NAVY, bold: !!o.bold, italic: !!o.italic, align: o.align ?? "left",
    valign: o.valign ?? "top", fit: "none", lineSpacingMultiple: 0.95,
  });
}
function img(f, x, y, w, h) {
  s.addImage({ path: T(f), x, y, w, h, sizing: { type: "cover", w, h } });
}
// one straight segment; arrowhead at (x2,y2) if arrow
function seg(x1, y1, x2, y2, color, o = {}) {
  s.addShape(pres.shapes.LINE, {
    x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
    flipH: x2 < x1, flipV: y2 < y1,
    line: { color, width: o.w ?? 1.6, dashType: o.dash, endArrowType: o.arrow ? "triangle" : undefined },
  });
}
// polyline through points; arrowhead on the last point
function path_(pts, color, o = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], color, { ...o, arrow: i === pts.length - 2 });
  }
}
// card with title, sub-label and thumbnail below
function card(x, y, w, h, col, title, sub, thumb, o = {}) {
  box(x, y, w, h, col);
  text(title, x + 0.07, y + 0.06, w - 0.12, 0.22, { size: F.card, bold: true });
  text(sub, x + 0.07, y + 0.3, w - 0.12, o.subH ?? 0.4, { size: F.sub, color: MUTED });
  const top = o.thumbTop ?? 0.72;
  const ty = y + top;
  const th = h - top - (o.tag ? 0.32 : 0.07);
  if (Array.isArray(thumb)) {
    const tw = (w - 0.19) / 2;
    img(thumb[0], x + 0.07, ty, tw, th);
    img(thumb[1], x + 0.12 + tw, ty, tw, th);
  } else if (thumb) img(thumb, x + 0.07, ty, w - 0.14, th);
  if (o.tag) {
    box(x + 0.1, y + h - 0.28, w - 0.2, 0.21, o.tagCol, { r: 0.08, lw: 0.6 });
    text(o.tag, x + 0.1, y + h - 0.28, w - 0.2, 0.21, { size: F.tag, bold: true, align: "center", valign: "middle" });
  }
}
// input card: thumb on the left, text on the right
function inCard(y, h, title, sub, thumb) {
  const x = 0.35, w = 1.5;
  box(x, y, w, h, C.white);
  img(thumb, x + 0.05, y + 0.05, 0.32, h - 0.1);
  text(title, x + 0.42, y + 0.04, w - 0.45, 0.2, { size: F.inTitle, bold: true });
  text(sub, x + 0.42, y + 0.23, w - 0.45, h - 0.25, { size: F.inSub, color: MUTED });
}

// ---------- frame & header ----------
box(0.25, 1.2, 12.83, 5.12, ["FFFFFF", "8FB3DA"], { dash: "dash", r: 0.03, lw: 0.8 });
text("INPUTS", 0.35, 1.26, 1.4, 0.32, { size: 11, bold: true, valign: "middle" });
text("TERRAVUE — System Architecture (LLD)", 2.0, 1.26, 6, 0.32, { size: F.title, bold: true, valign: "middle" });
box(8.35, 1.28, 4.65, 0.29, ["EAF3FD", "9CC3EE"], { r: 0.5, lw: 0.7 });
text("100% OFFLINE  ·  Local machine (127.0.0.1)  ·  Imagery never leaves the system",
  8.35, 1.28, 4.65, 0.29, { size: 8, bold: true, align: "center", valign: "middle" });

// ---------- lanes ----------
box(2.0, 1.65, 11.0, 2.17, [C.lane, C.laneLine], { r: 0.03 });
text([{ text: "PROCESSING ENGINE", options: { bold: true, fontSize: F.lane } },
      { text: "  ·  Local Server (FastAPI + ONNX Runtime)", options: { fontSize: F.laneSub, color: MUTED } }],
  2.1, 1.68, 6.5, 0.26, { valign: "middle" });
box(2.0, 4.12, 11.0, 2.15, [C.lane, C.laneLine], { r: 0.03 });
text([{ text: "INTERACTIVE 3D PLATFORM", options: { bold: true, fontSize: F.lane } },
      { text: "  ·  Browser (React + Three.js / WebGL)", options: { fontSize: F.laneSub, color: MUTED } }],
  2.1, 4.15, 5.0, 0.26, { valign: "middle" });

// ---------- inputs ----------
inCard(1.65, 1.1, "Satellite Image", "PNG / JPG / TIFF / GeoTIFF", "sat");
inCard(2.82, 0.58, "DEM Library", "SRTM · Copernicus · CartoDEM · AW3D30", "dem");
inCard(3.46, 0.44, "GCPs (optional)", "Ground Control Points", "gcp");
inCard(4.45, 0.8, "Reference DSM", "for validation", "ref");
inCard(5.35, 0.85, "GeoJSON", "Overlays: incidents · infrastructure (optional)", "geo");

// ---------- top lane cards ----------
const TY = 1.97, TH = 1.48, MID = TY + TH / 2; // 2.71
card(2.1, TY, 1.5, TH, C.white, "A. Ingest & Geo-Check", "CRS · GSD → 0.6 m · 16‑bit stretch", "a");
card(3.74, TY, 1.0, TH, C.white, "B. Tiling", "518 px · overlap · feather blend", "b");
card(4.88, TY, 1.6, TH, C.purple, "C. AI Height Estimation", "Depth Anything V2 (fine‑tuned) · TTA ×8", "c",
  { tag: "Height (m) + Uncertainty", tagCol: ["FFFFFF", "B9A6E8"] });
card(6.62, TY, 1.15, TH, C.white, "D. Refinement", "Edge filter · Roof regularisation", "d");

// E. decision diamond
const DX = 7.91, DW = 1.0, DY = 2.26, DH = 0.9, DC = DX + DW / 2;
s.addShape(pres.shapes.DIAMOND, { x: DX, y: DY, w: DW, h: DH, fill: { color: "EAF3FD" }, line: { color: C.aBlue, width: 1.2 } });
text("E. Geo-\nreferenced?", DX, DY, DW, DH, { size: 8, bold: true, align: "center", valign: "middle" });

// rDSM (upper) and DEM-Exact Fusion (lower)
const RX = 9.05, RW = 2.15;
box(RX, 1.97, RW, 0.65, C.orange);
text("Relative DSM (rDSM)", RX + 0.08, 2.02, RW - 0.12, 0.22, { size: F.card, bold: true });
text("normalised · RELATIVE badge", RX + 0.08, 2.3, RW - 0.12, 0.2, { size: F.sub, color: MUTED });
box(RX, 2.72, RW, 0.73, C.green);
text("DEM-Exact Fusion + GCP", RX + 0.08, 2.76, RW - 0.12, 0.22, { size: F.card, bold: true });
text("DSM = DEM↑ + [ h − LowPass(h) ]", RX + 0.08, 2.99, RW - 0.12, 0.18, { size: F.sub, color: MUTED });
box(RX + 0.08, 3.21, 1.6, 0.2, ["FFFFFF", "86CB9C"], { r: 0.08, lw: 0.6 });
text("Absolute DSM (metres)", RX + 0.08, 3.21, 1.6, 0.2, { size: F.tag, bold: true, align: "center", valign: "middle", color: "1E6B34" });

const FX = 11.34, FW = 1.52;
card(FX, TY, FW, TH, C.white, "F. Output Writers", "DSM COG · DEM-grid DSM · Uncertainty · GLB · Tile pyramid", "f",
  { subH: 0.52, thumbTop: 0.84 });

// ---------- bottom lane cards (flow runs right → left: G → H → I → J) ----------
const BY = 4.45, BH = 1.5, BW = 2.535, BM = BY + BH / 2;
const JX = 2.1, IX = 4.855, HX = 7.61, GX = 10.365;
card(GX, BY, BW, BH, C.blue, "G. 3D Terrain Engine", "GPU mesh · LOD · texture drape", "g");
card(HX, BY, BW, BH, C.blue, "H. Navigation", "Walk · Fly · Orbit · Teleport", "h");
card(IX, BY, BW, BH, C.blue, "I. Analysis Tools", "Height probe · Slope 15°/30° · Profile · Viewshed · Overlays", "i");
card(JX, BY, BW, BH, C.blue, "J. Validation Lab", "RMSE · MAE · r · Error heatmap", ["j1", "j2"]);

// ---------- arrows (18) ----------
const B = C.aBlue;
seg(1.85, 2.2, 2.1, 2.2, B, { arrow: true });                     // 1 Satellite → A
seg(3.6, MID, 3.74, MID, B, { arrow: true });                     // 2 A → B
seg(4.74, MID, 4.88, MID, B, { arrow: true });                    // 3 B → C
seg(6.48, MID, 6.62, MID, B, { arrow: true });                    // 4 C → D
seg(7.77, MID, DX, MID, B, { arrow: true });                      // 5 D → E
path_([[DC, DY + DH], [DC, 3.3], [RX, 3.3]], C.aGreen);           // 6 E → Fusion (YES)
text("YES", DC + 0.06, 3.31, 0.5, 0.15, { size: F.label, bold: true, color: C.aGreen });
path_([[DC, DY], [DC, 2.12], [RX, 2.12]], C.aOrange);             // 7 E → rDSM (NO)
text("NO", DC + 0.06, 1.96, 0.5, 0.15, { size: F.label, bold: true, color: C.aOrange });
// 8 DEM joins the GCP bus (no arrowhead at the junction)
seg(1.85, 3.11, 1.93, 3.11, C.aGreen);
seg(1.93, 3.11, 1.93, 3.68, C.aGreen);
path_([[1.85, 3.68], [9.4, 3.68], [9.4, 3.45]], C.aGreen);        // 9 GCP + DEM bus → Fusion
text("DEM + GCPs → calibration", 4.95, 3.49, 2.2, 0.15, { size: F.label, italic: true, color: C.aGreen });
seg(RX + RW, 3.08, FX, 3.08, B, { arrow: true });                 // 10 Fusion → F
seg(RX + RW, 2.3, FX, 2.3, B, { arrow: true });                   // 11 rDSM → F
seg(12.2, TY + TH, 12.2, BY, B, { arrow: true, w: 2.6 });         // 12 F → G
text("Tile pyramid\nREST + SSE", 12.26, 3.84, 0.78, 0.28, { size: F.label, bold: true, color: B });
seg(GX, BM, HX + BW, BM, B, { arrow: true });                     // 13 G → H
seg(HX, BM, IX + BW, BM, B, { arrow: true });                     // 14 H → I
seg(IX, BM, JX + BW, BM, B, { arrow: true });                     // 15 I → J
path_([[1.85, 5.77], [1.93, 5.77], [1.93, 6.12], [6.1, 6.12], [6.1, BY + BH]], B); // 16 GeoJSON → I
seg(1.85, 4.85, JX, 4.85, B, { arrow: true });                    // 17 Reference DSM → J
path_([[7.25, BY], [7.25, 3.98], [10.7, 3.98], [10.7, 3.45]], C.aPurple, { dash: "dash", w: 1.5 }); // 18 feedback
text("Click-to-calibrate GCP (seconds, no re-run)", 7.35, 3.84, 3.3, 0.14, { size: F.label, bold: true, italic: true, color: C.aPurple });

// ---------- legend ----------
const L = [["AI / ML", C.purple], ["Geo calibration", C.green], ["3D visualisation", C.blue], ["Relative branch", C.orange]];
let lx = 7.45;
for (const [label, col] of L) {
  box(lx, 4.2, 0.15, 0.13, col, { r: 0.1, lw: 0.6 });
  text(label, lx + 0.19, 4.17, 1.1, 0.19, { size: F.label, color: MUTED, valign: "middle" });
  lx += 0.19 + label.length * 0.05 + 0.12;
}
seg(lx, 4.265, lx + 0.25, 4.265, C.aPurple, { dash: "dash", w: 1.2, arrow: true });
text("Feedback", lx + 0.3, 4.17, 0.6, 0.19, { size: F.label, color: MUTED, valign: "middle" });

pres.writeFile({ fileName: path.join(__dirname, "..", "TERRAVUE_LLD_Diagram_v2.pptx") }).then(f => console.log("wrote", f));
