import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FonctionTenue } from "@/src/core/fonctions/fonction";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { regimeEnRangs, type Regime } from "@/src/core/worldgen/regimeAxes";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";
import fr from "@/messages/fr.json";
import en from "@/messages/en.json";

/** V4-300 — le tableau d'un pouvoir, base simulée : le même pour un atelier de six personnes et pour un État. */
const base = { scene: null as SceneState | null };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => null }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: "Brumeval" })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [], listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: "ours", toit: null }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async () => 0 }));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => null }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => 1_000_000, bouger: async () => true }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({}) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), sceneCalendarDate: () => ({}), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { lireLeTableau, lireLePouvoirDIci } = await import("./tableauDuPouvoir");
const { repondreDeSonPouvoir } = await import("./gouverner");
const { repondreDeSesGens } = await import("./emploi");
const { TableauDuPouvoir } = await import("@/components/solo/TableauDuPouvoir");
const client = {} as SupabaseClient<Database>;
const ROI: Regime = { lawmaker: "one", voice: "none", belonging: "blood", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "tradition" };
const CITE: Regime = { lawmaker: "representatives", voice: "adults", belonging: "soil", selection: "election", popular_vote: "by_people", powers: "two", term: "fixed", legitimacy_source: "law" };
const page = (regime: Regime | null, contests: { group: string; name: null; law: string; degree: number; since: number }[] = []) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland",
    peoples: [{ key: "a", share: 80 }, { key: "b", share: 20 }], trades: [{ key: "paysan·ne", share: 50 }, { key: "tisserand·e", share: 30 }, { key: "commerçant·e", share: 20 }],
    history_present: {
      stability: 0.4, famine: { since: 1199, end: null, force: 0.5, source: "e1" }, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 },
      society: { classes: [18, 60, 6, 6, 10], institutions: [{ key: "town_council", force: 6, since: 900, origin: "custom" }, { key: "craft_guilds", force: 6, since: 900, origin: "custom" }, { key: "smugglers", force: 4, since: 900, origin: "custom" }] },
      ...(regime ? { politics: { axes: regimeEnRangs(regime), ...(contests.length > 0 ? { contests } : {}) } } : {}),
    },
  });
const tenue = (id: string, genre: FonctionTenue["fonction"]["genre"], objet: string, gens: number, plus: Partial<FonctionTenue> = {}): FonctionTenue => ({ fonction: { id, genre, objet, nom: id, cityId: "cite", quartier: "craftsmen", gens, decisions: {} }, depuis: 4_800, aCompter: 4_800, duCp: 0, coffreCp: 0, ...plus });
const MURS = tenue("murs", "owner", "shop", 0, { fonction: { ...tenue("murs", "owner", "shop", 0).fonction, decisions: { use: "empty" } } });
const EQUIPE = tenue("equipe", "employer", "people", 6, { employes: ["Ada", "Bran", "Célio", "Dune", "Eskil", "Faro"].map((nom, k) => ({ nom, seed: k + 1, talent: "fair" as const, loyaute: 60, apprise: 0, malPayee: 0, depuis: 4_800 })) });
const TRONE = tenue("ruler:cite:state", "ruler", "state", 8_000);
const CONSEIL = tenue("office:cite:council", "office", "council", 0);
const TEMPLE = tenue("temple", "master", "temple", 40);
const enVille = (settlement: ReturnType<typeof page>, tenues: FonctionTenue[]): SceneState =>
  ({ ...emptyScene("place", { day: 10, hour: 8, minute: 0 }), fonctions: { pj: tenues }, delaisDeNouvelles: { cityId: "cite", trone: 0, heures: {} }, life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } }) as unknown as SceneState;
const lire = async (scene: SceneState, id: string) => {
  base.scene = scene;
  const r = await lireLeTableau(client, { campaignId: "c", userId: "u", id });
  if ("refus" in r || !r.tableau) throw new Error("pas de tableau");
  return r.tableau;
};
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e", jet: () => 10 };
const rendre = (tableau: Awaited<ReturnType<typeof lire>>, choisir?: () => void) =>
  // eslint-disable-next-line react/no-children-prop
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages: fr, timeZone: "UTC", children: createElement(TableauDuPouvoir, { tableau, ...(choisir ? { choisir } : {}) }) }));

describe("le même écran, de l'atelier à l'État (V4-300)", () => {
  it("un atelier de six personnes : une colonne par personne, et l'effet de chaque réglage", async () => {
    const t = await lire(enVille(page(null), [MURS, EQUIPE]), "equipe");
    expect(t.colonnes.map((c) => c.nom)).toEqual(["Ada", "Bran", "Célio", "Dune", "Eskil", "Faro", null]);
    expect(t.aPrendre.map((l) => l.geste!.cle)).toEqual(["augmenter", "baisser", "menager", "presser"]);
    expect(t.aPrendre[0]).toMatchObject({ solde: { perte: true }, cellules: { "person:0": { sens: 1 }, risk: { sens: 2 } } });
    const html = rendre(t, () => {});
    for (const mot of ["Ada", "Mieux payer", "Presser", "Par saison"]) expect(html).toContain(mot);
  });

  it("un État : au plus huit groupes, jamais celui qui se cache ; les crises et le trésor", async () => {
    const t = await lire(enVille(page(ROI), [TRONE]), TRONE.fonction.id);
    const groupes = t.colonnes.filter((c) => c.cle !== "risk");
    expect(groupes.length).toBeGreaterThan(4);
    expect(groupes.length).toBeLessThanOrEqual(8);
    expect(JSON.stringify(t)).not.toMatch(/smugglers|[Cc]ontreband/);
    expect(t).toMatchObject({ decide: "alone", tresor: { ou: "treasury" } });
    expect(t.crises.map((c) => c.texte)).toContain("On y a faim.");
    const html = rendre(t, () => {});
    expect(html).toContain("Tout montrer");
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const m of html.matchAll(/solo\.[\w.]+/g)) throw new Error(`libellé manquant : ${m[0]}`);
  });

  it("un conseil propose : combien de voix, combien il en faut, qui bloque", async () => {
    const t = await lire(enVille(page(CITE), [CONSEIL]), CONSEIL.fonction.id);
    expect(t.decide).toBe("vote");
    const lois = t.aPrendre.filter((l) => l.vote);
    expect(lois.length).toBeGreaterThan(3);
    expect(lois.every((l) => l.vote!.ilFaut === t.ilFaut)).toBe(true);
    expect(lois.some((l) => !l.vote!.passe && l.vote!.bloquent.length > 0)).toBe(true);
  });

  it("l'effet annoncé d'une loi est celui du moteur, une fois la loi en vigueur", async () => {
    const s = enVille(page(ROI), [TRONE]);
    const avant = await lire(s, TRONE.fonction.id);
    let vues = 0;
    for (const l of avant.aPrendre.filter((x) => x.geste?.cle === "prendre").slice(0, 6)) {
      const { scene, faits } = await repondreDeSonPouvoir(client, { ...qui, scene: s, texte: l.geste!.phrase });
      const posee = (await lire(scene, TRONE.fonction.id)).enVigueur.find((x) => x.cle === l.cle);
      expect(posee, faits.join(" ")).toBeDefined();
      for (const [cle, c] of Object.entries(l.cellules)) if (posee!.cellules[cle]) expect(posee!.cellules[cle]!.sens, `${l.cle} ${cle}`).toBe(c.sens);
      expect(posee!.note).toBe("De ta main, an 1200");
      vues++;
    }
    expect(vues).toBeGreaterThan(2);
  });

  it("l'effet annoncé d'un réglage est celui du compte, une fois réglé", async () => {
    const cp = (x: { montant: string; perte: boolean }) => {
      const [po = 0, pa = 0, pc = 0] = ["po", "pa", "pc"].map((u) => Number(new RegExp(`([\\d\\s  ]+)${u}`).exec(x.montant)?.[1]?.replace(/\D/g, "") ?? 0));
      return (po * 100 + pa * 10 + pc) * (x.perte ? -1 : 1);
    };
    const s = enVille(page(null), [TEMPLE]);
    const avant = await lire(s, "temple");
    expect(avant.aPrendre).toHaveLength(4);
    for (const l of avant.aPrendre) {
      const { scene } = await repondreDeSonPouvoir(client, { ...qui, scene: s, texte: l.geste!.phrase });
      const apres = await lire(scene, "temple");
      expect(cp(apres.tresor!) - cp(avant.tresor!), l.geste!.phrase).toBe(l.solde ? cp(l.solde) : 0);
    }
    const e = enVille(page(null), [MURS, EQUIPE]);
    const [mieux] = (await lire(e, "equipe")).aPrendre;
    const paye = await repondreDeSesGens(client, { ...qui, scene: e, texte: mieux!.geste!.phrase });
    expect(cp((await lire(paye.scene, "equipe")).tresor!) - cp((await lire(e, "equipe")).tresor!)).toBe(cp(mieux!.solde!));
  });

  it("le MJ voit le pouvoir d'ici, groupes cachés et contestations compris, sans un seul geste", async () => {
    base.scene = enVille(page(ROI, [{ group: "class:workers", name: null, law: "trace:wage_cap", degree: 5, since: 1198 }]), []);
    const t = (await lireLePouvoirDIci(client, "c"))!;
    expect(t.nom).toBe("Le trône");
    expect([...t.enVigueur, ...t.aPrendre].every((l) => l.geste === null)).toBe(true);
    expect(t.crises.some((c) => c.texte.startsWith("Émeute"))).toBe(true);
    expect(rendre(t)).not.toContain("<button type=\"button\" class=\"rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised\">Prendre");
    base.scene = enVille(page(null), []);
    expect(await lireLePouvoirDIci(client, "c")).toBeNull();
  });

  it("les mots du tableau sont dans les deux langues", () => {
    const cles = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, x]) => (typeof x === "string" ? [p + k] : cles(x as object, `${p}${k}.`)));
    expect(cles(en.solo.tableau).sort()).toEqual(cles(fr.solo.tableau).sort());
  });
});
