import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accueillir, fonder, placer } from "@/src/core/rules/compagnie";
import { gesteDeCompagnie } from "@/src/core/rules/gestesDeCompagnie";
import { afficheNommee, chercheSousLeManteau, litUnPanneau, veutSInscrire } from "@/src/core/rules/quetesDuTour";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { ONGLET_FR } from "@/src/i18n/guildeFr";
import { GUILDE_FR } from "@/src/i18n/tableauFr";
import type { Database } from "@/src/types/database";

/** V4-355 — ce que l'onglet « Guilde » montre, et ce qu'une plaque ouvre dans une ville. */
const [VILLE, AILLEURS, PJ, MIRA] = ["ville", "ailleurs", "pj", "mira"];
let scene: SceneState;
let evenements: unknown[];
let reglages: unknown;
let quetes: unknown[];
let institution: Record<string, unknown> | null;
let cache: boolean;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/sessions", () => ({ listJournalDesQuetes: async () => evenements }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: "Brumeval" })) }));
vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => reglages }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: PJ, worldId: "w" }) }));
vi.mock("@/src/server/services/soloQuests", () => ({ journal: (e: unknown) => e, lireLesQuetes: async () => quetes }));

const { lireTaGuilde } = await import("./guildeDuPersonnage");
const { droitsDuPersonnage } = await import("./droitsDeGuilde");
const supabase = {} as SupabaseClient<Database>;
const ville = () => ({ population: 40_000, zone: "ville", wealth: "correcte", history_present: { society: { classes: [], institutions: institution ? [institution] : [], ...(cache ? { guild_hidden: true } : {}) } } }) as unknown as SettlementBlockData;
const enVille = (): SceneState => ({ ...emptyScene(VILLE), life: { locationId: VILLE, cityId: VILLE, placeType: "inn", settlement: ville() } }) as unknown as SceneState;
const lire = () => lireTaGuilde(supabase, { campaignId: "c", userId: "u" });
const inscrit = (house = VILLE) => ({ id: "i", seq: 1, kind: "world_update", actor: "player", payload: { guild_change: { kind: "enrolled", pc: PJ, house, name: "Brumeval" } } });
/** Assez de réussites pour tenir ce rang, sans épreuve en route. */
const nomme = (rank: number) => ({ id: "n", seq: 2, kind: "world_update", actor: "system", payload: { guild_change: { kind: "named", rank } } });
const prise = { id: "p", seq: 3, kind: "world_update", actor: "player", payload: { quest_change: { block_id: "q", decision: "accepted", to: "in_progress", guild: { rank: 1, deposit_cp: 0, house: VILLE, until: 5 } } } };

beforeEach(() => {
  institution = { key: "adventurers_hall", force: 8, since: 900, origin: "bounty", status: "chartered" };
  [evenements, quetes, cache, reglages] = [[], [], false, { guilde: "everywhere" }];
  scene = enVille();
});

describe("l'onglet « Guilde »", () => {
  it("n'existe pas là où il n'y a ni maison, ni plaque, ni compagnie ; jamais dans un monde sans guilde", async () => {
    institution = null;
    scene = enVille();
    expect(await lire()).toBeNull();
    institution = { key: "adventurers_hall", force: 8 };
    scene = enVille();
    evenements = [inscrit(), nomme(3)];
    for (const r of [{}, { guilde: "none" }]) {
      reglages = r;
      expect(await lire()).toBeNull();
    }
  });

  it("montre d'abord comment s'inscrire", async () => {
    const vue = await lire();
    expect(vue).toMatchObject({ plaque: null, ici: "À Brumeval, la guilde d'aventure est à charte.", quetes: [], compagnie: null });
    expect(vue!.gestes.map((g) => g.cle)).toEqual(["inscrire", "tableau", "fonder", "annonce", "voir"]);
  });

  it("la plaque, ce qui manque pour monter, ce qu'elle ouvre ici, et les quêtes prises", async () => {
    evenements = [inscrit(), prise];
    quetes = [{ bloc: { id: "q" }, titre: "Le loup", data: { state: "in_progress" } }, { bloc: { id: "z" }, titre: "Une autre", data: { state: "in_progress" } }];
    expect(await lire()).toMatchObject({ plaque: { rang: "E", maison: "maison de Brumeval", points: 0, seuil: 10, suivant: "D", note: null, ouvre: ["prendre une affiche au comptoir"] }, quetes: [{ rang: "D", titre: "Le loup" }] });
    evenements = [inscrit(), nomme(3)];
    reglages = { guilde: "everywhere", rangs: "metals" };
    expect((await lire())!.plaque).toMatchObject({ rang: "Argent", suivant: "Or" });
    expect((await lire())!.plaque!.ouvre).toContain("dormir à la salle sans payer");
    // Au dernier rang, il n'y a plus de points à prendre.
    evenements = [inscrit(), nomme(6)];
    expect((await lire())!.plaque).toMatchObject({ seuil: null, suivant: null });
  });

  it("la compagnie en mots, jamais la loyauté en chiffre", async () => {
    const c = accueillir(fonder({ nom: "Les Trois Lanternes", jour: 1, heure: 24 }), { entityId: MIRA, nom: "Mira", rang: 1, jour: 1, amitie: 0 });
    scene = { ...enVille(), compagnies: { [PJ]: c } };
    const vue = await lire();
    expect(vue!.compagnie).toMatchObject({ nom: "Les Trois Lanternes", meneur: null, partage: "Partage : à parts égales.", membres: [{ nom: "Mira", rang: "D", place: null, geste: { cle: "laisser" } }] });
    expect(JSON.stringify(vue)).not.toMatch(/loyaut|0\.45/);
    scene = { ...enVille(), compagnies: { [PJ]: placer(c, MIRA, "in_town") } };
    expect((await lire())!.compagnie!.membres[0]).toMatchObject({ place: "reste à la ville", geste: { cle: "reprendre" } });
  });

  it("une guilde interdite ne se dit qu'à qui porte sa plaque (règle 5)", async () => {
    [institution, cache] = [null, true];
    scene = enVille();
    expect(await lire()).toBeNull();
    const c = fonder({ nom: "Les Trois Lanternes", jour: 1, heure: 24 });
    scene = { ...enVille(), compagnies: { [PJ]: c } };
    expect(await lire()).toMatchObject({ ici: null });
    evenements = [inscrit()];
    expect(await lire()).toMatchObject({ ici: expect.stringContaining("interdite") });
  });

  it("chaque bouton écrit une phrase que les règles comprennent", () => {
    const { phrases } = ONGLET_FR;
    expect(veutSInscrire(phrases.inscrire)).toBe(true);
    expect(litUnPanneau(phrases.tableau)).toBe(true);
    expect([phrases.fonder, phrases.annonce, phrases.voir, phrases.quitter, phrases.laisser("Mira"), phrases.reprendre("Mira")].map((x) => gesteDeCompagnie(x)?.geste)).toEqual(["fonder", "annonce", "voir", "quitter", "laisser", "reprendre"]);
    for (const titre of ["Un pli pour Mira", "Prime sur la bande de Rolf", "Une bête sur les troupeaux : loup"]) {
      for (const phrase of [GUILDE_FR.decrocher(titre), GUILDE_FR.decrocherEnCachette(titre)]) {
        expect(litUnPanneau(phrase)).toBe(true);
        expect(afficheNommee(phrase, ["Autre chose", titre])).toBe(1);
      }
      expect(chercheSousLeManteau(GUILDE_FR.decrocherEnCachette(titre))).toBe(true);
      expect(chercheSousLeManteau(GUILDE_FR.decrocher(titre))).toBe(false);
    }
  });
});

describe("ce que la plaque ouvre dans une ville", () => {
  const droits = () => droitsDuPersonnage(supabase, { campaignId: "c", worldId: "w", pcEntityId: PJ, cityId: VILLE, ville: ville() });

  it("rien sans maison, sans plaque, ou dans un monde qui n'en veut plus", async () => {
    expect(await droits()).toEqual([]);
    evenements = [inscrit(), nomme(1)];
    expect(await droits()).toContain("gate_toll_free");
    reglages = { guilde: "none" };
    expect(await droits()).toEqual([]);
    reglages = { guilde: "everywhere" };
    institution = null;
    expect(await droits()).toEqual([]);
  });

  it("le péage ne tombe que là où la guilde est reconnue ; seule, une maison n'honore que ses plaques", async () => {
    evenements = [inscrit(AILLEURS), nomme(3)];
    expect(await droits()).toEqual(expect.arrayContaining(["gate_toll_free", "chest_credit", "hall_lodging"]));
    institution = { ...institution, status: "tolerated" };
    expect(await droits()).not.toContain("gate_toll_free");
    reglages = { guilde: "small" };
    expect(await droits()).toEqual([]);
  });
});
