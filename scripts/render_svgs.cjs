// Render the four SVG walk poses for each side/back sheet.
const fs = require("node:fs");
const sharp = require("sharp");

async function main() {
  const jobs = JSON.parse(fs.readFileSync(0, "utf8"));
  for (let index = 0; index < jobs.length; index += 8) {
    await Promise.all(jobs.slice(index, index + 8).map((job) =>
      sharp(Buffer.from(job.svg, "utf8"))
        .resize(30, 56, { kernel: "nearest" })
        .png()
        .toFile(job.output)
    ));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
