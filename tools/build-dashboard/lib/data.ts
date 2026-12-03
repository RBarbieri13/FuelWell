import { headers } from "next/headers";
import { dashboardAuthorized } from "./access";
import overridesJson from "@/data/status-overrides.json";
import sessionJson from "@/data/session-digest.json";
import { fetchRawFile, fetchCommits, fetchCommitFiles } from "./github";
import { buildSnapshot } from "./reconcile";
import { PLAN_PATH } from "./config";
import type { Snapshot, SessionDigest, StatusOverride } from "./types";

function sessionFromJson(): SessionDigest | null {
  const s = sessionJson as SessionDigest;
  return s && s.sessionId ? s : null;
}

export async function getSnapshot(): Promise<Snapshot> {
  if (!dashboardAuthorized((await headers()).get("authorization"))) {
    throw new Error("Dashboard credentials required.");
  }
  const generatedAt = new Date().toISOString();
  const overrides = overridesJson as Record<string, StatusOverride>;
  const session = sessionFromJson();

  const planMd = PLAN_PATH ? await fetchRawFile(PLAN_PATH) : null;

  try {
    const rawCommits = await fetchCommits(150);
    const newest = [...rawCommits].sort((a, b) => +new Date(b.date) - +new Date(a.date))[0];
    const last = newest
      ? await fetchCommitFiles(newest.sha)
      : { files: [], additions: 0, deletions: 0 };

    const snap = buildSnapshot({
      planMd: planMd ?? "",
      rawCommits,
      lastCommitFiles: last.files,
      lastCommitAdditions: last.additions,
      lastCommitDeletions: last.deletions,
      sessionDigest: session,
      overrides,
      generatedAt,
    });
    if (!planMd || !snap.phases.length) {
      snap.error = PLAN_PATH ? "Could not read a phase plan at the configured path." : "Phase progress requires an approved plan path (FW_PLAN_PATH).";
    }
    return snap;
  } catch (e) {
    // Plan parsed fine but git data failed — show the structure with a loud banner.
    const snap = buildSnapshot({
      planMd: planMd ?? "",
      rawCommits: [],
      lastCommitFiles: [],
      lastCommitAdditions: 0,
      lastCommitDeletions: 0,
      sessionDigest: session,
      overrides,
      generatedAt,
    });
    snap.error =
      (e instanceof Error ? e.message : "Unknown error") +
      " — git progress is unavailable; phase structure shown from the plan only.";
    return snap;
  }
}
