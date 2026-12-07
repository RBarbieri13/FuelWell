import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(testDir, "../..");

function readRepoFile(path: string) {
  return readFileSync(resolve(repoRoot, path), "utf8");
}

const gateJobs = ["web-core", "web-chromium", "web-webkit", "simulators"];

function workflowJobs() {
  const workflow = readRepoFile(".github/workflows/ios-testflight.yml");
  const body = workflow.slice(workflow.indexOf("\njobs:\n"));
  const jobs = new Map<string, string>();
  const headers = [...body.matchAll(/^ {2}([a-z][a-z-]*):$/gm)];
  headers.forEach((header, index) => {
    jobs.set(header[1], body.slice(header.index, headers[index + 1]?.index ?? body.length));
  });
  return jobs;
}

describe("release CI workflow contracts", () => {
  it("defines a bounded mobile regression script for CI", () => {
    const packageJson = JSON.parse(readRepoFile("package.json")) as {
      scripts?: Record<string, string>;
    };
    const script = packageJson.scripts?.["test:mobile:bounded"];

    expect(script).toContain("playwright test");
    expect(script).toContain("tests/mobile-component-clipping.spec.ts");
    expect(script).toContain("FUELWELL_PLAYWRIGHT_MOBILE_WEBKIT=1");
    expect(script).toContain("FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test'");
    expect(script).toContain("FUELWELL_PLAYWRIGHT_REUSE_SERVER=0");
    expect(script).toContain("FUELWELL_PLAYWRIGHT_PORT=3107");
    expect(script).toContain("--project=chromium");
    expect(script).toContain("--project=mobile-webkit");
  });

  it("runs root web quality gates for source, test, and config changes", () => {
    const workflow = readRepoFile(".github/workflows/root-web-ci.yml");

    expect(workflow).toContain("pull_request:");
    expect(workflow).not.toContain("paths:");
    for (const name of ["web-build", "web-lint", "web-typecheck", "web-unit", "web-account-isolation", "web-security"]) {
      expect(workflow).toContain(`name: ${name}`);
    }

    for (const command of [
      "npm ci",
      "npm run lint",
      "npm run typecheck",
      "npm audit --audit-level=high",
      "tests/unit/account-switch-isolation.test.ts",
      "npm run build",
      "npm run test:unit",
      "npx playwright install --with-deps chromium webkit",
      "npm run test:mobile:bounded",
    ]) {
      expect(workflow).toContain(command);
    }
  });

  it("blocks deploys unless Root Web CI has already passed on main", () => {
    const workflow = readRepoFile(".github/workflows/deploy.yml");

    expect(workflow).toContain("workflow_run:");
    expect(workflow).toContain('git rev-parse HEAD');
    expect(workflow).toContain('git status --porcelain');
    expect(workflow).toContain('git archive --format=tar');
    expect(workflow).toContain('--build-arg FUELWELL_ARCHIVE_SHA256=');
    expect(workflow).toContain('--build-arg FUELWELL_RELEASE_GIT_SHA=');
    expect(readRepoFile("Dockerfile")).toContain('sha256sum -c -');
    expect(workflow).toContain("github.event.workflow_run.event == 'push'");
    expect(workflow).toContain("github.event.workflow_run.head_repository.full_name == github.repository");
    expect(workflow).toContain("github.ref == 'refs/heads/main'");
    expect(workflow).toContain("- Root Web CI");
    expect(workflow).toContain("- main");
    expect(workflow).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(workflow).toContain('workflow_id: "root-web-ci.yml"');
    expect(workflow).toContain('event: "push"');
    expect(workflow).toContain(
      "Run Root Web CI on main before dispatching deploy.",
    );
    expect(workflow).toContain("ref: ${{ steps.target.outputs.sha }}");
  });

  it("authenticates the protected live preflight before TestFlight upload", () => {
    const workflow = readRepoFile(".github/workflows/ios-testflight.yml");
    const verifier = readRepoFile("tools/release/test-ios-candidate-ui.sh");

    expect(workflow).toContain("NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.NEXT_PUBLIC_SUPABASE_URL }}");
    expect(workflow).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ secrets.NEXT_PUBLIC_SUPABASE_ANON_KEY }}");
    expect(verifier).toContain("/auth/v1/token?grant_type=password");
    expect(verifier).toContain('Authorization: Bearer ${access_token}');
    expect(verifier).toContain(".configurationReady == true and .liveReady == true");
    expect(verifier.indexOf("?workflow=passed")).toBeGreaterThan(verifier.indexOf("xcodebuild"));
    expect(verifier.indexOf("?workflow=passed")).toBeGreaterThan(verifier.indexOf("-scheme CandidateUITests"));
    expect(verifier.indexOf("-scheme CandidateUITests")).toBeGreaterThan(-1);
  });

  it("uses the maintained authenticated mobile containment gate for TestFlight", () => {
    const verifier = readRepoFile("tools/release/test-ios-candidate-ui.sh");
    const mobileGate = readRepoFile("tests/mobile-component-clipping.spec.ts");

    expect(verifier).toContain("tests/mobile-component-clipping.spec.ts");
    expect(verifier).toContain("--project=chromium");
    expect(verifier).toContain("--project=mobile-webkit");
    expect(verifier).not.toContain("tests/mobile-persistence-journeys.spec.ts");
    expect(verifier).not.toContain("tests/workouts-progressive-disclosure.spec.ts");
    expect(mobileGate).toContain('import { authenticateCandidate } from "./helpers/authenticate"');
    expect(mobileGate).toContain("await authenticateCandidate(routePage, route)");
  });

  it("runs candidate UI journeys on compact and large iPhones", () => {
    const verifier = readRepoFile("tools/release/test-ios-candidate-ui.sh");

    expect(verifier).toContain("FUELWELL_RELEASE_TEST_DEVICES");
    expect(verifier).toContain("iPhone 16e,iPhone 17 Pro Max");
    expect(verifier).toContain('for raw_device in "${devices[@]}"');
    expect(verifier).toContain('Running candidate UI tests on ${device}');
    expect(verifier).toContain('result_paths+=("${device_result_path}")');
  });

  it("builds the exact candidate SHA requested by the TestFlight dispatch", () => {
    const workflow = readRepoFile(".github/workflows/ios-testflight.yml");
    const checkoutIndex = workflow.indexOf("ref: ${{ inputs.candidate_git_sha }}");
    const verificationIndex = workflow.indexOf("git rev-parse HEAD");
    const buildIndex = workflow.indexOf("- name: Select Xcode");

    expect(checkoutIndex).toBeGreaterThan(-1);
    expect(workflow).toContain(
      'if [ "${actual_sha}" != "${FUELWELL_CANDIDATE_GIT_SHA}" ]; then',
    );
    expect(verificationIndex).toBeGreaterThan(checkoutIndex);
    expect(buildIndex).toBeGreaterThan(verificationIndex);
  });

  it("uses an existing root web test command in the W7 aggregate", () => {
    const readiness = readRepoFile("tools/release/check-w7-readiness.sh");
    const packageJson = JSON.parse(readRepoFile("package.json")) as {
      scripts?: Record<string, string>;
    };

    expect(packageJson.scripts?.["test:unit"]).toBeTruthy();
    expect(readiness).toContain(
      'run_gate "Root web unit tests" npm run test:unit',
    );
    expect(readiness).not.toContain("npm run test:website");
  });

  it("runs Networking package tests as a required TestFlight gate", () => {
    const workflow = readRepoFile(".github/workflows/ios-testflight.yml");
    const networkingIndex = workflow.indexOf(
      "- name: Run Networking package tests",
    );
    const uploadIndex = workflow.indexOf(
      "- name: Upload internal TestFlight build",
    );

    expect(networkingIndex).toBeGreaterThan(-1);
    expect(workflow).toContain("working-directory: ios/Packages/Networking");
    expect(workflow).toContain("xcodebuild test \\");
    expect(workflow).toContain("-scheme Networking \\");
    expect(workflow).toContain(
      "-resultBundlePath ../../build/reports/Networking.xcresult",
    );
    expect(uploadIndex).toBeGreaterThan(networkingIndex);
  });
  it("splits the candidate gate into named stages that default to the whole gate", () => {
    const verifier = readRepoFile("tools/release/test-ios-candidate-ui.sh");

    expect(verifier).toContain('gate_stage="${FUELWELL_GATE_STAGE:-all}"');
    expect(verifier).toContain(
      'valid_gate_stages="all web-core web-chromium web-webkit simulators attest"',
    );
    for (const stage of ["web-core", "web-chromium", "web-webkit", "simulators", "attest"]) {
      expect(verifier).toContain(`runs_stage ${stage}`);
    }
    expect(verifier).toContain('[[ "${gate_stage}" == "all" || "${gate_stage}" == "$1" ]]');
    // The stage is validated before any network call.
    expect(verifier.indexOf("unknown FUELWELL_GATE_STAGE")).toBeLessThan(verifier.indexOf("curl "));
    // Stage blocks keep today's order.
    const order = [
      "if runs_stage web-core; then\nfor public_path",
      "two-account Supabase isolation",
      "if runs_stage web-chromium; then",
      "if runs_stage web-webkit; then",
      "if runs_stage simulators; then",
      "if runs_stage attest; then",
    ].map((marker) => verifier.indexOf(marker));
    expect(order.every((index) => index > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("rejects an unknown gate stage with the list of valid stages", () => {
    let message = "";
    try {
      execFileSync("bash", [resolve(repoRoot, "tools/release/test-ios-candidate-ui.sh")], {
        env: { ...process.env, FUELWELL_GATE_STAGE: "everything" }, stdio: "pipe",
      });
    } catch (error) {
      message = String((error as { stderr?: Buffer }).stderr);
    }
    expect(message).toContain("unknown FUELWELL_GATE_STAGE 'everything'");
    expect(message).toContain("all web-core web-chromium web-webkit simulators attest");
  });

  it("makes the metered preflight only in web-core, attest and all, and validates it before attesting", () => {
    const verifier = readRepoFile("tools/release/test-ios-candidate-ui.sh");
    const fnStart = verifier.indexOf("run_preflight() {");
    const fn = verifier.slice(fnStart, verifier.indexOf("\n}\n", fnStart));
    const meteredPost = verifier.indexOf('"${preflight_url}")"');

    // The one metered POST lives in the shared function, with the full readiness check.
    expect(fnStart).toBeGreaterThan(-1);
    expect(meteredPost).toBeGreaterThan(fnStart);
    expect(verifier.lastIndexOf('"${preflight_url}")"')).toBe(meteredPost);
    expect(fn).toContain("--request POST");
    expect(fn).toContain(
      "'.configurationReady == true and .liveReady == true and (.probeId | type == \"string\")'",
    );
    expect(fn).toContain('probe_id="$(jq -er \'.probeId\' <<<"${preflight}")"');

    // Exactly two call sites: the web-core block and the attest-only branch.
    const calls = [...verifier.matchAll(/^\s*run_preflight$/gm)].map((match) => match.index ?? -1);
    expect(calls).toHaveLength(2);
    const blockOf = (index: number) => verifier.slice(verifier.lastIndexOf("if runs_stage ", index), index);
    expect(blockOf(calls[0])).toMatch(/^if runs_stage web-core; then\n/);
    expect(blockOf(calls[0])).toContain("verify-supabase-account-isolation.mjs");
    expect(blockOf(calls[1])).toMatch(/^if runs_stage attest; then\n/);
    expect(verifier.slice(verifier.lastIndexOf("\nif ", calls[1]), calls[1]))
      .toContain('if [[ "${gate_stage}" == "attest" ]]; then');

    // attest probes, validates liveReady (inside run_preflight), then attests that probe.
    const attestPost = verifier.indexOf("?workflow=passed");
    expect(calls[1]).toBeLessThan(attestPost);
    expect(verifier.slice(verifier.indexOf("run_preflight", calls[1]) + "run_preflight".length, attestPost))
      .not.toContain("run_preflight");
    expect(verifier).toContain('-H "x-fuelwell-probe-id: ${probe_id}"');
    expect(verifier).not.toContain("FUELWELL_PREFLIGHT_PROBE_ID");
    expect(verifier).not.toContain("GITHUB_OUTPUT");

    const liveCoach = verifier.indexOf("tests/testflight-live-coach.spec.ts");
    expect(verifier.slice(verifier.lastIndexOf("if runs_stage ", liveCoach), liveCoach))
      .toContain("if runs_stage web-core; then");
  });

  it("runs the staged gate as a serial chain beside the native job", () => {
    const jobs = workflowJobs();

    expect([...jobs.keys()]).toEqual(["native", ...gateJobs, "upload"]);
    expect(jobs.get("native")).not.toContain("needs:");
    expect(jobs.get("native")).not.toMatch(/^ {4}if:/m);
    expect(jobs.get("web-core")).not.toContain("needs:");
    expect(jobs.get("web-chromium")).toContain("    needs: web-core\n");
    expect(jobs.get("web-webkit")).toContain("    needs: web-chromium\n");
    expect(jobs.get("simulators")).toContain("    needs: web-webkit\n");
    expect(jobs.get("upload")).toContain(
      "    needs: [native, web-core, web-chromium, web-webkit, simulators]\n",
    );
    for (const job of gateJobs) {
      expect(jobs.get(job)).toContain("    if: ${{ !inputs.skip_checks }}\n");
      expect(jobs.get(job)).toContain(`FUELWELL_GATE_STAGE: ${job}\n`);
    }
    expect(jobs.get("web-core")).not.toContain("outputs:");
    const webCore = jobs.get("web-core") ?? "";
    expect(webCore.indexOf("tools/release/verify-release-binding.sh")).toBeGreaterThan(-1);
    expect(webCore.indexOf("tools/release/verify-release-binding.sh")).toBeLessThan(
      webCore.indexOf("FUELWELL_GATE_STAGE: web-core"),
    );
    for (const [name, job] of jobs) {
      expect(job, name).toContain("ref: ${{ inputs.candidate_git_sha }}");
      expect(job, name).toContain('if [ "${actual_sha}" != "${FUELWELL_CANDIDATE_GIT_SHA}" ]; then');
      expect(job, name).toMatch(/timeout-minutes: \d+/);
      expect(Number(job.match(/timeout-minutes: (\d+)/)?.[1])).toBeLessThanOrEqual(90);
    }
  });

  it("keeps the native checks and their owner override where they were", () => {
    const native = workflowJobs().get("native") ?? "";

    for (const step of ["Run Networking package tests", "Run full test suite", "Enforce coverage floor"]) {
      const start = native.indexOf(`- name: ${step}`);
      expect(start, step).toBeGreaterThan(-1);
      expect(native.slice(start, native.indexOf("run:", start))).toContain("if: ${{ !inputs.skip_checks }}");
    }
    for (const step of ["SwiftLint strict", "Check feature import direction", "Check theme drift", "TestFlight readiness gate"]) {
      const start = native.indexOf(`- name: ${step}`);
      expect(start, step).toBeGreaterThan(-1);
      expect(native.slice(start, native.indexOf("run:", start))).not.toContain("if:");
    }
    expect(native).toContain("npm audit --omit=dev --audit-level=high");
    expect(native).not.toContain("npm audit --omit=dev --audit-level=high\n        if:");
  });

  it("uploads only after native and, unless skipped by the owner, every gate job passed", () => {
    const upload = workflowJobs().get("upload") ?? "";

    expect(upload).toContain(`    if: >-
      \${{ !cancelled()
      && needs.native.result == 'success'
      && (inputs.skip_checks
      || (needs.web-core.result == 'success'
      && needs.web-chromium.result == 'success'
      && needs.web-webkit.result == 'success'
      && needs.simulators.result == 'success')) }}
`);
    const attest = upload.indexOf("FUELWELL_GATE_STAGE: attest");
    expect(attest).toBeGreaterThan(-1);
    expect(upload.slice(upload.lastIndexOf("- name:", attest), attest)).toContain("if: ${{ !inputs.skip_checks }}");
    expect(attest).toBeLessThan(upload.indexOf("- name: Restore committed Xcode project before upload"));
    expect(upload.indexOf("- name: Restore committed Xcode project before upload"))
      .toBeLessThan(upload.indexOf("bundle exec fastlane beta"));
    expect(upload.indexOf("bundle exec fastlane beta"))
      .toBeLessThan(upload.indexOf("- name: Preserve uploaded build provenance"));
  });

  it("refuses to stage a candidate whose gate script predates the stage selector", () => {
    const jobs = workflowJobs();
    const guard = "if ! grep -q 'FUELWELL_GATE_STAGE' tools/release/test-ios-candidate-ui.sh; then";

    for (const name of [...gateJobs, "upload"]) {
      const job = jobs.get(name) ?? "";
      const guardIndex = job.indexOf(guard);
      expect(guardIndex, name).toBeGreaterThan(job.indexOf("git rev-parse HEAD"));
      expect(guardIndex, name).toBeLessThan(job.indexOf("tools/release/test-ios-candidate-ui.sh\n"));
      expect(job, name).toContain("This candidate predates the staged gate; cut a new candidate from main.");
    }
    const upload = jobs.get("upload") ?? "";
    expect(upload.slice(upload.lastIndexOf("- name:", upload.indexOf(guard)), upload.indexOf(guard)))
      .toContain("if: ${{ !inputs.skip_checks }}");
  });
});
