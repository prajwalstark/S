import { describe, expect, it } from "vitest";
import { isoToZonedLocal, zonedLocalToIso } from "./datetime";

describe("zoned date helpers", () => {
  it("interprets wall-clock time in the chosen zone", () => {
    expect(zonedLocalToIso("2026-12-24T18:00", "UTC")).toBe("2026-12-24T18:00:00.000Z");
    expect(zonedLocalToIso("2026-12-24T18:00", "America/New_York")).toBe("2026-12-24T23:00:00.000Z");
    expect(zonedLocalToIso("2026-12-24T18:00", "Asia/Kolkata")).toBe("2026-12-24T12:30:00.000Z");
    expect(zonedLocalToIso("2026-07-01T09:00", "Europe/Berlin")).toBe("2026-07-01T07:00:00.000Z");
  });

  it("round-trips back to the same wall-clock time", () => {
    for (const tz of ["UTC", "America/Los_Angeles", "Australia/Sydney", "Asia/Kathmandu"]) {
      expect(isoToZonedLocal(zonedLocalToIso("2026-12-24T18:30", tz), tz)).toBe("2026-12-24T18:30");
    }
  });
});
