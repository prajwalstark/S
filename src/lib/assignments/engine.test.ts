import { describe, expect, it } from "vitest";
import {
  DrawError,
  cycles,
  drawAssignments,
  reassignWithSwap,
  validateAssignments,
  type Pair,
  type Participant,
} from "./engine";

function people(n: number): Participant[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Person ${i}` }));
}

/** Small deterministic PRNG (mulberry32) for reproducible tests. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertValid(ps: Participant[], mapping: Pair[], exclusions: [string, string][] = [], locked: Pair[] = []) {
  expect(validateAssignments({ participants: ps, exclusions, locked }, mapping)).toEqual([]);
  expect(mapping).toHaveLength(ps.length);
  expect(new Set(mapping.map((m) => m.giver)).size).toBe(ps.length);
  expect(new Set(mapping.map((m) => m.receiver)).size).toBe(ps.length);
  for (const m of mapping) expect(m.giver).not.toBe(m.receiver);
}

describe("drawAssignments", () => {
  it("produces a valid derangement for many group sizes", () => {
    for (let n = 3; n <= 60; n++) {
      const ps = people(n);
      for (let s = 0; s < 5; s++) assertValid(ps, drawAssignments({ participants: ps, random: seeded(n * 100 + s) }));
    }
  });

  it("works with the default cryptographic random source", () => {
    const ps = people(12);
    assertValid(ps, drawAssignments({ participants: ps }));
  });

  it("prefers a single cycle when possible", () => {
    const ps = people(10);
    for (let s = 0; s < 20; s++) {
      const mapping = drawAssignments({ participants: ps, random: seeded(s) });
      expect(cycles(mapping)).toHaveLength(1);
    }
  });

  it("respects exclusions in both directions", () => {
    const ps = people(8);
    const exclusions: [string, string][] = [["p0", "p1"], ["p2", "p3"], ["p4", "p5"], ["p6", "p7"]];
    for (let s = 0; s < 50; s++) {
      const mapping = drawAssignments({ participants: ps, exclusions, random: seeded(s) });
      assertValid(ps, mapping, exclusions);
      for (const [a, b] of exclusions) {
        expect(mapping.find((m) => m.giver === a)!.receiver).not.toBe(b);
        expect(mapping.find((m) => m.giver === b)!.receiver).not.toBe(a);
      }
    }
  });

  it("solves dense but feasible constraint sets", () => {
    // p0 may only give to p1; everyone else is unconstrained.
    const ps = people(6);
    const exclusions: [string, string][] = [["p0", "p2"], ["p0", "p3"], ["p0", "p4"], ["p0", "p5"]];
    const mapping = drawAssignments({ participants: ps, exclusions, random: seeded(7) });
    assertValid(ps, mapping, exclusions);
    expect(mapping.find((m) => m.giver === "p0")!.receiver).toBe("p1");
  });

  it("explains impossible constraints", () => {
    const ps = people(3);
    expect(() => drawAssignments({ participants: ps, exclusions: [["p0", "p1"], ["p0", "p2"]] })).toThrow(DrawError);
    expect(() => drawAssignments({ participants: ps, exclusions: [["p0", "p1"], ["p0", "p2"]] })).toThrow(/Person 0/);
  });

  it("rejects groups that are too small", () => {
    expect(() => drawAssignments({ participants: people(2) })).toThrow(/At least 3/);
  });

  it("keeps locked pairs while redrawing everyone else", () => {
    const ps = people(9);
    const locked: Pair[] = [{ giver: "p0", receiver: "p5" }, { giver: "p3", receiver: "p1" }];
    for (let s = 0; s < 40; s++) {
      const mapping = drawAssignments({ participants: ps, locked, random: seeded(s) });
      assertValid(ps, mapping, [], locked);
      expect(mapping.find((m) => m.giver === "p0")!.receiver).toBe("p5");
      expect(mapping.find((m) => m.giver === "p3")!.receiver).toBe("p1");
    }
  });

  it("rejects inconsistent locked pairs", () => {
    const ps = people(4);
    expect(() =>
      drawAssignments({ participants: ps, locked: [{ giver: "p0", receiver: "p1" }, { giver: "p2", receiver: "p1" }] }),
    ).toThrow(DrawError);
  });

  it("covers every single-cycle arrangement over many draws (no obvious bias)", () => {
    const ps = people(4);
    const seen = new Map<string, number>();
    for (let s = 0; s < 3000; s++) {
      const mapping = drawAssignments({ participants: ps, random: seeded(s) });
      const key = mapping.sort((a, b) => a.giver.localeCompare(b.giver)).map((m) => m.receiver).join(",");
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    // 4 people have (4-1)! = 6 distinct single cycles.
    expect(seen.size).toBe(6);
    for (const count of seen.values()) expect(count).toBeGreaterThan(3000 / 6 / 2);
  });

  it("falls back to multiple cycles when a single circle is impossible", () => {
    // Couples who may only swap within the other couple pairs. With these
    // exclusions a valid draw exists but not necessarily a single cycle.
    const ps = people(4);
    const exclusions: [string, string][] = [["p0", "p2"], ["p1", "p3"], ["p0", "p3"]];
    const mapping = drawAssignments({ participants: ps, exclusions, random: seeded(3) });
    assertValid(ps, mapping, exclusions);
  });
});

describe("validateAssignments", () => {
  const ps = people(4);
  const good: Pair[] = [
    { giver: "p0", receiver: "p1" },
    { giver: "p1", receiver: "p2" },
    { giver: "p2", receiver: "p3" },
    { giver: "p3", receiver: "p0" },
  ];

  it("accepts a valid cycle", () => {
    expect(validateAssignments({ participants: ps }, good)).toEqual([]);
  });

  it("flags self assignment and the knock-on gaps", () => {
    const bad = good.map((m) => (m.giver === "p0" ? { ...m, receiver: "p0" } : m));
    const kinds = validateAssignments({ participants: ps }, bad).map((i) => i.kind);
    expect(kinds).toContain("self");
    expect(kinds).toContain("duplicate_receiver");
    expect(kinds).toContain("missing_receiver");
  });

  it("flags missing givers and unknown people", () => {
    const kinds = validateAssignments({ participants: ps }, [...good.slice(1), { giver: "zz", receiver: "p1" }]).map((i) => i.kind);
    expect(kinds).toContain("missing_giver");
    expect(kinds).toContain("unknown_participant");
  });

  it("flags excluded pairs", () => {
    const issues = validateAssignments({ participants: ps, exclusions: [["p1", "p0"]] }, good);
    expect(issues.map((i) => i.kind)).toEqual(["excluded"]);
  });

  it("flags changes to locked rows", () => {
    const issues = validateAssignments({ participants: ps, locked: [{ giver: "p0", receiver: "p2" }] }, good);
    expect(issues.map((i) => i.kind)).toEqual(["locked_changed"]);
  });
});

describe("reassignWithSwap", () => {
  it("swaps recipients so the mapping stays a permutation", () => {
    const mapping: Pair[] = [
      { giver: "a", receiver: "b" },
      { giver: "b", receiver: "c" },
      { giver: "c", receiver: "d" },
      { giver: "d", receiver: "a" },
    ];
    const next = reassignWithSwap(mapping, "a", "d");
    expect(next.find((m) => m.giver === "a")!.receiver).toBe("d");
    expect(next.find((m) => m.giver === "c")!.receiver).toBe("b");
    const ps = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));
    expect(validateAssignments({ participants: ps }, next)).toEqual([]);
    expect(cycles(next).map((c) => c.length).sort()).toEqual([2, 2]);
  });
});
