// Called only when producing a Next production build. A release SHA is
// compiled into the server bundle; a runtime variable cannot create it.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function verifiedBuildSha(root, env) {
  const requested = env.FUELWELL_RELEASE_GIT_SHA;
  const provider = env.VERCEL_GIT_COMMIT_SHA;
  if (!requested && !provider && env.VERCEL !== "1") return "";
  const expected = requested || provider;
  if (!expected || !/^[a-f0-9]{40}$/.test(expected) || (provider && provider !== expected)) {
    throw new Error("Release build requires matching, full Git SHAs");
  }

  if (existsSync(join(root, ".git"))) {
    const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    if (git("rev-parse", "--verify", "HEAD") !== expected || git("status", "--porcelain", "--untracked-files=normal")) {
      throw new Error("Release build requires a clean checkout of the reviewed Git SHA");
    }
  } else {
    // Git expands this file only in the archive exported from the checked
    // commit. Fly CI verifies the transport digest before extracting it.
    const archivedSha = readFileSync(join(root, "tools/release/source-commit.txt"), "utf8").trim();
    if (archivedSha !== expected) throw new Error("Release archive does not match the reviewed Git SHA");
  }
  return expected;
}
