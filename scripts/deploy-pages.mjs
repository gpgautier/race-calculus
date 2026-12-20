import { execSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

execSync("npm run build:pages", { stdio: "inherit" });

const dir = mkdtempSync(join(tmpdir(), "race-pages-"));
const remote = execSync("git remote get-url origin", { encoding: "utf8" }).trim();

// Commit on top of the existing gh-pages branch so a normal (non-force) push works.
const hasBranch = execSync(`git ls-remote --heads ${remote} gh-pages`, { encoding: "utf8" }).trim() !== "";
if (hasBranch) {
  execSync(`git clone --depth 1 --branch gh-pages ${remote} .`, { cwd: dir, stdio: "inherit" });
  for (const name of readdirSync(dir)) {
    if (name !== ".git") rmSync(join(dir, name), { recursive: true, force: true });
  }
} else {
  execSync("git init -b gh-pages", { cwd: dir, stdio: "inherit" });
}

cpSync("pages-dist", dir, { recursive: true });
execSync("git add -A", { cwd: dir, stdio: "inherit" });
execSync('git commit -m "Deploy GitHub Pages package"', { cwd: dir, stdio: "inherit" });
execSync(`git push ${remote} HEAD:gh-pages`, { cwd: dir, stdio: "inherit" });
rmSync(dir, { recursive: true, force: true });

console.log("Pushed pages-dist to the gh-pages branch.");
