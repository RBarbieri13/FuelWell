#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
temporary_project="$(mktemp -d "${TMPDIR:-/tmp}/fuelwell-release-binding.XXXXXX")"
trap 'rm -rf "${temporary_project}"' EXIT

cd "${repo_root}"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

npx vitest run tests/unit/release-manifest.test.ts
ruby -c ios/fastlane/Fastfile
for key in \
  FUELWELL_CANDIDATE_URL \
  FUELWELL_CANDIDATE_GIT_SHA; do
  grep -q "required_release_value(\"${key}\")" ios/fastlane/Fastfile
done

# The shell checks only schema, provider, Fly app and package version at
# launch; the release gate additionally pins the live source SHA.
candidate_url="${FUELWELL_CANDIDATE_URL:-}"
expected_git_sha="${FUELWELL_CANDIDATE_GIT_SHA:-}"
expected_fly_app_name="${FUELWELL_FLY_APP_NAME:-fuelwell-website}"
[[ -n "${candidate_url}" ]] || fail "FUELWELL_CANDIDATE_URL is required"
[[ -n "${expected_git_sha}" ]] || fail "FUELWELL_CANDIDATE_GIT_SHA is required"
candidate_url="${candidate_url%/}"
candidate_origin="$(node -e 'const u = new URL(process.argv[1]); console.log(u.protocol === "https:" ? u.origin : "")' "${candidate_url}")"
[[ -n "${candidate_origin}" && "${candidate_url}" == "${candidate_origin}" ]] || \
  fail "candidate URL must be an HTTPS origin without a path"
[[ "${candidate_origin}" != "https://fuelwell-preview.vercel.app" ]] || fail "mutable preview alias is not a release candidate"
manifest="$(curl --fail --silent --show-error --max-time 20 \
  -H 'Accept: application/json' "${candidate_origin}/.well-known/fuelwell-release")" || \
  fail "live release manifest is unavailable"
jq -e '.schemaVersion == 2 and .provider == "fly"' <<<"${manifest}" >/dev/null || \
  fail "the native shell requires a Fly release manifest with schema 2"
jq -e --arg app "${expected_fly_app_name}" '.flyAppName == $app' <<<"${manifest}" >/dev/null || \
  fail "live manifest Fly app does not match ${expected_fly_app_name}"
jq -e --arg version "$(node -p "require('./package.json').version")" '.packageVersion == $version' \
  <<<"${manifest}" >/dev/null || fail "live manifest package version does not match package.json"
jq -e --arg sha "${expected_git_sha}" '.gitSha == $sha' <<<"${manifest}" >/dev/null || \
  fail "live manifest Git SHA does not match FUELWELL_CANDIDATE_GIT_SHA"

xcodegen generate \
  --spec ios/project.yml \
  --project-root ios \
  --project "${temporary_project}" \
  --quiet

generated_project="${temporary_project}/FuelWellApp.xcodeproj/project.pbxproj"
# The binding keys live in the explicit Info.plist (build settings only
# support Apple's known-key allowlist); assert the plist template carries
# every key and the generated project consumes an Info.plist file.
release_plist="${repo_root}/ios/FuelWellApp/Info.plist"
for key in \
  FuelWellStartURL \
  FuelWellExpectedPackageVersion \
  FuelWellExpectedFlyAppName \
  FuelWellReleaseSchemaVersion; do
  grep -q "${key}" "${release_plist}"
done
grep -q "INFOPLIST_FILE" "${generated_project}"

if grep -q "fuelwell-preview.vercel.app" ios/FuelWellApp/Sources/FuelWellApp.swift; then
  echo "FAIL: mutable preview alias remains hardcoded in FuelWellApp.swift" >&2
  exit 1
fi

DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}" \
  xcodebuild \
    -project "${temporary_project}/FuelWellApp.xcodeproj" \
    -scheme ReleaseBindingTests \
    -destination "platform=iOS Simulator,name=${FUELWELL_RELEASE_TEST_DEVICE:-iPhone 15}" \
    -only-testing:FuelWellAppTests \
    test \
    CODE_SIGNING_ALLOWED=NO \
    INFOPLIST_FILE="${repo_root}/ios/FuelWellApp/Info.plist" \
    -quiet

echo "PASS: live Fly release manifest and iOS binding verified"
