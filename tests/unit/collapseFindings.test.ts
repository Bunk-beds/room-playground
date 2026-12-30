import { describe, expect, it } from "vitest";
import { collapseFindings } from "@/engine/findings";
import type { FengShuiFinding } from "@/types/room";

const f = (ruleId: string, ids: string[], title = "t"): FengShuiFinding => ({
  ruleId,
  source: "deterministic",
  severity: "warning",
  title,
  explanation: "e",
  affectedItemIds: ids,
});

describe("collapseFindings", () => {
  it("merges findings with the same ruleId and keeps distinct rules", () => {
    const out = collapseFindings([f("erg.overlap", ["a", "b"]), f("erg.overlap", ["b", "c"]), f("fs.coffin", ["a"])]);
    expect(out).toHaveLength(2);
    expect(out[0]!.affectedItemIds).toEqual(["a", "b", "c"]);
    expect(out[1]!.ruleId).toBe("fs.coffin");
  });

  it("does not mutate the input", () => {
    const input = [f("r", ["a"])];
    collapseFindings([...input, f("r", ["b"])]);
    expect(input[0]!.affectedItemIds).toEqual(["a"]);
  });
});
