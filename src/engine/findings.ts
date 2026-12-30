import type { FengShuiReport } from "@/types/room";

/** Collapse findings that share a ruleId into one entry, merging affected ids. */
export function collapseFindings(findings: FengShuiReport["findings"]): FengShuiReport["findings"] {
  const out: FengShuiReport["findings"] = [];
  const byRule = new Map<string, FengShuiReport["findings"][number]>();
  for (const f of findings) {
    const existing = byRule.get(f.ruleId);
    if (existing) {
      for (const id of f.affectedItemIds) if (!existing.affectedItemIds.includes(id)) existing.affectedItemIds.push(id);
    } else {
      const copy = { ...f, affectedItemIds: [...f.affectedItemIds] };
      byRule.set(f.ruleId, copy);
      out.push(copy);
    }
  }
  return out;
}
