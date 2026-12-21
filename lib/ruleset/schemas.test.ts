import { describe, expect, it } from "vitest";
import { syncRulesetCopyEntrySchema } from "./schemas";

describe("syncRulesetCopyEntrySchema (AG-18)", () => {
  const ok = { rulesetId: "11111111-1111-4111-8111-111111111111", entryKey: "arc", take: true, digest: "037a04bfc92a38ceca3afc5da33870cc" };
  it("accepte un choix complet, et une règle retirée sans empreinte", () => {
    expect(syncRulesetCopyEntrySchema.safeParse(ok).success).toBe(true);
    expect(syncRulesetCopyEntrySchema.safeParse({ ...ok, digest: null }).success).toBe(true);
  });
  it("refuse une empreinte qui n'est pas un md5, ou un choix absent", () => {
    expect(syncRulesetCopyEntrySchema.safeParse({ ...ok, digest: "x" }).success).toBe(false);
    expect(syncRulesetCopyEntrySchema.safeParse({ ...ok, take: undefined }).success).toBe(false);
  });
});
