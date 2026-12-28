import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { RollOption } from "@/src/core/schemas/rule-blocks/rollOptions";

/**
 * V4-211 (ADR 0190) — une option cochée au jet joue l'activation de SA fiche, telle que la fiche la porte :
 * une demande qui ne correspond à rien ne joue rien, et le jet part quand même. `activateFeature` simulé.
 */

vi.mock("server-only", () => ({}));
type Demande = { ruleKey: string; activationId: string; targetParticipantIds: string[]; callerIsGm: boolean };
const jouees: Demande[] = [];
let reponse: unknown;
vi.mock("@/src/server/services/featureActivation", () => ({
  activateFeature: async (_s: unknown, p: Demande) => {
    jouees.push(p);
    return reponse;
  },
}));

import { optionsAuJetALaTable } from "./optionsAuJet";

const option = (id: string, activation: string, plus: Partial<RollOption> = {}): RollOption => ({ id, label: { fr: `Option ${id}` }, rolls: ["weapon_attack"], asks: { kind: "activation", activation }, ...plus });

const fiche = {
  key: "lame-de-braise",
  rollOptions: [
    option("cible", "embraser"),
    option("soi", "s-echauffer"),
    option("zone", "vague"),
    option("feu", "embraser", { if_option: "feu" }),
    option("degats", "embraser", { rolls: ["weapon_damage"] }),
    option("mineur", "embraser", { rolls: ["spell_save"], spell: { max_level: 0 } }),
    { ...option("geste", "x"), asks: { kind: "gesture", gesture: "reckless" } } satisfies RollOption,
  ],
  activation: {
    activations: [
      { id: "embraser", targets: { kind: "creature" } },
      { id: "s-echauffer", targets: { kind: "self" } },
      { id: "vague", targets: { kind: "area" } },
    ],
  },
};
const contexte = (choices: Record<string, unknown> = {}) => ({ entityId: "pj", sheet: { features: [fiche] }, characterData: { choices } }) as unknown as CharacterActionContext;
const jouer = optionsAuJetALaTable({} as SupabaseClient<Database>, { campaignId: "camp", callerId: "u", callerIsGm: false, locale: "fr" });
const cochee = (o: string) => [{ rule: "lame-de-braise", option: o }];

beforeEach(() => {
  jouees.length = 0;
  reponse = { ok: true, changes: ["La cible brûle."] };
});

describe("optionsAuJetALaTable", () => {
  it("joue l'activation de la fiche contre la cible du jet, avec les droits de qui demande", async () => {
    const r = await jouer(contexte(), { cochees: cochee("cible"), rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    expect(jouees).toMatchObject([{ ruleKey: "lame-de-braise", activationId: "embraser", targetParticipantIds: ["orque"], callerIsGm: false }]);
    expect(r).toEqual({ faits: ["Option cible : La cible brûle."], annonces: [], joue: true });
  });
  it("une activation sur soi ne vise pas la cible du jet", async () => {
    await jouer(contexte(), { cochees: cochee("soi"), rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    expect(jouees[0]).toMatchObject({ activationId: "s-echauffer", targetParticipantIds: [] });
  });
  it.each([
    ["un geste du moteur, qui a sa propre voie", "geste"],
    ["une option des dégâts à l'attaque", "degats"],
    ["un choix que le personnage n'a pas fait", "feu"],
    ["une option que la fiche n'a pas", "inventee"],
  ])("ne joue rien pour %s", async (_, o) => {
    const r = await jouer(contexte(), { cochees: cochee(o), rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    expect(jouees).toEqual([]);
    expect(r).toMatchObject({ joue: false, faits: [expect.stringContaining("ne vaut pas pour ce jet")] });
  });
  it("ne joue rien pour une règle que le personnage n'a pas", async () => {
    const r = await jouer(contexte(), { cochees: [{ rule: "autre", option: "cible" }], rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    expect([jouees.length, r.joue]).toEqual([0, false]);
  });
  it("le choix fait ouvre l'option, et un filtre de sort lit le sort du jet", async () => {
    await jouer(contexte({ "lame-de-braise.voie": "feu" }), { cochees: cochee("feu"), rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    await jouer(contexte(), { cochees: cochee("mineur"), rolls: ["spell_save"], sort: { key: "boule", level: 3 }, cibleParticipantId: "orque" });
    await jouer(contexte(), { cochees: cochee("mineur"), rolls: ["spell_save"], sort: { key: "flammeche", level: 0 }, cibleParticipantId: "orque" });
    expect(jouees).toHaveLength(2);
  });
  it("une zone se joue depuis l'onglet Actions", async () => {
    const r = await jouer(contexte(), { cochees: cochee("zone"), rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    expect([jouees.length, r.faits[0]]).toEqual([0, expect.stringContaining("onglet Actions")]);
  });
  it("un refus se dit en clair, et l'option suivante se joue quand même", async () => {
    reponse = { ok: false, reason: "not_enough_resource" };
    const r = await jouer(contexte(), { cochees: [...cochee("cible"), ...cochee("soi")], rolls: ["weapon_attack"], cibleParticipantId: "orque" });
    expect(r).toMatchObject({ joue: false, faits: ["Option cible impossible (plus d'usage).", "Option soi impossible (plus d'usage)."] });
    expect(jouees).toHaveLength(2);
  });
});
