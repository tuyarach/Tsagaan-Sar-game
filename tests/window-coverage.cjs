const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const backgrounds = path.join(__dirname, "..", "assets", "backgrounds");

(async () => {
  // The game scales a rasterized room texture above a separately rendered SVG skyline.
  const room = await sharp(path.join(backgrounds, "apartment.svg")).png().toBuffer();
  const skyline = fs.readFileSync(path.join(backgrounds, "skyline.svg"), "utf8");
  for (const width of [320, 480, 577, 688, 1000]) {
    const height = Math.round(width * 384 / 688);
    const apartment = await sharp(room).resize(width, height, { kernel: "nearest" }).ensureAlpha().raw().toBuffer();
    for (const progress of [0, 0.5, 1]) {
      const svg = skyline
        .replace('width="688" height="384"', `width="${width}" height="${height}"`)
        .replace(/(<g id="sky-dusk" opacity=")[^"]+"/, (_, prefix) => prefix + Math.min(1, progress * 2) + '"')
        .replace(/(<g id="sky-night" opacity=")[^"]+"/, (_, prefix) => prefix + Math.max(0, progress * 2 - 1) + '"');
      const outside = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.equal(outside.info.width, width);
      assert.equal(outside.info.height, height);
      let transparent = 0, uncovered = 0;
      for (let y = Math.floor(20 * height / 384); y < Math.ceil(104 * height / 384); y++) {
        for (let x = Math.floor(160 * width / 688); x < Math.ceil(566 * width / 688); x++) {
          const alpha = (y * width + x) * 4 + 3;
          if (apartment[alpha] < 255) {
            transparent++;
            if (outside.data[alpha] < 255) uncovered++;
          }
        }
      }
      assert.ok(transparent > 0);
      assert.equal(uncovered, 0, `Skyline must fill every transparent window pixel at width ${width}, progression ${progress}`);
    }
  }
  console.log("Skyline covers every transparent window pixel at five sizes in day, dusk, and night views.");
})().catch(error => { console.error(error); process.exitCode = 1; });
