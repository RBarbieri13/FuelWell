// node docs/trello-acceptance/tools/finalize-ledger.mjs [--write]
// Turns every `gap` in ledger.json into `fixed`, `verified` or `owner-blocked`
// from the fixer reports (fixes/*.json) and the final independent reviews
// (reviews/final-*.json). Refuses to write while any gap is unresolved, any fix
// commit is missing from HEAD, or the latest review says a gap is not closed.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repo = path.resolve(dir, "../..");
const write = process.argv.includes("--write");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
const head = git("rev-parse", "HEAD");

// Owner-only gaps and gaps one lane could not close alone. Reasons are
// recorded in the ledger entry; the unblocker names come from README.md.
const OWNER = {
  "DES-01.01": {
    unblock: "Push and pull request approval. Visual baselines are produced only by the CI renderer, so they can be refreshed and reviewed only from a pushed branch.",
  },
  "MKT-03.01": {
    unblock: "Founders terms and welcome dates approval. The stored offer wordings disagree with each other and choosing one is a legal decision.",
  },
  "LEG-01.03": {
    unblock: "Hosted database access. The audit query is proved locally; an owner runs tools/supabase/audit-marketing-links.sql once on the hosted database, as step 5 of docs/RELEASE-RUNBOOK.md says, and records the date and row count.",
  },
  "SEC-06.02": {
    unblock: "Provider spending ceiling and funded gateway. The AI Gateway's billing rule for failed and timed-out requests is needed in writing before a hold can be released on anything but a 401 or 402; until then those holds stay for 24 hours.",
  },
};
// A not-fixed report that a later wave superseded: id -> lane file that closed it.
const SUPERSEDED = { "DAT-05.03": true, "SEC-08.05": true, "DAT-04.05": true, "DAT-09.01": true };

const baseId = (id) => (id.match(/^[A-Z]+-\d+\.\d+/) ?? [null])[0];
const ledgerPath = path.join(dir, "ledger.json");
const ledger = read(ledgerPath);
const byId = new Map(ledger.entries.map((e) => [e.id, e]));

const reports = new Map();
for (const f of fs.readdirSync(path.join(dir, "fixes")).sort()) {
  if (!f.endsWith(".json")) continue;
  for (const r of read(path.join(dir, "fixes", f))) {
    const id = baseId(r.id);
    if (!id || !byId.has(id)) continue;
    const list = reports.get(id) ?? [];
    list.push({ ...r, file: f.replace(/\.json$/, "") });
    reports.set(id, list);
  }
}

// Only the final acceptance reviews count. They were run on the merged branch
// after every rework, give one verdict per gap id, and re-check each high
// finding of the earlier per-lane reviews (`prior_high`).
const verdicts = new Map();
const openHigh = [];
for (const f of fs.readdirSync(path.join(dir, "reviews")).filter((f) => /^final-.*\.json$/.test(f)).sort()) {
  const review = read(path.join(dir, "reviews", f));
  for (const item of review.items ?? []) {
    const id = baseId(item.id ?? "");
    if (id) verdicts.set(id, [...(verdicts.get(id) ?? []), { verdict: item.verdict, file: f.replace(/\.json$/, "") }]);
  }
  for (const finding of review.findings ?? []) {
    if (finding.severity === "high") openHigh.push(`${f}: ${finding.id ?? ""} ${finding.file}:${finding.line}`);
  }
  for (const prior of review.prior_high ?? []) {
    if (prior.status !== "closed") openHigh.push(`${f}: prior high still ${prior.status}: ${prior.summary}`);
  }
}

const merged = (sha) => {
  try {
    execFileSync("git", ["-C", repo, "merge-base", "--is-ancestor", sha, head], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

const problems = [];
const changes = [];
for (const e of ledger.entries) {
  if (e.state !== "gap") continue;
  const rs = reports.get(e.id) ?? [];
  const fixed = rs.filter((r) => r.status === "fixed" && r.commit);
  const notFixed = rs.filter((r) => r.status === "not-fixed");
  const review = verdicts.get(e.id);
  if (OWNER[e.id]) {
    changes.push({ e, state: "owner-blocked", unblock: OWNER[e.id].unblock, fixed, review });
    continue;
  }
  if (rs.some((r) => r.status === "owner-only")) {
    problems.push(`${e.id}: reported owner-only but has no unblocker in OWNER`);
    continue;
  }
  if (!fixed.length && rs.some((r) => r.status === "false-gap")) {
    changes.push({ e, state: "verified", fixed: [], review, falseGap: rs.find((r) => r.status === "false-gap") });
    continue;
  }
  if (!fixed.length) {
    problems.push(`${e.id}: no fixed report (${rs.map((r) => `${r.file}:${r.status}`).join(", ") || "none"})`);
    continue;
  }
  if (notFixed.length && !SUPERSEDED[e.id]) problems.push(`${e.id}: also reported not-fixed by ${notFixed.map((r) => r.file).join(", ")}`);
  for (const r of fixed) if (!merged(r.commit)) problems.push(`${e.id}: commit ${r.commit.slice(0, 8)} (${r.file}) is not in HEAD`);
  if (!review) problems.push(`${e.id}: no final review verdict`);
  else for (const v of review) if (v.verdict !== "closed") problems.push(`${e.id}: ${v.file} says ${v.verdict}`);
  changes.push({ e, state: "fixed", fixed, review });
}
for (const h of openHigh) problems.push(`open high finding: ${h}`);

const count = (state) => ledger.entries.filter((e) => e.state === state).length + changes.filter((c) => c.state === state).length;
console.log(`HEAD ${head}`);
console.log(`after: verified ${count("verified")}, fixed ${count("fixed")}, owner-blocked ${count("owner-blocked")}, total ${ledger.entries.length}`);
console.log(problems.length ? `PROBLEMS (${problems.length}):\n  ${problems.join("\n  ")}` : "no problems");
if (!write) process.exit(problems.length ? 1 : 0);
if (problems.length) {
  console.error("refusing to write while problems remain");
  process.exit(1);
}

const short = (sha) => sha.slice(0, 8);
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const byCard = new Map();
for (const c of changes) {
  const { e } = c;
  e.state = c.state;
  if (c.fixed.length) {
    e.fix = {
      commits: [...new Set(c.fixed.map((r) => r.commit))],
      tests: [...new Set(c.fixed.map((r) => r.test).filter(Boolean))],
      reports: [...new Set(c.fixed.map((r) => `fixes/${r.file}.json`))],
      review: c.review ? c.review.map((v) => `reviews/${v.file}.json (${v.verdict})`).join("; ") : null,
      verified_at: head,
    };
    e.evidence.push(`Fixed in ${e.fix.commits.map(short).join(", ")}; proof: ${e.fix.tests.join("; ")}`);
  }
  if (c.state === "owner-blocked") e.unblock = c.unblock;
  if (c.falseGap) e.evidence.push(`Gap dropped as false: ${c.falseGap.proof}`);
  const list = byCard.get(e.card) ?? [];
  list.push(c);
  byCard.set(e.card, list);
}
ledger.finalized = { date: new Date().toISOString().slice(0, 10), commit: head };
fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 1)}\n`);

for (const [card, list] of byCard) {
  const file = path.join(dir, `${card}.md`);
  let text = fs.readFileSync(file, "utf8");
  const rows = [];
  for (const c of list) {
    const { e } = c;
    text = text.replace(new RegExp(`^\\| ${e.id.replace(".", "\\.")} \\| gap \\|`, "m"), `| ${e.id} | ${e.state} |`);
    rows.push(
      `| ${e.id} | ${e.state} | ${c.fixed.map((r) => `\`${short(r.commit)}\``).join(", ") || "none"} | ${cell(e.fix?.tests.join("; ") ?? "")} | ${cell(e.fix?.review ?? "")} | ${cell(c.state === "owner-blocked" ? e.unblock : "")} |`,
    );
  }
  text = `${text.trimEnd()}\n\n## Fixes in this run\n\nChecked on the merged branch at \`${head}\`. The Items table above keeps the verify-sweep evidence; this table records what changed after it.\n\n| ID | State | Commits | Proof | Independent review | Unblocker |\n|---|---|---|---|---|---|\n${rows.join("\n")}\n`;
  fs.writeFileSync(file, text);
}
console.log(`wrote ledger.json and ${byCard.size} card files`);
