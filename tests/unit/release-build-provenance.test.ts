import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { verifiedBuildSha } from "../../tools/release/build-provenance.mjs";
import { proxy } from "@/proxy";

describe("release build evidence", () => {
  it("binds a clean checkout and its archive, rejecting changed source and mismatched SHAs", () => {
    const root = mkdtempSync(join(tmpdir(), "fuelwell-checkout-"));
    const archive = mkdtempSync(join(tmpdir(), "fuelwell-archive-"));
    const git = (...args: string[]) => execFileSync("git", args, {cwd: root, encoding: "utf8"}).trim();
    try {
      mkdirSync(join(root, "tools/release"), {recursive: true});
      writeFileSync(join(root, ".gitattributes"), "tools/release/source-commit.txt export-subst\n");
      writeFileSync(join(root, "tools/release/source-commit.txt"), "$Format:%H$\n");
      git("init", "--quiet");
      git("add", ".");
      git("-c", "user.email=test@localhost", "-c", "user.name=Test", "commit", "-qm", "fixture");
      const sha = git("rev-parse", "HEAD");
      const release = {FUELWELL_RELEASE_GIT_SHA: sha};
      expect(verifiedBuildSha(root, release)).toBe(sha);
      expect(verifiedBuildSha(root, {VERCEL_GIT_COMMIT_SHA: sha})).toBe(sha);
      expect(() => verifiedBuildSha(root, {FUELWELL_RELEASE_GIT_SHA: "0".repeat(40)})).toThrow();
      const tar = execFileSync("git", ["archive", sha], {cwd: root});
      execFileSync("tar", ["-xf", "-", "-C", archive], {input: tar});
      expect(verifiedBuildSha(archive, release)).toBe(sha);
      expect(() => verifiedBuildSha(archive, {FUELWELL_RELEASE_GIT_SHA: "0".repeat(40)})).toThrow();
      writeFileSync(join(root, ".gitattributes"), "");
      expect(() => verifiedBuildSha(root, release)).toThrow(/clean checkout/);
      expect(verifiedBuildSha(root, {})).toBe("");
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(archive, {recursive: true, force: true});
    }
  });

  it("applies the workflow checkout gate to a mismatched dispatch and an unreferenced candidate", () => {
    const workflow = readFileSync(".github/workflows/ios-testflight.yml", "utf8");
    const gate = workflow.split("- name: Verify checked out candidate SHA")[1]
      .split("run: |")[1].split("- name: Select Xcode")[0];
    const root = mkdtempSync(join(tmpdir(), "fuelwell-native-"));
    const git = (...args: string[]) => execFileSync("git", args, {cwd: root, encoding: "utf8"}).trim();
    const run = (sha: string) => execFileSync("bash", ["-eu", "-c", gate], {
      cwd: root, env: { ...process.env, FUELWELL_CANDIDATE_GIT_SHA: sha }, stdio: "pipe",
    });
    try {
      git("init", "--quiet");
      const commit = (message: string) => git("-c", "user.email=test@localhost", "-c", "user.name=Test",
        "commit", "--allow-empty", "-qm", message);
      commit("approved candidate");
      const approved = git("rev-parse", "HEAD");
      git("update-ref", "refs/remotes/origin/candidate", approved);
      commit("different dispatch ref");
      expect(() => run(approved)).toThrow();
      expect(() => run(git("rev-parse", "HEAD"))).toThrow();
      git("checkout", "--quiet", "--detach", approved);
      expect(() => run(approved)).not.toThrow();
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("continues to the public manifest without requiring Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    try {
      const response = await proxy(new NextRequest("https://fuelwell.example/.well-known/fuelwell-release"));
      expect(response.headers.get("x-middleware-next")).toBe("1");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});


it("keeps App Store listing pages available without a configured backend", async () => {
  for (const pathname of ["/privacy", "/support", "/founders-100"]) {
    const result = await proxy(new NextRequest("https://fuelwell.example" + pathname));
    expect(result.headers.get("x-middleware-next")).toBe("1");
  }
});
