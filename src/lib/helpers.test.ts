import { describe, expect, it } from "vitest";
import { auditLabel, auditSummary, auditTone } from "./audit-format";
import { parseInviteInput } from "./invite-link";
import { createAccountSchema, generateTempPassword } from "./validation/admin";
import { passwordSchema } from "./validation/common";

const code = "a".repeat(32) + "0123456789abcdef0123456789abcdef";

describe("parseInviteInput", () => {
  it("accepts full share and invitation links", () => {
    expect(parseInviteInput(`https://santa.example.com/join/${code}`)).toBe(`/join/${code}`);
    expect(parseInviteInput(`https://santa.example.com/invite/${code}?utm=x`)).toBe(`/invite/${code}`);
  });
  it("accepts a bare code", () => {
    expect(parseInviteInput(`  ${code} `)).toBe(`/join/${code}`);
  });
  it("rejects anything else, including off-site redirects", () => {
    expect(parseInviteInput("")).toBeNull();
    expect(parseInviteInput("hello")).toBeNull();
    expect(parseInviteInput("https://evil.example.com/")).toBeNull();
    expect(parseInviteInput(`/join/${code}/../../evil`)).toBe(`/join/${code}`);
  });
});

describe("generateTempPassword", () => {
  it("always satisfies the password policy and is unpredictable", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const p = generateTempPassword();
      expect(passwordSchema.safeParse(p).success).toBe(true);
      seen.add(p);
    }
    expect(seen.size).toBe(500);
  });
});

describe("createAccountSchema", () => {
  const base = { fullName: "Aunt Mary", username: "aunt.mary", tempPassword: "Snowfall-2026", status: "active" as const };
  it("lets guests skip the email", () => {
    expect(createAccountSchema.safeParse({ ...base, accountType: "guest", email: "" }).success).toBe(true);
  });
  it("requires an email for administrators and regular users", () => {
    expect(createAccountSchema.safeParse({ ...base, accountType: "admin", email: "" }).success).toBe(false);
    expect(createAccountSchema.safeParse({ ...base, accountType: "participant", email: "mary@example.com" }).success).toBe(true);
  });
  it("enforces the password rules", () => {
    expect(createAccountSchema.safeParse({ ...base, accountType: "guest", tempPassword: "short1" }).success).toBe(false);
    expect(createAccountSchema.safeParse({ ...base, accountType: "guest", tempPassword: "onlyletterslong" }).success).toBe(false);
  });
  it("rejects unknown account types (no self-chosen roles)", () => {
    expect(createAccountSchema.safeParse({ ...base, accountType: "superuser", email: "x@example.com" }).success).toBe(false);
  });
});

describe("audit formatting", () => {
  it("labels and colours actions", () => {
    expect(auditLabel("assignment.override_published")).toBe("Staged overrides published");
    expect(auditLabel("something.brand_new")).toBe("Brand new");
    expect(auditTone("admin.login_failed")).toBe("red");
    expect(auditTone("assignment.changed")).toBe("gold");
  });
  it("summarises assignment changes without leaking anything but names", () => {
    const summary = auditSummary({
      action: "assignment.changed",
      details: { published: false, changes: [{ giver: "Alice", previous: "Bob", new: "Dave" }] },
    });
    expect(summary).toBe("Alice: Bob → Dave · staged privately");
  });
});
