import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function run(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => {
      out += d;
    });
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.on("close", (code) => {
      resolve({ code, out: out.trim(), err: err.trim() });
    });
  });
}

let queue = Promise.resolve();

/**
 * Commit + push shop data files so GitHub Pages stays in sync with local hearts.
 * Safe to call often — queued, and no-ops when nothing changed.
 */
export function syncGitHub(files = ["products.json"]) {
  if (process.env.SKIP_GITHUB_SYNC === "1") return queue;
  const list = [...new Set(files.filter(Boolean))];
  queue = queue
    .then(() => pushFiles(list))
    .catch((err) => {
      console.error("[sync-github]", err.message || err);
    });
  return queue;
}

async function pushFiles(files) {
  const add = await run("git", ["add", "--", ...files]);
  if (add.code !== 0) {
    throw new Error(add.err || "git add failed");
  }

  const status = await run("git", ["status", "--porcelain", "--", ...files]);
  if (!status.out) return; // nothing to commit

  const stamp = new Date().toISOString().slice(0, 19).replace("T", " ");
  const commit = await run("git", [
    "commit",
    "-m",
    `Sync shop data (${stamp})`,
  ]);
  if (commit.code !== 0) {
    // likely empty commit race — ignore
    if (/nothing to commit/i.test(commit.out + commit.err)) return;
    throw new Error(commit.err || commit.out || "git commit failed");
  }

  const push = await run("git", ["push", "origin", "HEAD"]);
  if (push.code !== 0) {
    throw new Error(push.err || push.out || "git push failed");
  }
  console.log("[sync-github] pushed", files.join(", "));
}
