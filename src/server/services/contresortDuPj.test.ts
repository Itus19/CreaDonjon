import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const ecritsDirects: { bearer: unknown; payload: { sortVole?: unknown } }[] = [];
const ecritsSignes: unknown[] = [];
const patchs: unknown[] = [];
let d20 = 3;
vi.mock("@/src/server/repos/activeEffects", () => ({ insertFeatureEffect: async (_s: unknown, e: { bearer: unknown; payload: { sortVole?: unknown } }) => void ecritsDirects.push(e) }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async (_s: unknown, p: { changes: unknown[] }) => void ecritsSignes.push(...p.changes) }));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ resources: {}, spell_slots_used: {}, pact_slots_used: 0 }),
  applyRuntimeStateChange: async (_s: unknown, p: { patch: unknown }) => void patchs.push(p.patch),
}));
vi.mock("@/src/server/services/spellActivations", () => ({ loadSpellActivations: async () => ({}) }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => d20 - 1 } }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
vi.mock("@/src/server/services/npcSpellCasting", () => ({ bonusDeFicheAllegee: () => () => 0 }));

const { contrerLeSortDUnPnj } = await import("./contresortDuPj");
const supabase = {} as SupabaseClient<Database>;

/** Une aptitude inventée qui annule le sort pour soi et le vole. */
const voleur = {
  key: "voleur-test",
  activation: {
    activations: [
      {
        id: "voler",
        label: { fr: "Voleur" },
        cost: { action: "reaction", resources: [{ key: "voleur-test", amount: { op: "num", value: 1 } }] },
        trigger: { on: "event", event: "spell_cast", subject: "enemy", targets_self: true },
        effects: [],
        event_operations: [{ op: "cancel", scope: "self", save: { ability: "spellcasting", dc: { op: "ref", name: "spell_save_dc" } }, steal_spell: { hours: 8 } }],
      },
    ],
  },
};
const ctx = {
  entityId: "pj",
  entityName: "Ysolde",
  characterData: { choices: {} },
  sheet: { features: [voleur], resources: [{ key: "voleur-test", max: 1 }], spellcasting: { saveDc: 14, slots: { 1: 4, 2: 2 } } },
} as unknown as CharacterActionContext;
const pnj = { id: "g1", entity_id: null, label: "Le mage", conditions: [] } as unknown as CombatParticipantRow;
const base = { ctx, campaignId: "camp", callerId: "u", regle: "voleur-test", label: "Voleur", pnj, sortNom: "un sort", bonusDuPnj: () => 2, caracIncantation: "int" as const };

beforeEach(() => {
  ecritsDirects.length = 0;
  ecritsSignes.length = 0;
  patchs.length = 0;
  d20 = 3;
});

describe("V4-197 — une aptitude qui annule le sort pour soi et le vole", () => {
  it("échec du lanceur : sans effet sur le personnage, la ressource payée, le sort volé sous son vrai nom des deux côtés", async () => {
    const r = await contrerLeSortDUnPnj(supabase, { ...base, sort: { cle: "hold-person", niveau: 2, nom: "Immobilisation de personne" } });
    expect(r).toMatchObject({ annule: true, seulSurSoi: true });
    expect(r.faits.join(" ")).toContain("sauvegarde d'Intelligence de Le mage");
    expect(r.faits.join(" ")).toContain("vole Immobilisation de personne");
    expect(patchs).toEqual([{ resources: { "voleur-test": 1 } }]);
    expect(ecritsDirects.map((e) => e.payload.sortVole)).toEqual([{ cle: "hold-person", vers: "voleur" }, { cle: "hold-person", vers: "vole" }]);
  });

  it("au nom d'une joueuse : la ligne du lanceur s'écrit par le changement signé", async () => {
    await contrerLeSortDUnPnj(supabase, { ...base, sort: { cle: "hold-person", niveau: 2 }, peutEcrireLePnj: false });
    expect(ecritsDirects).toHaveLength(1);
    expect(ecritsSignes).toMatchObject([{ kind: "effect_add", id: "g1", bearer: "participant", effect: { payload: { sortVole: { cle: "hold-person", vers: "vole" } } } }]);
  });

  it("un sort d'un niveau qu'il ne peut pas lancer : annulé, pas volé ; une réussite : le sort passe", async () => {
    const haut = await contrerLeSortDUnPnj(supabase, { ...base, sort: { cle: "cone-of-cold", niveau: 5 } });
    expect(haut.annule).toBe(true);
    expect(ecritsDirects).toEqual([]);
    d20 = 18;
    const rate = await contrerLeSortDUnPnj(supabase, { ...base, sort: { cle: "hold-person", niveau: 2 } });
    expect(rate.annule).toBe(false);
    expect(rate.faits.join(" ")).toContain("passe");
  });
});
