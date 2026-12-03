import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOG = join(root, ".sync-github.log");

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    appendFileSync(LOG, line);
  } catch {
    /* ignore */
  }
  console.log("[sync-github]", msg);
}

function run(cmd, args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: { ...process.env, ...env },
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
 * Commit + push shop data so GitHub Pages matches local helper writes.
 */
export function syncGitHub(files = ["products.json"]) {
  if (process.env.SKIP_GITHUB_SYNC === "1") {
    log("skipped (SKIP_GITHUB_SYNC=1)");
    return queue;
  }
  const list = [...new Set(files.filter(Boolean))];
  queue = queue
    .then(() => pushFiles(list))
    .catch((err) => {
      log(`FAILED: ${err.message || err}`);
    });
  return queue;
}

async function pushFiles(files) {
  log(`sync start: ${files.join(", ")}`);

  const add = await run("git", ["add", "--", ...files]);
  if (add.code !== 0) {
    throw new Error(add.err || add.out || "git add failed");
  }

  const status = await run("git", ["status", "--porcelain", "--", ...files]);
  if (!status.out) {
    log("nothing to commit");
    return;
  }

  const stamp = new Date().toISOString().slice(0, 19).replace("T", " ");
  const commit = await run(
    "git",
    ["commit", "-m", `Sync shop data (${stamp})`],
    {
      // ensure commit works even if helper was started without git identity
      GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME || "Neles shop",
      GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL || "neles-shop@local",
      GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME || "Neles shop",
      GIT_COMMITTER_EMAIL:
        process.env.GIT_COMMITTER_EMAIL || "neles-shop@local",
    }
  );
  if (commit.code !== 0) {
    if (/nothing to commit/i.test(commit.out + commit.err)) {
      log("nothing to commit (race)");
      return;
    }
    throw new Error(commit.err || commit.out || "git commit failed");
  }

  const push = await run("git", ["push", "origin", "HEAD"]);
  if (push.code !== 0) {
    throw new Error(push.err || push.out || "git push failed");
  }
  log(`pushed OK: ${files.join(", ")}`);
}
