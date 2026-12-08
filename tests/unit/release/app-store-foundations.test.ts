import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SCREENSHOT_ATTESTATION_ALGORITHM,
  SCREENSHOT_ATTESTATION_KEY_ID,
  signScreenshotManifest,
  verifyScreenshotManifestAttestation
} from "../../../tools/release/screenshot-attestation.mjs";

const root = process.cwd();

describe("App Store foundations", () => {
  it("wires HealthKit entitlements into the iOS app target", () => {
    const entitlementsPath = path.join(root, "ios/FuelWellApp/FuelWellApp.entitlements");
    const projectSpecPath = path.join(root, "ios/project.yml");

    expect(existsSync(entitlementsPath)).toBe(true);
    expect(readFileSync(entitlementsPath, "utf8")).toContain("com.apple.developer.healthkit");
    expect(readFileSync(projectSpecPath, "utf8")).toContain(
      "CODE_SIGN_ENTITLEMENTS: FuelWellApp/FuelWellApp.entitlements"
    );
  });

  it("declares that FuelWell only uses exempt platform encryption", () => {
    const infoPlist = readFileSync(path.join(root, "ios/FuelWellApp/Info.plist"), "utf8");
    const projectSpec = readFileSync(path.join(root, "ios/project.yml"), "utf8");

    expect(infoPlist).toMatch(
      /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/
    );
    expect(projectSpec).toContain("ITSAppUsesNonExemptEncryption: false");
  });

  it("checks in repeatable Fastlane screenshot automation", () => {
    const snapfilePath = path.join(root, "ios/fastlane/Snapfile");
    const fastfilePath = path.join(root, "ios/fastlane/Fastfile");
    const uiTestsPath = path.join(root, "ios/FuelWellUITests/FuelWellCriticalPathUITests.swift");
    const helperPath = path.join(root, "ios/FuelWellUITests/SnapshotHelper.swift");

    const snapfile = readFileSync(snapfilePath, "utf8");
    const fastfile = readFileSync(fastfilePath, "utf8");
    const uiTests = readFileSync(uiTestsPath, "utf8");

    expect(snapfile).toContain('scheme("CandidateUITests")');
    expect(snapfile).toContain('output_directory("./fastlane/screenshots")');
    expect(snapfile).toContain('"iPhone 17 Pro Max"');
    expect(snapfile).toContain('"iPhone 15"');
    expect(existsSync(helperPath)).toBe(true);
    expect(fastfile).toContain("lane :screenshots do");
    expect(fastfile).toContain("ensure_app_store_screenshots!");
    expect(fastfile).toContain("write_screenshot_manifest!");
    expect(fastfile).toContain("Digest::SHA256.file(file).hexdigest");
    expect(fastfile).toContain("verify_screenshot_attestation!");
    expect(fastfile).toContain("ensure_screenshot_candidate_source!");
    expect(fastfile).toContain("Screenshot manifest #{key} does not match the release candidate");
    expect(uiTests).toContain("setupSnapshot(app)");
    expect(uiTests).toContain("snapshot(name, timeWaitingForIdle: 0)");
  });

  it("promotes only the explicitly reviewed TestFlight build to App Review", () => {
    const fastfile = readFileSync(path.join(root, "ios/fastlane/Fastfile"), "utf8");
    const releaseLane = fastfile.slice(
      fastfile.indexOf('lane :release do'),
      fastfile.indexOf('desc "Capture App Store screenshots')
    );
    const uploadCall = releaseLane.match(/upload_to_app_store\(\n([\s\S]*?)^\s{4}\)/m)?.[1] ?? "";
    const reviewedBuildHelper = fastfile.match(
      /def ensure_reviewed_build_ready!\(app_version:, build_number:\)\n([\s\S]*?)^\s{2}end$/m
    )?.[1] ?? "";
    const buildLookup = reviewedBuildHelper.match(
      /builds = Spaceship::ConnectAPI::Build\.all\(\n([\s\S]*?)^\s{4}\)/m
    )?.[1] ?? "";

    expect(releaseLane).toContain('required_release_value("FUELWELL_REVIEWED_BUILD_NUMBER")');
    expect(releaseLane).toContain("ensure_reviewed_build_ready!(");
    expect(uploadCall).toContain("app_version: release_settings.fetch(:package_version)");
    expect(uploadCall).toContain("build_number: reviewed_build_number");
    expect(uploadCall).toContain("skip_binary_upload: true");
    expect(uploadCall).toContain("submit_for_review: false");
    expect(releaseLane).not.toMatch(/^\s*beta\s*$/m);
    expect(releaseLane).not.toContain("build_app(");
    expect(releaseLane).not.toContain("upload_to_testflight(");
    expect(buildLookup).toContain("app_id: app.id");
    expect(buildLookup).toContain("version: app_version");
    expect(buildLookup).toContain("build_number: build_number");
    expect(reviewedBuildHelper).toContain('build.processing_state == "VALID"');
    expect(reviewedBuildHelper).toContain("build.expired != true");
    expect(fastfile).toContain("testflight_candidate_changelog(release_settings)");
    expect(reviewedBuildHelper).toContain("build.get_beta_build_localizations");
    expect(reviewedBuildHelper).toContain("testflight_candidate_markers(testflight_release_settings)");
    expect(reviewedBuildHelper).toContain('whats_new.include?("#{key}: #{value}")');
    expect(reviewedBuildHelper).toContain("Reviewed TestFlight build provenance does not match");
  });

  it("ships repository-owned App Store category and copyright metadata", () => {
    const metadataRoot = path.join(root, "ios/fastlane/metadata");

    expect(readFileSync(path.join(metadataRoot, "primary_category.txt"), "utf8").trim()).toBe(
      "Health & Fitness"
    );
    expect(readFileSync(path.join(metadataRoot, "secondary_category.txt"), "utf8").trim()).toBe(
      "Food & Drink"
    );
    expect(readFileSync(path.join(metadataRoot, "copyright.txt"), "utf8").trim()).toBe(
      "2026 FuelWell"
    );
  });

  it("tags Sentry with the exact reviewed package version and build", () => {
    const fastfile = readFileSync(path.join(root, "ios/fastlane/Fastfile"), "utf8");
    const releaseLane = fastfile.slice(
      fastfile.indexOf('lane :release do'),
      fastfile.indexOf('desc "Capture App Store screenshots')
    );
    const sentryCall = releaseLane.match(/sentry_release_tag\(\n([\s\S]*?)^\s{4}\)/m)?.[1] ?? "";
    const releaseIdentifierHelper = fastfile.match(
      /def sentry_release_identifier\(app_version:, build_number:\)\n([\s\S]*?)^\s{2}end$/m
    )?.[1] ?? "";
    const sentryTagHelper = fastfile.match(
      /private_lane :sentry_release_tag do \|options\|\n([\s\S]*?)^\s{2}end$/m
    )?.[1] ?? "";

    expect(sentryCall).toContain("app_version: release_settings.fetch(:package_version)");
    expect(sentryCall).toContain("build_number: reviewed_build_number");
    expect(releaseIdentifierHelper).toContain('ENV.fetch("FUELWELL_APP_IDENTIFIER")');
    expect(releaseIdentifierHelper).toContain("@#{app_version}+#{build_number}");
    expect(sentryTagHelper).toContain("app_version: options.fetch(:app_version)");
    expect(sentryTagHelper).toContain("build_number: options.fetch(:build_number)");
    expect(sentryTagHelper).toContain("Shellwords.escape(release_identifier)");
    expect(sentryTagHelper).toContain('Shellwords.escape(ENV.fetch("SENTRY_ORG"))');
    expect(sentryTagHelper).toContain('Shellwords.escape(ENV.fetch("SENTRY_PROJECT"))');
    expect(sentryTagHelper).not.toContain("SharedValues::BUILD_NUMBER");
    expect(releaseLane).not.toContain("build_app(");
    expect(releaseLane).not.toContain("upload_to_testflight(");
  });

  it("rejects screenshot manifests whose candidate fields or image hashes are changed", () => {
    const secret = "test-only-screenshot-attestation-secret-123456";
    const manifest = {
      schema_version: 1,
      captured_at: "2026-08-09T12:00:00Z",
      git_sha: "abc123",
      deployment_id: "dpl_123",
      deployment_url: "https://candidate.example.com",
      environment: "preview",
      package_version: "1.0.0",
      screenshots: { "en-US/iPhone-17-Pro-Max-dashboard.png": "a".repeat(64) },
      attestation: {
        algorithm: SCREENSHOT_ATTESTATION_ALGORITHM,
        key_id: SCREENSHOT_ATTESTATION_KEY_ID,
        value: ""
      }
    };
    manifest.attestation.value = signScreenshotManifest(manifest, secret);

    expect(verifyScreenshotManifestAttestation(manifest, secret)).toBe(true);
    expect(
      verifyScreenshotManifestAttestation({ ...manifest, git_sha: "different" }, secret)
    ).toBe(false);
    expect(
      verifyScreenshotManifestAttestation(
        {
          ...manifest,
          screenshots: {
            ...manifest.screenshots,
            "en-US/iPhone-17-Pro-Max-dashboard.png": "b".repeat(64)
          }
        },
        secret
      )
    ).toBe(false);
    expect(
      verifyScreenshotManifestAttestation(manifest, "wrong-secret-with-at-least-32-characters")
    ).toBe(false);
  });

  it("uses the checked-in revised brand artwork for the web logo and PWA icons", () => {
    const logoPath = path.join(root, "src/components/ui/logo.tsx");
    const manifestPath = path.join(root, "src/app/manifest.ts");

    expect(existsSync(path.join(root, "public/brand/fuelwell-lockup.png"))).toBe(true);
    expect(existsSync(path.join(root, "public/brand/fuelwell-lockup-ondark.png"))).toBe(true);
    expect(existsSync(path.join(root, "public/icon-192.png"))).toBe(true);
    expect(existsSync(path.join(root, "public/icon-512.png"))).toBe(true);
    expect(existsSync(path.join(root, "public/brand/fuelwell-emblem.png"))).toBe(true);
    expect(readFileSync(logoPath, "utf8")).toContain("/brand/fuelwell-emblem.png");
    expect(readFileSync(manifestPath, "utf8")).toContain("/icon-192.png");
    expect(readFileSync(manifestPath, "utf8")).toContain("/icon-512.png");
  });

  it("ships public App Store marketing, privacy, and support destinations", () => {
    const metadataRoot = path.join(root, "ios/fastlane/metadata/en-US");
    const expectedOrigin = "https://fuelwell-preview.vercel.app";
    const candidateGate = readFileSync(
      path.join(root, "tools/release/test-ios-candidate-ui.sh"),
      "utf8"
    );
    const readinessGenerator = readFileSync(
      path.join(root, "tools/release/generate-app-store-readiness.mjs"),
      "utf8"
    );

    expect(readFileSync(path.join(metadataRoot, "marketing_url.txt"), "utf8").trim()).toBe(
      expectedOrigin
    );
    expect(readFileSync(path.join(metadataRoot, "privacy_url.txt"), "utf8").trim()).toBe(
      `${expectedOrigin}/privacy`
    );
    expect(readFileSync(path.join(metadataRoot, "support_url.txt"), "utf8").trim()).toBe(
      `${expectedOrigin}/support`
    );
    expect(existsSync(path.join(root, "src/app/privacy/page.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/support/page.tsx"))).toBe(true);
    expect(candidateGate).toContain("for public_path in /privacy /support");
    expect(candidateGate).toContain("public page ${public_path} returned HTTP");
    expect(readinessGenerator).toContain("validatePublicListingSurfaces(results)");
    expect(readinessGenerator).toContain("Immutable candidate public-page gate");
  });

  it("blocks TestFlight when Google, Facebook, or Apple OAuth is unavailable", () => {
    const candidateGate = readFileSync(
      path.join(root, "tools/release/test-ios-candidate-ui.sh"),
      "utf8"
    );

    expect(candidateGate).toContain('"${supabase_url%/}/auth/v1/settings"');
    expect(candidateGate).toContain("for provider in google facebook apple");
    expect(candidateGate).toContain(".external[$provider] == true");
    expect(candidateGate).toContain('"${supabase_url%/}/auth/v1/authorize"');
    expect(candidateGate).toContain('oauth_redirect="${candidate_origin}/callback?next=/app/dashboard"');
    expect(candidateGate).toContain('"${oauth_host}" == "accounts.google.com"');
    expect(candidateGate).toContain('"${oauth_host}" == *.facebook.com');
    expect(candidateGate).toContain('"${oauth_host}" == "appleid.apple.com"');
    expect(candidateGate).toContain("FUELWELL_UI_TEST_SECOND_EMAIL");
    expect(candidateGate).toContain("FUELWELL_UI_TEST_SECOND_PASSWORD");
    expect(candidateGate).toContain("verify-supabase-account-isolation.mjs");
  });
});
