// node docs/trello-acceptance/tools/build-status-page.mjs
// Writes STATUS-FOR-ZACH-DRAFT.md from ledger.json. A local draft: nothing
// here sends or publishes it.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ledger = JSON.parse(fs.readFileSync(path.join(dir, "ledger.json"), "utf8"));
const open = ledger.entries.filter((e) => !["verified", "fixed", "owner-blocked"].includes(e.state));
if (open.length) {
  console.error(`ledger still has ${open.length} unresolved items; finalize it first`);
  process.exit(1);
}

const title = (card) => fs.readFileSync(path.join(dir, `${card}.md`), "utf8").split("\n")[0].replace(/^# [A-Z]+-\d+ \| /, "");
const unblocker = (e) => (e.unblock ?? "").split(/[.:]/)[0].trim();
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const total = (state) => ledger.entries.filter((e) => e.state === state).length;

const cards = [];
for (const e of ledger.entries) {
  let card = cards.find((c) => c.id === e.card);
  if (!card) cards.push((card = { id: e.card, priority: e.priority, items: [] }));
  card.items.push(e);
}

const lines = [
  "# FuelWell board status: 45 cards, 306 checklist items",
  "",
  `Draft for Zach. Not sent. Built from \`ledger.json\` at commit \`${ledger.finalized?.commit ?? "unknown"}\` on ${ledger.finalized?.date ?? "unknown"}.`,
  "",
  "## Totals",
  "",
  "| State | Items | Meaning |",
  "|---|---|---|",
  `| Verified | ${total("verified")} | Checked in this pass by a test that ran or by reading the code path. |`,
  `| Fixed | ${total("fixed")} | Was missing or wrong. Changed in this pass, with a test, and checked by a second reviewer. |`,
  `| Needs an owner | ${total("owner-blocked")} | The local part is proven. The rest needs a hosted service, a real phone, a paid call or a decision. |`,
  "",
  "Nothing in this pass was pushed, deployed or run against a hosted database, a live provider or a real phone. No card is called done on the strength of a mock.",
  "",
  "## By card",
  "",
  "| Card | Priority | Title | Verified | Fixed | Needs an owner | What the open part needs |",
  "|---|---|---|---|---|---|---|",
];
for (const c of cards) {
  const n = (state) => c.items.filter((e) => e.state === state).length;
  const needs = [...new Set(c.items.filter((e) => e.state === "owner-blocked").map(unblocker))];
  lines.push(`| [${c.id}](${c.id}.md) | ${c.priority} | ${cell(title(c.id))} | ${n("verified")} | ${n("fixed")} | ${n("owner-blocked")} | ${cell(needs.join("; ")) || "Nothing"} |`);
}

lines.push("", "## What was fixed", "", "| Item | Card | What the checklist asks | Commits |", "|---|---|---|---|");
for (const e of ledger.entries.filter((e) => e.state === "fixed")) {
  lines.push(`| ${e.id} | ${e.card} | ${cell(e.text)} | ${e.fix.commits.map((s) => `\`${s.slice(0, 8)}\``).join(", ")} |`);
}

lines.push("", "## What needs an owner, grouped by the one thing that unblocks it", "");
const groups = new Map();
for (const e of ledger.entries.filter((e) => e.state === "owner-blocked")) {
  const key = unblocker(e);
  groups.set(key, [...(groups.get(key) ?? []), e]);
}
for (const [key, items] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
  lines.push(`### ${key} (${items.length})`, "", "| Item | What the checklist asks |", "|---|---|");
  for (const e of items) lines.push(`| ${e.id} | ${cell(e.text)} |`);
  lines.push("");
}

const out = path.join(dir, "STATUS-FOR-ZACH-DRAFT.md");
fs.writeFileSync(out, `${lines.join("\n").trimEnd()}\n`);
console.log(`wrote ${out}: ${cards.length} cards, ${ledger.entries.length} items`);
