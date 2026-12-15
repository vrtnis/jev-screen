/* From demo/ run npm install --no-save playwright and npx playwright install chromium.
 * node render.cjs test checks playback. node render.cjs render also needs FFmpeg.
 */
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { spawn } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { once } = require("node:events");
const { chromium } = require("playwright");
const file = path.join(__dirname, "index.html");
async function main() {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH && { executablePath: process.env.CHROME_PATH }),
  });
  let child;
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    let errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => ready);
    if (process.argv[2] === "render") {
      const out = path.join(__dirname, "jev-screen.mp4");
      const fps = 30;
      let args = [
        "-v",
        "error",
        "-nostdin",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        String(fps),
        "-vcodec",
        "png",
        "-i",
        "pipe:0",
        "-an",
        "-vf",
        "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "16",
        "-threads",
        "5",
        "-maxrate",
        "12M",
        "-bufsize",
        "18M",
        "-profile:v",
        "high",
        "-level:v",
        "4.1",
        "-g",
        "60",
        "-movflags",
        "+faststart",
        "-t",
        "28",
        "-metadata",
        "title=Jev’s Screen | Finding the TypeSafe logo",
        out,
      ];
      child = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "inherit"], windowsHide: true });
      let done = once(child, "close");
      for (let i = 0; i < fps * 28; i++) {
        const data = await page.evaluate((t) => {
          frame(t);
          return canvas.toDataURL("image/png").split(",")[1];
        }, i / fps);
        if (!child.stdin.write(Buffer.from(data, "base64"))) await once(child.stdin, "drain");
        if (i % 120 === 0) console.log(i + "/840 frames");
      }
      child.stdin.end();
      assert.equal((await done)[0], 0);
      child = null;
    } else {
      assert.equal(await page.locator("#nav button").count(), 6);
      assert.equal(
        await page.locator("#nav button").first().textContent(),
        "0:00Call 1 · Read the logo",
      );
      assert.equal(await page.evaluate(() => frame(0)), 0);
      assert.equal(await page.evaluate(() => duration), 28);
      assert.equal(await page.locator("audio, video, #sound, #music").count(), 0);
      assert.equal(await page.locator("#play").textContent(), "Play");
      await page.locator("#play").click();
      await page.waitForTimeout(540);
      await page.locator("#play").click();
      assert.ok(Number(await page.locator("#seek").inputValue()) > 0);
      for (let i = 0; i < 6; i++) {
        await page.locator("#nav button").nth(i).click();
        assert.equal(await page.locator("#nav button").nth(i).getAttribute("aria-pressed"), "true");
      }
      await page.keyboard.press("End");
      await page.locator("#nav button").nth(1).click();
      await page.locator("#experiment").click();
      assert.equal(await page.locator("#rank").innerText(), "#1");
      await page.locator("#traits input").first().click();
      assert.equal(await page.locator("#rank").innerText(), "#3");
      await page.locator("#restore").click();
      assert.equal(await page.locator("#rank").innerText(), "#1");
      await page.locator("#shuffle").click();
      assert.ok(await page.locator("#rank").innerText());
      await page.locator("#restore").click();
      for (const w of [390, 320, 740, 980, 1024, 1440]) {
        await page.setViewportSize({ width: w, height: 850 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      console.log("Player, chapters, ranking, and viewport assertions passed.");
    }
    assert.deepEqual(errors, []);
  } finally {
    if (child) child.kill();
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
