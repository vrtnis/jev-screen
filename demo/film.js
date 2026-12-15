/* Jev’s Screen. A deterministic 28-second rendering of the saved experiment. */
const canvas = document.querySelector("canvas#movie"),
  cx = canvas.getContext("2d", { alpha: false });
const W = 1080,
  BG = "#090a11",
  fg = "#faf7f3",
  ash = "#bcbccb",
  low = "#86899c",
  dim = "#343542",
  pink = "#ff548d",
  mint = "#85f2d0",
  mintDark = "#12332f",
  charcoal = "#12131f";
const timecodes = [0, 5, 10, 14, 18, 22, 28];
const duration = timecodes.at(-1);
const clamp = (x) => Math.min(1, Math.max(0, x)),
  lerp = (a, b, u) => a + (b - a) * u;
const smooth = (v) => {
    let t = clamp(v);
    return t * t * (3 - 2 * t);
  },
  ease = (v) => 1 - (1 - clamp(v)) ** 3;
const progress = (t, a, b) => smooth((t - a) / (b - a));
const number = (n) => n.toLocaleString("en-US");
const col = (i) => [186, 422, 658, 894][i];
const labels = "ABCD";
const corners = (x, y, w, h, r = 0) => {
  cx.beginPath();
  cx.roundRect(x, y, w, h, r);
};
function rect(x, y, w, h, fill, r = 0) {
  cx.fillStyle = fill;
  corners(x, y, w, h, r);
  cx.fill();
}
function outline(x, y, w, h, c, l = 2, r = 0) {
  cx.strokeStyle = c;
  cx.lineWidth = l;
  corners(x, y, w, h, r);
  cx.stroke();
}
function line(x, y, X, Y, c, w = 2) {
  cx.beginPath();
  cx.moveTo(x, y);
  cx.lineTo(X, Y);
  cx.lineWidth = w;
  cx.strokeStyle = c;
  cx.stroke();
}
function dot(x, y, r, c) {
  cx.fillStyle = c;
  cx.beginPath();
  cx.arc(x, y, r, 0, Math.PI * 2);
  cx.fill();
}
function ring(x, y, r, c, w = 2) {
  cx.strokeStyle = c;
  cx.lineWidth = w;
  cx.beginPath();
  cx.arc(x, y, r, 0, Math.PI * 2);
  cx.stroke();
}
function alpha(a, draw) {
  if (a <= 0) return;
  cx.save();
  cx.globalAlpha *= clamp(a);
  draw();
  cx.restore();
}
function text(s, x, y, sz, fill = fg, style = "bold", align = "left", tracking = 0, max = 990) {
  let family =
    style == "mono"
      ? 'Consolas,"Courier New",monospace'
      : style == "serif"
        ? "Georgia,serif"
        : "Arial,Helvetica,sans-serif";
  cx.font = (style == "bold" ? "bold " : style == "serif" ? "italic " : "") + sz + "px " + family;
  cx.textAlign = align;
  cx.textBaseline = "middle";
  cx.letterSpacing = tracking + "px";
  cx.fillStyle = fill;
  cx.fillText(s, x, y, max);
}
function tag(s, x, y, c = ash, align = "left", size = 28) {
  text(s, x, y, size, c, "mono", align, 1.1);
}
function reticle(x, y, w, h, col, len = 23, thick = 4) {
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const p = x + w * a * 0.5,
        q = y + h * b * 0.5;
      cx.strokeStyle = col;
      cx.lineWidth = thick;
      cx.beginPath();
      cx.moveTo(p - a * len, q);
      cx.lineTo(p, q);
      cx.lineTo(p, q - b * len);
      cx.stroke();
    }
}
function mole(x, y, color) {
  const p = [
    [0, 0],
    [18, -11],
    [35, -1],
    [35, 20],
    [18, 30],
    [0, 20],
    [52, -12],
    [18, -31],
  ];
  for (let i = 0; i < 6; i++)
    line(x + p[i][0], y + p[i][1], x + p[(i + 1) % 6][0], y + p[(i + 1) % 6][1], color, 3.4);
  for (let [i, j] of [
    [2, 6],
    [1, 7],
  ])
    line(x + p[i][0], y + p[i][1], x + p[j][0], y + p[j][1], color, 3);
  p.forEach(([a, b], i) => dot(x + a, y + b, i > 5 ? 5.2 : 4, color));
}
function tick(x, y, c = mint, size = 1) {
  cx.save();
  cx.translate(x, y);
  cx.scale(size, size);
  cx.lineCap = "round";
  cx.lineJoin = "round";
  cx.beginPath();
  cx.moveTo(-11, -1);
  cx.lineTo(-3, 7);
  cx.lineTo(12, -9);
  cx.strokeStyle = c;
  cx.lineWidth = 5;
  cx.stroke();
  cx.restore();
}
function image(url) {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = url;
  });
}
const assetsById = {},
  cache = {};
function mask(id, x, y, size, c = fg) {
  let k = id + "/" + c;
  if (!cache[k]) {
    let q = document.createElement("canvas");
    q.width = q.height = 336;
    let g = q.getContext("2d");
    g.drawImage(assetsById[id], 0, 0, 336, 336);
    const px = g.getImageData(0, 0, 336, 336);
    for (let j = 0; j < px.data.length; j += 4) px.data[j + 3] = px.data[j];
    g.putImageData(px, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = c;
    g.fillRect(0, 0, 336, 336);
    cache[k] = q;
  }
  cx.drawImage(cache[k], x - size / 2, y - size / 2, size, size);
}
function header(right, t) {
  mole(67, 71, pink);
  text("Jev’s Screen", 143, 74, 41, fg, "bold", "left", -1.6);
  tag(right, 1014, 75, mint, "right", 29);
  line(66, 128, 1014, 128, dim, 2);
}
function headline(a, b, p = 1) {
  alpha(p, () => {
    text(a, 64, 217 + 15 * (1 - p), 75, fg, "bold", "left", -3.1, 958);
    text(b, 67, 298 + 15 * (1 - p), 40, ash, "regular", "left", -0.65, 952);
  });
}
function foot(t) {
  for (let i = 0; i < timecodes.length - 1; i++) {
    const x = 66 + 159 * i,
      y = 1022;
    rect(x, y, 153, 5, dim, 2);
    const completion = clamp((t - timecodes[i]) / (timecodes[i + 1] - timecodes[i]));
    if (completion > 0) rect(x, y, 153 * completion, 5, i === 5 ? mint : pink, 2);
  }
}
function field(x, y, w, h, zoom = 1, ax = 0.5, ay = 0.5) {
  let [a, b, A, B] = D.board;
  cx.save();
  corners(x, y, w, h);
  cx.clip();
  const s = Math.max(w / (A - a), h / (B - b)) * zoom;
  const X = x + w / 2 - s * ax,
    Y = y + h / 2 - s * ay;
  cx.drawImage(
    assetsById.board,
    a,
    b,
    A - a,
    B - b,
    X + a * s,
    Y + b * s,
    (A - a) * s,
    (B - b) * s,
  );
  cx.restore();
  return (id) => [X + D.candidates[id].x * s, Y + D.candidates[id].y * s, s];
}
function clip(x, y, w, h, cb) {
  cx.save();
  corners(x, y, w, h);
  cx.clip();
  cb();
  cx.restore();
}
function laser(x, y, h) {
  const grad = cx.createLinearGradient(x - 106, 0, x + 10, 0);
  grad.addColorStop(0, "#85f2d000");
  grad.addColorStop(0.89, "#85f2d05c");
  grad.addColorStop(1, "#85f2d000");
  rect(x - 106, y, 116, h, grad);
  rect(x - 1.5, y, 3, h, mint);
}
function fp(u) {
  header("JEV 1.14.0   /   CALL 1 OF 4");
  headline("Jev reads the TypeSafe logo.", "12 shape questions build a visual fingerprint.");
  const y = 570;
  alpha(1, () => {
    const w = 310;
    rect(76, y - 158, 316, 316, "#151520", 22);
    reticle(234, y, 330, 330, pink, 25);
    mask("ref", 234, y, w - 10, pink);
    clip(77, y - 154, w, 308, () => laser(66 + 423 * clamp(u / 3.75), y - 154, 308));
  });
  const sample = [0, 3, 5, 6, 11],
    names = ["Taller than wide", "2+ apertures", "One piece", "Left-right mirror", "Round outline"];
  tag("TRAIT", 452, 382, low);
  tag("SCORE", 1012, 382, low, "right");
  sample.forEach((idx, i) => {
    let y = 439 + 71 * i,
      val = D.query[idx];
    line(452, y + 34, 1014, y + 34, dim, 1.4);
    text(names[i], 450, y, 36, fg, "regular", "left", -0.6, 365);
    let p = ease((u - 0.375 - 0.3 * idx) / 0.23);
    if (!p) tag("—", 1009, y, low, "right", 34);
    alpha(p, () =>
      text(val.toFixed(2), 1010, y + 9 * (1 - p), 42, val >= 0.5 ? mint : ash, "mono", "right", 0),
    );
  });
  tag("FINGERPRINT", 65, 824, fg);
  tag("SCORE ≥ 0.50 GIVES A 1", 1014, 824, ash, "right", 26);
  D.bits.forEach((v, i) => {
    let x = 66 + 79.6 * i,
      p = ease((u - 0.375 - i * 0.3) / 0.19),
      y = 918;
    rect(x, y - 48, 71, 96, "#1d1e2a", 11);
    alpha(p, () => {
      rect(x, y - 48 + (1 - p) * 25, 71, 96 * p, v ? mint : "#2a2c3a", 11);
      text(v, x + 36, y + 3 + (1 - p) * 10, 51, v ? BG : ash, "mono", "center");
    });
  });
}
function scan(u) {
  header("LOCAL CODE   /   SCREEN");
  headline(
    "Rank all 1,449 symbols.",
    "Pharma screens compare molecular fingerprints.",
    ease(u / 0.28),
  );
  text("Here, Tanimoto similarity ranks shapes.", 67, 348, 40, ash, "regular", "left", -0.65, 947);
  const p = progress(u, 0.16, 3.22),
    span = progress(u, 2.4, 3.58);
  const top = 391 - 2 * span,
    h = 495 - 132 * span,
    width = (h * 1128) / 634,
    left = 540 - width / 2;
  const map = field(left, top, width, h, 1, 582, 862);
  const x = left + width * p;
  clip(left, top, width, h, () => {
    alpha(0.86, () => rect(left, top, width * p, h, "#060811"));
    for (let id of D.primary) {
      const [a, b] = map(id);
      let a1 = clamp((x - a + 20) / 40);
      alpha(a1, () => dot(a, b, 4, mint));
    }
    if (p < 1) laser(x, top, h);
  });
  reticle(540, top + h / 2, width + 6, h + 6, ash, 16, 2);
  D.primary.forEach((id) => {
    const [a, b] = map(id);
    alpha((x - a + 9) / 10, () => ring(a, b, 20 + 3 * Math.sin(5 * u + id), mint, 3));
  });
  const q = progress(u, 2.86, 3.35);
  alpha(1 - q, () => {
    const n = D.candidates.reduce(
      (z, b) => z + Number((b.x - D.board[0]) / (D.board[2] - D.board[0]) <= p),
      0,
    );
    text(number(n) + " / " + number(D.count), 66, 944, 45, mint, "mono");
    tag("SYMBOLS SCORED", 1013, 941, fg, "right", 29);
  });
  alpha(q, () => {
    D.primary.forEach((id, i) => {
      const [a, b] = map(id),
        px = col(i),
        k = ease((u - 3.06 - 0.085 * i) / 0.52);
      alpha(k, () => {
        const xx = lerp(a, px, k),
          yy = lerp(b, 845, k);
        rect(xx - 72 * k, yy - 72 * k, 144 * k, 144 * k, BG, 18);
        mask(id, xx, yy, 135 * k + 10);
        text(D.similarities[i].toFixed(3), px, 953, 40, mint, "mono", "center");
      });
    });
  });
}

function refBlock() {
  const x = 540,
    y = 451;
  ring(x, y, 106, "#563247", 1.6);
  ring(x, y, 97, "#633146", 2.3);
  dot(x, y, 94, "#281522");
  mask("ref", x, y, 157, pink);
  line(67, y, 390, y, dim);
  line(690, y, 1013, y, dim);
  tag("REFERENCE", 390, y - 33, pink, "right", 26);
  tag("TYPESAFE AI", 690, y - 33, pink, "left", 26);
}
function well(id, x, y, size, picked = 0, col = fg) {
  const s = size;
  rect(x - s / 2, y - s / 2, s, s, "#181924", 23);
  outline(x - s / 2, y - s / 2, s, s, dim, 2, 23);
  alpha(picked, () => {
    rect(x - s / 2, y - s / 2, s, s, mintDark, 23);
    outline(x - s / 2, y - s / 2, s, s, mint, 4, 23);
  });
  mask(id, x, y, s * 0.94, picked > 0.6 ? mint : col);
}
function scores(u) {
  header("JEV 1.14.0   /   CALL 2 OF 4");
  headline("Jev scores the top four.", "Which symbol looks most like the logo?", ease(u / 0.26));
  refBlock();
  const r = progress(u, 2.82, 3.25);
  D.primary.forEach((id, i) => {
    const x = col(i),
      p = ease((u - 0.5 - 0.75 * i) / 0.25);
    const selected = id === D.lead ? r : 0;
    well(id, x, 695, 201, selected);
    if (p < 0.1) tag("—", x, 860, low, "center", 40);
    alpha(p, () =>
      text(
        D.scores[i].toFixed(2),
        x,
        862 + 12 * (1 - p),
        62,
        selected > 0.5 ? mint : fg,
        "mono",
        "center",
        -1,
      ),
    );
    rect(x - 94, 915, 188, 7, dim, 4);
    if (p) rect(x - 94, 915, 188 * D.scores[i] * p, 7, selected > 0.5 ? mint : ash, 4);
  });
  alpha(1 - r, () => tag("JEV MATCH SCORES", 540, 974, ash, "center"));
  alpha(r, () => {
    tick(341, 968, mint, 1.1);
    text("0.57 takes the lead", 557, 970, 43, mint, "bold", "center", -1);
  });
}
function contest(u, remove) {
  const stage = D.panels[remove ? 3 : 2],
    prior = D.panels[2].ids;
  const settle = progress(u, remove ? 1.95 : 2.38, remove ? 2.36 : 2.78);
  const flip = progress(u, 0.43, 1.33);
  header(remove ? "JEV 1.14.0   /   CALL 4 OF 4" : "JEV 1.14.0   /   CALL 3 OF 4");
  headline(
    remove ? "Now remove the lead." : "Can it beat three decoys?",
    remove
      ? "Any false match here cancels the result."
      : "Jev sees the lead and its three closest lookalikes.",
    ease(u / 0.26),
  );
  refBlock();
  const tx = [277, 540, 803],
    y = 706;
  prior.forEach((id, i) => {
    const lead = id === D.lead;
    if (remove && lead) {
      let q = progress(u, 0.03, 0.59);
      alpha(1 - q, () => {
        well(id, col(i), y - 88 * q, 202 * (1 - q * 0.5), 1);
        tag("B", col(i), 868 - 88 * q, mint, "center", 42);
      });
      return;
    }
    let j = remove ? stage.ids.indexOf(id) : i;
    let arrive = lead ? ease(u / 0.32) : ease((u - 0.4 - 0.5 * [0, 2, 3].indexOf(i)) / 0.32);
    let p = remove ? 1 : arrive;
    let x = remove ? (flip > 0.46 ? tx[j] : col(i)) : col(i);

    const yy = y + (remove ? (flip <= 0.46 ? -30 * flip : 62 * (1 - flip)) : 23 * (1 - p));
    if (remove) p = flip <= 0.46 ? 1 - clamp(flip / 0.46) : clamp((flip - 0.46) / 0.54);
    if (!remove && p < 1) alpha(1 - p, () => outline(x - 101, y - 101, 202, 202, dim, 2, 24));
    alpha(p, () => {
      const a = lead && !remove ? settle : 0;
      well(id, x, yy, 202, a);
      alpha(remove ? progress(u, 1.1, 1.35) : 1, () =>
        text(stage.labels[j], x, 867, 53, a > 0.4 ? mint : fg, "mono", "center"),
      );
    });
  });
  if (!remove) {
    alpha(1 - settle, () => tag("A, B, C, D   OR   NONE?", 540, 958, ash, "center", 32));
    alpha(settle, () => {
      text(
        "Jev picks " + stage.questions[0].answer + ", the lead.",
        540,
        958,
        55,
        mint,
        "bold",
        "center",
        -1.5,
      );
    });
  } else {
    alpha(1 - settle, () => tag("A, B, C   OR   NONE?", 540, 958, ash, "center", 32));
    alpha(settle, () => {
      text(
        "Jev answers “" + stage.questions[0].answer + "”.",
        540,
        958,
        55,
        mint,
        "bold",
        "center",
        -1.5,
      );
    });
  }
}
function reveal(u) {
  const [px, py] = D.xy;
  header("MATCH CONFIRMED");
  const stage = progress(u, 0.1, 0.94);
  const focus = progress(u, 1.33, 3.92);
  const x = 66,
    y = 355,
    w = 948,
    h = 532;
  const z = Math.exp(focus * Math.log(14));
  let centerX = px - ((px - 582) * (1 - focus)) / z,
    centerY = py - ((py - 862) * (1 - focus)) / z;
  if (z > 7) cx.imageSmoothingEnabled = false;
  const map = field(x, y, w, h, z, centerX, centerY);
  cx.imageSmoothingEnabled = true;
  const [a, b, s] = map(D.winner);
  // Reticle follows the screenshot's true coordinate at every zoom factor.
  const r = Math.max(35, 12.3 * s);
  alpha(stage, () => {
    cx.save();
    corners(x, y, w, h);
    cx.clip();
    cx.beginPath();
    cx.rect(x, y, w, h);
    cx.moveTo(a + r * 1.35, b);
    cx.arc(a, b, r * 1.35, 0, Math.PI * 2, true);
    cx.fillStyle = "#060910a6";
    cx.fill("evenodd");
    cx.restore();
    reticle(a, b, r * 2, r * 2, mint, Math.min(34, 0.5 * r), 5);
    line(x, b, a - r - 18, b, "#85f2d099");
    line(a + r + 18, b, x + w, b, "#85f2d099");
    line(a, y, a, b - r - 18, "#85f2d099");
    line(a, b + r + 18, a, y + h, "#85f2d099");
  });
  const shot = progress(u, 3.35, 4.05);
  alpha(shot, () => {
    const xx = 215,
      yy = 621;
    dot(xx, yy, 107, BG);
    ring(xx, yy, 107, pink, 3);
    mask("ref", xx, yy, 173, pink);
    rect(xx - 109, yy + 118, 218, 46, BG, 8);
    tag("REFERENCE", xx, yy + 143, pink, "center", 26);
    dot(865, yy, 107, BG);
    ring(865, yy, 107, mint, 3);
    mask(D.winner, 865, yy, 173, mint);
    rect(749, yy + 118, 232, 46, BG, 8);
    tag("JEV INPUT", 865, yy + 143, mint, "center", 26);
    rect(417, yy + 161, 246, 46, BG, 8);
    tag("ORIGINAL 14×", 540, yy + 184, fg, "center", 26);
  });
  text("Logo found.", 65, 229, 96, fg, "bold", "left", -4);
  alpha(ease((u - 0.48) / 0.5), () =>
    text("(" + px + ", " + py + ")", 1014, 226, 76, mint, "mono", "right", -3, 522),
  );
  text("Coordinates in the original screenshot", 68, 308, 39, ash, "regular", "left", -0.6);
  alpha(1 - shot, () => tag("MAPPING THE MATCH BACK TO THE BOARD", 540, 955, ash, "center", 28));
  alpha(shot, () => {
    text("1,449 ranked", 66, 960, 42, fg, "bold", "left", -1.6);
    dot(378, 958, 5, pink);
    text("7 seen by Jev", 444, 960, 42, fg, "bold", "left", -1.6);
    dot(785, 958, 5, pink);
    text("4 calls", 1011, 960, 42, mint, "bold", "right", -1.6);
  });
}
function frame(t) {
  t = clamp(t / duration) * duration;
  const i = timecodes.slice(1, -1).filter((a) => a <= t).length;
  const u = t - timecodes[i];
  cx.save();
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = "high";
  cx.fillStyle = BG;
  cx.fillRect(0, 0, W, W);
  if (i === 0) fp(u);
  if (i === 1) scan(u);
  if (i === 2) scores(u);
  if (i === 3) contest(u, false);
  if (i === 4) contest(u, true);
  if (i === 5) reveal(u);
  if (i < 2 || i === 4) {
    const f = progress(t, timecodes[i + 1] - 0.16, timecodes[i + 1]);
    if (f) alpha(0.65 * f, () => rect(0, 130, 1080, 875, BG));
  }
  foot(t);
  cx.restore();
  return i;
}
const ready = (async () => {
  const assets = { ref: D.reference, ...D.masks, board: shotUrl };
  await Promise.all(
    Object.entries(assets).map(async ([id, uri]) => (assetsById[id] = await image(uri))),
  );
  await document.fonts.ready;
  frame(0);
  return true;
})();
