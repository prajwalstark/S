/**
 * Secret Santa assignment engine.
 *
 * A valid draw is a permutation of the participants with no fixed points
 * (nobody draws themself), in which no excluded pair draws each other and any
 * locked pairs are preserved. Every such permutation decomposes into one or
 * more cycles of length ≥ 2, which is exactly the "valid complete cycle or set
 * of cycles" the exchange requires.
 *
 * Strategy
 *  1. Prefer one big circle (A → B → C → … → A) via randomized backtracking
 *     with a step budget — the most "magical" exchange shape.
 *  2. Otherwise find any perfect matching on the allowed giver→receiver graph
 *     (randomized Kuhn's algorithm), then shuffle it with random valid swaps so
 *     the result is not biased toward the search order.
 *  3. If no perfect matching exists the constraints are impossible; we explain why.
 *
 * The same rules are enforced again, authoritatively, inside Postgres
 * (`assignment_mapping_errors`) before anything is written.
 */

export type Pair = { giver: string; receiver: string };
export type Participant = { id: string; name: string };
export type ExclusionPair = readonly [string, string];

export type DrawInput = {
  participants: Participant[];
  exclusions?: ExclusionPair[];
  /** Pairs that must be kept exactly as they are (locked assignments). */
  locked?: Pair[];
  /** Injected for deterministic tests. Defaults to crypto-strength randomness. */
  random?: () => number;
  /** Try to form a single cycle first (default true). */
  preferSingleCycle?: boolean;
};

export type IssueKind =
  | "too_few"
  | "unknown_participant"
  | "duplicate_giver"
  | "missing_giver"
  | "duplicate_receiver"
  | "missing_receiver"
  | "self"
  | "excluded"
  | "locked_changed";

export type AssignmentIssue = {
  kind: IssueKind;
  message: string;
  participantIds: string[];
};

export class DrawError extends Error {
  constructor(message: string, public readonly issues: AssignmentIssue[] = []) {
    super(message);
    this.name = "DrawError";
  }
}

export const MIN_PARTICIPANTS = 3;

/** Uniform float in [0, 1) from the Web Crypto API (Node 20+ and browsers). */
export function secureRandom(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] / 0x1_0000_0000;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function exclusionKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function buildExclusionSet(exclusions: ExclusionPair[] = []) {
  const set = new Set<string>();
  for (const [a, b] of exclusions) set.add(exclusionKey(a, b));
  return set;
}

export function isExcluded(set: Set<string>, a: string, b: string) {
  return set.has(exclusionKey(a, b));
}

/* ───────────────────────────── Validation ───────────────────────────── */

export type ValidationContext = {
  participants: Participant[];
  exclusions?: ExclusionPair[];
  /** Current locked pairs: giver → receiver that must not change. */
  locked?: Pair[];
};

export function validateAssignments(ctx: ValidationContext, mapping: Pair[]): AssignmentIssue[] {
  const issues: AssignmentIssue[] = [];
  const names = new Map(ctx.participants.map((p) => [p.id, p.name]));
  const name = (id: string) => names.get(id) ?? "Unknown participant";
  const list = (ids: string[]) => ids.map(name).join(", ");
  const ids = new Set(ctx.participants.map((p) => p.id));
  const excluded = buildExclusionSet(ctx.exclusions);

  if (ctx.participants.length < MIN_PARTICIPANTS) {
    issues.push({ kind: "too_few", message: `At least ${MIN_PARTICIPANTS} participants are needed for a Secret Santa draw.`, participantIds: [] });
  }

  const unknown = [...new Set(mapping.flatMap((m) => [m.giver, m.receiver]).filter((id) => !ids.has(id)))];
  if (unknown.length) {
    issues.push({ kind: "unknown_participant", message: `Not an active participant of this exchange: ${unknown.length} unknown id(s).`, participantIds: unknown });
  }

  const giverCount = new Map<string, number>();
  const receiverCount = new Map<string, number>();
  for (const m of mapping) {
    giverCount.set(m.giver, (giverCount.get(m.giver) ?? 0) + 1);
    receiverCount.set(m.receiver, (receiverCount.get(m.receiver) ?? 0) + 1);
  }

  const dupGivers = [...giverCount].filter(([, n]) => n > 1).map(([id]) => id);
  if (dupGivers.length) issues.push({ kind: "duplicate_giver", message: `Assigned more than one recipient: ${list(dupGivers)}.`, participantIds: dupGivers });

  const missingGivers = ctx.participants.filter((p) => !giverCount.has(p.id)).map((p) => p.id);
  if (missingGivers.length) issues.push({ kind: "missing_giver", message: `Has no recipient: ${list(missingGivers)}.`, participantIds: missingGivers });

  const dupReceivers = [...receiverCount].filter(([, n]) => n > 1).map(([id]) => id);
  if (dupReceivers.length) issues.push({ kind: "duplicate_receiver", message: `Would receive more than one gift: ${list(dupReceivers)}.`, participantIds: dupReceivers });

  const missingReceivers = ctx.participants.filter((p) => !receiverCount.has(p.id)).map((p) => p.id);
  if (missingReceivers.length) issues.push({ kind: "missing_receiver", message: `Would not receive a gift: ${list(missingReceivers)}.`, participantIds: missingReceivers });

  const selfies = mapping.filter((m) => m.giver === m.receiver).map((m) => m.giver);
  if (selfies.length) issues.push({ kind: "self", message: `Cannot be their own Secret Santa: ${list(selfies)}.`, participantIds: selfies });

  const excludedPairs = mapping.filter((m) => m.giver !== m.receiver && isExcluded(excluded, m.giver, m.receiver));
  if (excludedPairs.length) {
    issues.push({
      kind: "excluded",
      message: `Excluded pairs cannot draw each other: ${excludedPairs.map((m) => `${name(m.giver)} → ${name(m.receiver)}`).join(", ")}.`,
      participantIds: excludedPairs.flatMap((m) => [m.giver, m.receiver]),
    });
  }

  if (ctx.locked?.length) {
    const byGiver = new Map(mapping.map((m) => [m.giver, m.receiver]));
    const changed = ctx.locked.filter((l) => byGiver.get(l.giver) !== l.receiver).map((l) => l.giver);
    if (changed.length) issues.push({ kind: "locked_changed", message: `Locked assignments cannot change: ${list(changed)}.`, participantIds: changed });
  }

  return issues;
}

/** Splits a valid mapping into its cycles, e.g. [[A,B,C],[D,E]] for A→B→C→A, D→E→D. */
export function cycles(mapping: Pair[]): string[][] {
  const next = new Map(mapping.map((m) => [m.giver, m.receiver]));
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const cycle: string[] = [];
    let cur: string | undefined = start;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur);
      cycle.push(cur);
      cur = next.get(cur);
    }
    result.push(cycle);
  }
  return result;
}

/* ─────────────────────────────── Drawing ─────────────────────────────── */

export function drawAssignments(input: DrawInput): Pair[] {
  const random = input.random ?? secureRandom;
  const participants = input.participants;
  const locked = input.locked ?? [];
  const excluded = buildExclusionSet(input.exclusions);
  const ids = participants.map((p) => p.id);
  const idSet = new Set(ids);

  if (participants.length < MIN_PARTICIPANTS) {
    throw new DrawError(`At least ${MIN_PARTICIPANTS} participants are needed to draw names.`);
  }
  if (idSet.size !== ids.length) throw new DrawError("Each participant must appear only once.");

  // Locked pairs must themselves be consistent before we build around them.
  const lockedIssues = validatePartial(participants, excluded, locked);
  if (lockedIssues.length) throw new DrawError("The locked assignments conflict with each other.", lockedIssues);

  const lockedGivers = new Set(locked.map((l) => l.giver));
  const lockedReceivers = new Set(locked.map((l) => l.receiver));
  const freeGivers = ids.filter((id) => !lockedGivers.has(id));
  const freeReceivers = ids.filter((id) => !lockedReceivers.has(id));

  const allowed = (g: string, r: string) => g !== r && !isExcluded(excluded, g, r);

  // Every free giver needs at least one option — give a precise explanation if not.
  const name = (id: string) => participants.find((p) => p.id === id)?.name ?? id;
  for (const g of freeGivers) {
    if (!freeReceivers.some((r) => allowed(g, r))) {
      throw new DrawError(
        `${name(g)} has nobody left they are allowed to draw. Remove an exclusion or add more people.`,
      );
    }
  }

  if ((input.preferSingleCycle ?? true) && locked.length === 0) {
    const cycle = findSingleCycle(ids, allowed, random);
    if (cycle) return cycle;
  }

  const matching = findPerfectMatching(freeGivers, freeReceivers, allowed, random);
  if (!matching) {
    throw new DrawError(
      "These exclusion rules make a fair draw impossible — someone would be left without a match. Try removing an exclusion.",
    );
  }

  // Random valid 2-swaps decorrelate the result from the search order.
  const pairs = shuffleMatching(matching, allowed, random);
  const result = [...locked.map((l) => ({ ...l })), ...pairs];

  const issues = validateAssignments({ participants, exclusions: input.exclusions, locked }, result);
  if (issues.length) throw new DrawError("Could not produce a valid draw.", issues);
  return result;
}

function validatePartial(participants: Participant[], excluded: Set<string>, locked: Pair[]): AssignmentIssue[] {
  const ids = new Set(participants.map((p) => p.id));
  const issues: AssignmentIssue[] = [];
  const givers = new Set<string>();
  const receivers = new Set<string>();
  for (const l of locked) {
    if (!ids.has(l.giver) || !ids.has(l.receiver)) {
      issues.push({ kind: "unknown_participant", message: "A locked assignment refers to someone not in this exchange.", participantIds: [l.giver, l.receiver] });
    }
    if (l.giver === l.receiver) issues.push({ kind: "self", message: "A locked assignment points to the same person.", participantIds: [l.giver] });
    if (givers.has(l.giver)) issues.push({ kind: "duplicate_giver", message: "Two locked assignments share a giver.", participantIds: [l.giver] });
    if (receivers.has(l.receiver)) issues.push({ kind: "duplicate_receiver", message: "Two locked assignments share a recipient.", participantIds: [l.receiver] });
    if (isExcluded(excluded, l.giver, l.receiver)) issues.push({ kind: "excluded", message: "A locked assignment breaks an exclusion rule.", participantIds: [l.giver, l.receiver] });
    givers.add(l.giver);
    receivers.add(l.receiver);
  }
  return issues;
}

/** Randomized DFS for a Hamiltonian cycle under the `allowed` relation, with a step budget. */
function findSingleCycle(ids: string[], allowed: (g: string, r: string) => boolean, random: () => number): Pair[] | null {
  const n = ids.length;
  // Fast path: random orders usually work when constraints are sparse.
  for (let attempt = 0; attempt < 60; attempt++) {
    const order = shuffle(ids, random);
    let ok = true;
    for (let i = 0; i < n && ok; i++) ok = allowed(order[i], order[(i + 1) % n]);
    if (ok) return order.map((g, i) => ({ giver: g, receiver: order[(i + 1) % n] }));
  }

  // Backtracking search with a hard budget so dense constraints stay fast.
  let budget = 20_000;
  const start = ids[Math.floor(random() * n)];
  const path = [start];
  const used = new Set([start]);

  const dfs = (): boolean => {
    if (--budget <= 0) return false;
    const last = path[path.length - 1];
    if (path.length === n) return allowed(last, start);
    for (const next of shuffle(ids, random)) {
      if (used.has(next) || !allowed(last, next)) continue;
      used.add(next);
      path.push(next);
      if (dfs()) return true;
      path.pop();
      used.delete(next);
      if (budget <= 0) return false;
    }
    return false;
  };

  if (!dfs()) return null;
  return path.map((g, i) => ({ giver: g, receiver: path[(i + 1) % n] }));
}

/** Kuhn's augmenting-path bipartite matching with randomized orders. */
function findPerfectMatching(
  givers: string[],
  receivers: string[],
  allowed: (g: string, r: string) => boolean,
  random: () => number,
): Pair[] | null {
  if (givers.length !== receivers.length) return null;
  const adjacency = new Map(givers.map((g) => [g, shuffle(receivers.filter((r) => allowed(g, r)), random)]));
  const matchOfReceiver = new Map<string, string>();

  const tryAugment = (g: string, visited: Set<string>): boolean => {
    for (const r of adjacency.get(g) ?? []) {
      if (visited.has(r)) continue;
      visited.add(r);
      const current = matchOfReceiver.get(r);
      if (current === undefined || tryAugment(current, visited)) {
        matchOfReceiver.set(r, g);
        return true;
      }
    }
    return false;
  };

  // Most-constrained givers first improves success on dense constraint sets.
  const order = shuffle(givers, random).sort((a, b) => (adjacency.get(a)!.length - adjacency.get(b)!.length));
  for (const g of order) {
    if (!tryAugment(g, new Set())) return null;
  }
  return [...matchOfReceiver].map(([receiver, giver]) => ({ giver, receiver }));
}

function shuffleMatching(pairs: Pair[], allowed: (g: string, r: string) => boolean, random: () => number): Pair[] {
  const result = pairs.map((p) => ({ ...p }));
  const n = result.length;
  if (n < 2) return result;
  const iterations = n * 12;
  for (let k = 0; k < iterations; k++) {
    const i = Math.floor(random() * n);
    const j = Math.floor(random() * n);
    if (i === j) continue;
    const a = result[i];
    const b = result[j];
    if (allowed(a.giver, b.receiver) && allowed(b.giver, a.receiver)) {
      [a.receiver, b.receiver] = [b.receiver, a.receiver];
    }
  }
  return result;
}

/**
 * Admin helper: change one giver's recipient and repair the mapping with a swap,
 * so the result stays a permutation. Returns the new mapping (not yet validated).
 */
export function reassignWithSwap(mapping: Pair[], giver: string, newReceiver: string): Pair[] {
  const next = mapping.map((m) => ({ ...m }));
  const target = next.find((m) => m.giver === giver);
  if (!target) return next;
  const previous = target.receiver;
  if (previous === newReceiver) return next;
  const other = next.find((m) => m.receiver === newReceiver && m.giver !== giver);
  target.receiver = newReceiver;
  if (other) other.receiver = previous;
  return next;
}
