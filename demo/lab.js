/* Interactive chapter player and the optional local reranking test. */
const el = (id) => document.getElementById(id);
const scenes = [
  [
    "Call 1 · Read the logo",
    "What makes this shape unique?",
    "Jev sees only the TypeSafe AI logo. It answers 12 preset questions about shape. Each score of 0.50 or above switches one bit on. The result is a 12-bit fingerprint.",
  ],
  [
    "Rank the library",
    "From 1,449 symbols to four",
    "Pharma researchers use Tanimoto similarity to compare molecular fingerprints. Here, local code compares the logo’s fingerprint with every symbol and sends the four closest matches to Jev.",
  ],
  [
    "Call 2 · Score the shortlist",
    "A lead emerges",
    "Jev compares each of the four crops with the reference. Its highest match score is 0.57. That is enough to nominate a lead, but the lead still has to pass two checks.",
  ],
  [
    "Call 3 · Test the lead",
    "Three close lookalikes",
    "Code finds the three shapes most similar to the lead across quarter turns. Jev receives the four images in a new order and chooses B. It has now seen seven distinct board symbols.",
  ],
  [
    "Call 4 · Remove the lead",
    "Will Jev guess?",
    "The lead disappears. The three lookalikes return in reverse order. A false positive would cancel the result. Jev chooses “none”, so the lead passes both checks.",
  ],
  [
    "Reveal the logo",
    "Back to the screenshot",
    "The code maps the confirmed logo back to its original center at (818, 959) pixels, measured from the top left. That took four requests and 18 questions. The reference and the seven distinct crops were the only images sent to Jev.",
  ],
];
const play = el("play"),
  seek = el("seek");
let time = 0,
  active = -1,
  playing = false,
  job = 0,
  start = 0;
const fmt = (t) => "0:" + String(Math.floor(t)).padStart(2, "0");

const buttons = scenes.map(([name], i) => {
  const b = document.createElement("button");
  b.type = "button";
  const code = document.createElement("span");
  code.className = "time";
  code.textContent = fmt(timecodes[i]);
  b.append(code, document.createTextNode(name));
  el("nav").append(b);
  b.onclick = () => jump(timecodes[i] + (i ? 0.34 : 0));
  return b;
});
function redraw(t) {
  time = Math.max(0, Math.min(duration, t));
  const i = frame(time);
  seek.value = time;
  seek.setAttribute("aria-valuetext", fmt(time) + " of 0:28");
  el("clock").firstChild.textContent = fmt(time);
  if (active !== i) {
    active = i;
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    el("step").textContent = "Recorded run · 0" + (i + 1) + " / 06";
    el("heading").textContent = scenes[i][1];
    el("why").textContent = scenes[i][2];
    canvas.setAttribute("aria-label", scenes[i][1] + ". " + scenes[i][2]);
  }
  if (!playing) play.textContent = time >= duration ? "Replay" : "Play";
}
function pause() {
  cancelAnimationFrame(job);
  playing = false;
  play.textContent = time >= duration ? "Replay" : "Play";
}
function jump(t) {
  redraw(t);
  start = performance.now() - 1000 * time;
  if (time >= duration) pause();
}
function loop(now) {
  if (!playing) return;
  redraw((now - start) / 1000);
  if (time === duration) pause();
  else job = requestAnimationFrame(loop);
}
function toggle() {
  if (playing) {
    pause();
    return;
  }
  if (time >= duration) jump(0);
  playing = true;
  play.textContent = "Pause";
  start = performance.now() - time * 1000;
  job = requestAnimationFrame(loop);
}
play.onclick = canvas.onclick = toggle;
seek.oninput = () => jump(seek.valueAsNumber);
document.addEventListener("keydown", (ev) => {
  if (ev.target.matches("input,button")) return;
  if (ev.key === " ") {
    ev.preventDefault();
    toggle();
  }
  if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
    ev.preventDefault();
    jump(time + (ev.key === "ArrowLeft" ? -2 : 2));
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
const binary = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const features = new Float64Array(binary(lab.fp).buffer),
  icons = binary(lab.ink);
const titles12 = [
  "Taller",
  "Wider",
  "1+ apertures",
  "2+ apertures",
  "4+ apertures",
  "One piece",
  "Left-right mirror",
  "Top-bottom mirror",
  "Half-turn symmetry",
  "Filled center",
  "Mostly filled",
  "Round",
];
const check = titles12.map((name, i) => {
  const label = document.createElement("label"),
    box = document.createElement("input"),
    title = document.createElement("span");
  box.type = "checkbox";
  title.textContent = name;
  label.append(box, title);
  box.setAttribute("aria-label", name + ", recorded score " + D.query[i].toFixed(2));
  el("traits").append(label);
  box.onchange = () => testBits(check.map((v) => Number(v.checked)));
  return box;
});
const slots = Array.from({ length: 4 }, () => {
  const item = document.createElement("div"),
    c = document.createElement("canvas"),
    lab = document.createElement("small");
  c.width = c.height = 25;
  item.append(c, lab);
  el("tops").append(item);
  return { item, c, lab };
});
function testBits(bits) {
  check.forEach((e, i) => (e.checked = Boolean(bits[i])));
  const perm = [1, 0, 2, 3, 4, 5, 7, 6, 8, 9, 10, 11];
  const ranks = lab.order
    .map((i) => {
      let score = 0;
      for (const rotate of [0, 1]) {
        let overlap = 0,
          total = 0;
        for (let k = 0; k < 12; k++) {
          const p = features[i * 12 + (rotate ? perm[k] : k)];
          if (bits[k]) {
            overlap += p;
            total++;
          } else total += p;
        }
        score = Math.max(score, overlap / Math.max(total, 1e-9));
      }
      return { i, score };
    })
    .sort((a, b) => b.score - a.score);
  const rank = ranks.findIndex((e) => e.i === D.winner) + 1;
  const real = bits.every((v, i) => v === D.bits[i]);
  if (
    real &&
    !ranks
      .slice(0, 4)
      .every((a, i) => a.i === D.primary[i] && Math.abs(a.score - D.similarities[i]) < 1e-9)
  )
    throw Error("Ranking drift");
  el("rank").textContent = "#" + number(rank);
  el("condition").textContent =
    (real ? "Recorded" : "Edited") +
    " fingerprint · " +
    (rank > 4 ? "Outside top four" : "Shortlisted");
  slots.forEach(({ item, c, lab }, j) => {
    const { i, score } = ranks[j];
    const hit = i === D.winner;
    item.className = hit ? "hit" : "";
    const g = c.getContext("2d"),
      pixels = g.createImageData(25, 25);
    for (let k = 0; k < 625; k++) {
      const n = i * 625 + k;
      pixels.data.set(
        [
          hit ? 133 : 250,
          hit ? 242 : 247,
          hit ? 208 : 243,
          17 * ((icons[n >> 1] >> ((n % 2) * 4)) & 15),
        ],
        k * 4,
      );
    }
    g.putImageData(pixels, 0, 0);
    lab.textContent = score.toFixed(3);
    c.setAttribute(
      "aria-label",
      "Rank " +
        (j + 1) +
        ", " +
        (hit ? "TypeSafe logo" : "symbol " + i) +
        ", score " +
        lab.textContent,
    );
    c.setAttribute("role", "img");
  });
}
el("restore").onclick = () => testBits(D.bits);
el("shuffle").onclick = () => {
  const a = D.bits.slice();
  do {
    for (let j = a.length - 1; j > 0; j--) {
      const i = Math.floor(Math.random() * (j + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  } while (a.every((v, j) => v === Number(check[j].checked)));
  testBits(a);
};
el("experiment").onclick = () => {
  pause();
  el("lab").hidden = false;
  el("readout").hidden = true;
  testBits(D.bits);
  check[0].focus({ preventScroll: true });
  el("lab").scrollIntoView({ block: "nearest" });
};
el("back").onclick = () => {
  el("lab").hidden = true;
  el("readout").hidden = false;
  el("experiment").focus({ preventScroll: true });
  el("readout").scrollIntoView({ block: "nearest" });
};
ready.then(() => {
  redraw(0);
  testBits(D.bits);
});
