import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { AiProvider } from "./provider";

/**
 * V3.2-270 — Un faux fournisseur : la seconde tentative reçoit les erreurs de
 * la première, une citation inventée est refusée, et deux échecs rendent la
 * main avec leurs raisons. Rien n'est écrit ici (règle 9).
 */

let reponses: unknown[] = [];
let messagesVus: { role: string; content: string }[][] = [];
vi.mock("server-only", () => ({}));
vi.mock("./callAi", () => ({
  runAiCompletion: async (_s: unknown, _p: unknown, _c: unknown, req: { messages: { role: string; content: string }[] }) => {
    messagesVus.push([...req.messages]);
    const r = reponses[messagesVus.length - 1];
    if (r === "texte") return { text: "Voici les briques…", toolCalls: [], inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
    return { text: "", toolCalls: [{ name: "propose_rule_bricks", input: r }], inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  },
}));

const { proposeRuleBricksFromText } = await import("./ruleBricks");
const supabase = {} as SupabaseClient<Database>;
const provider = { model: "faux" } as AiProvider;
const TEXTE = "Une fois par repos long, vous pouvez entrer en rage par une action Bonus.";
const input = {
  name: "Rage",
  entryKey: "rage",
  ruleText: TEXTE,
  resources: [],
  conditions: [],
  knownResourceKeys: new Set<string>(),
  knownConditionKeys: new Set<string>(),
  knownEntryKeys: new Set<string>(),
};
const bon = { resources: { resources: [{ key: "rage", label: { fr: "Rage" }, max: { op: "num", value: 1 }, recharge: "long_rest", passage: "Une fois par repos long" }] } };
const citationInventee = { resources: { resources: [{ ...bon.resources.resources[0], passage: "Deux fois par jour" }] } };

beforeEach(() => {
  reponses = [];
  messagesVus = [];
});

describe("proposeRuleBricksFromText", () => {
  it("accepte une proposition qui tient du premier coup", async () => {
    reponses = [bon];
    const out = await proposeRuleBricksFromText(supabase, provider, { userId: "u" }, input);
    expect(out.ok).toBe(true);
    expect(messagesVus).toHaveLength(1);
    expect(messagesVus[0]![1]!.content).toContain(`<regle>\n${TEXTE}\n</regle>`);
  });

  it("renvoie au modèle une citation inventée, puis accepte sa correction", async () => {
    reponses = [citationInventee, bon];
    const out = await proposeRuleBricksFromText(supabase, provider, { userId: "u" }, input);
    expect(out.ok).toBe(true);
    expect(messagesVus).toHaveLength(2);
    expect(messagesVus[1]!.at(-1)!.content).toContain("ne figure pas mot pour mot");
  });

  it("rend la main après deux échecs, avec les raisons", async () => {
    reponses = ["texte", { resources: { resources: [{ key: "rage" }] } }];
    const out = await proposeRuleBricksFromText(supabase, provider, { userId: "u" }, input);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.problems.length).toBeGreaterThan(0);
    expect(messagesVus[1]!.at(-1)!.content).toContain("appeler l'outil");
  });
});
