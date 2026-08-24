import { cp, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const staging = path.join(root, "staging");
const output = path.join(root, "outputs/mac-content-application");

await cp(path.join(staging, "course-content.json"), path.join(output, "course-content.json"));
await cp(path.join(staging, "lesson-introductions.json"), path.join(output, "lesson-introductions.json"));

for (const directory of [staging, output]) {
  const result = spawnSync("python3", ["build.py"], { cwd: directory, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `Generator failed in ${directory}`);
  process.stdout.write(result.stdout);
}

const stagingManifest = JSON.parse(await readFile(path.join(staging, "lesson-manifest.json"), "utf8"));
const outputManifest = JSON.parse(await readFile(path.join(output, "lesson-manifest.json"), "utf8"));
if (JSON.stringify(stagingManifest) !== JSON.stringify(outputManifest)) throw new Error("Generated manifest copies differ");

const serialized = `${JSON.stringify(stagingManifest, null, 2)}\n`;
await writeFile(path.join(root, "src/lesson-manifest.json"), serialized);
await writeFile(path.join(root, "src/lesson-player/lesson-manifest.json"), serialized);
await cp(path.join(staging, "course-content.json"), path.join(root, "src/content/course-content.json"));
console.log(`Generated ${stagingManifest.totals.lessons} lesson introductions and synchronized runtime data.`);
