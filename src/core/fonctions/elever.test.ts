import { describe, expect, it } from "vitest";
import { phraseDAchatDeTroupeau, phraseDesBetes, phraseDeTroupeau } from "../../i18n/troupeauFr";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { ajouterDesBetes, avecSesBetes, fonctionDeTroupeau, gestesDuTroupeau, paroleDeTroupeau, paysDuTroupeau, reglerLeTroupeau, troupeauDontIlParle, vendreDesBetes, vivreUnTroupeau } from "./elever";
import { zFonctionTenue, type FonctionTenue } from "./fonction";
import { bienASaisir } from "./posseder";
import { villeDesFonctions } from "./ville";

/** V4-385 — tenir un troupeau : les comptes, la symétrie, la vente, ce que dit le personnage. */
const page = (plus: Record<string, unknown> = {}, histoire: Record<string, unknown> = {}) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
    climate: { mean_temp_c: 9, precipitation: 40, latitude: 48 },
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 }, ...histoire },
    ...plus,
  });
const SAISON = 4800;
const tenue = (n = 10, decisions: Record<string, string> = {}): FonctionTenue => {
  const troupeau = { espece: "ewe" as const, adultes: n, jeunes: [] };
  const f = fonctionDeTroupeau(troupeau, "cite", "Le troupeau de brebis");
  return zFonctionTenue.parse({ fonction: { ...f, decisions }, depuis: SAISON - 1, aCompter: SAISON, duCp: 0, coffreCp: 0, troupeau });
};
const compter = (t: FonctionTenue, saisons: number, o: { page?: ReturnType<typeof page>; gere?: boolean; bourseCp?: number; desNotres?: boolean } = {}) => {
  const ici = o.page ?? page();
  const v = villeDesFonctions(ici);
  return vivreUnTroupeau(t, { saison: t.aCompter + saisons, ville: v, graine: ici.seed, talent: "fair", ...(o.gere ? { gere: true } : {}), bourseCp: o.bourseCp ?? 1_000_000, desNotres: o.desNotres ?? true, marche: null, pays: paysDuTroupeau(t, [t], { page: ici, v, predateurs: 2 }) });
};

describe("tenir un troupeau (V4-385)", () => {
  it("le troupeau d'un PNJ et celui du personnage suivent le même calcul", () => {
    const sien = tenue();
    // Un PNJ : la même chose tenue, sans rien qui dise de qui elle est ; quelqu'un s'en occupe, comme le personnage qui revient chaque saison.
    let pj: FonctionTenue = sien;
    const soldes: number[] = [];
    for (let k = 0; k < 8; k++) {
      const r = compter(pj, 1);
      pj = r.tenue!;
      soldes.push(...r.comptes.map((c) => c.soldeCp));
    }
    const pnj = compter(sien, 8, { gere: true });
    expect(pnj.comptes.map((c) => c.soldeCp)).toEqual(soldes);
    expect(pnj.tenue!.troupeau).toEqual(pj.troupeau);
    expect(pnj.tenue!.fonction.gens).toBe(pnj.tenue!.troupeau!.adultes + pnj.tenue!.troupeau!.jeunes.reduce((n, j) => n + j.tetes, 0));
  });

  it("dix brebis laissent quelque chose à qui les tient, la laine et le lait compris", () => {
    const r = compter(tenue(), 12, { gere: true });
    expect(r.nes).toBeGreaterThan(10);
    expect(r.bourseCp).toBeGreaterThan(0);
    const lignes = new Set(r.comptes.flatMap((c) => [...c.recettes, ...c.couts].map((l) => l.quoi)));
    for (const l of ["milk", "wool", "beasts", "grazing", "wages_paid"] as const) expect(lignes).toContain(l);
  });

  it("un hiver sans berger ni foin se lit dans la phrase", () => {
    const t = { ...tenue(150, { upkeep: "none" }), aCompter: SAISON + 3 };
    const r = compter(t, 1);
    expect(r.pertes.winter).toBeGreaterThan(0);
    expect(phraseDesBetes(r, t.troupeau!, t.fonction.nom)).toContain("faute de foin");
    expect(r.comptes[0]!.couts.some((l) => l.quoi === "wages_paid" || l.quoi === "fodder")).toBe(false);
  });

  it("sans de quoi payer pendant un an, les bêtes sont saisies ; sous une garnison, confisquées un jour", () => {
    let t: FonctionTenue | null = { ...tenue(200, { young: "keep" }), duCp: 500_000 };
    let perte = null;
    for (let k = 0; k < 6 && t; k++) ({ tenue: t, perte } = compter(t, 1, { bourseCp: 0 }));
    expect(perte).toBe("seized");
    const v = villeDesFonctions(page());
    expect(bienASaisir([tenue()], v, "cite", 100)!.cp).toBe(1000);
  });

  it("acheter, vendre une part, vendre tout", () => {
    const v = villeDesFonctions(page());
    const t = ajouterDesBetes(tenue(), 5);
    expect(t.fonction.gens).toBe(15);
    const part = vendreDesBetes(t, 3, v);
    expect(part).toMatchObject({ cp: 540, vendues: 3, tenue: { troupeau: { adultes: 12 } } });
    expect(vendreDesBetes(t, 99, v)).toMatchObject({ cp: 2700, tenue: null });
  });

  it("ses terres d'ici ajoutent de la pâture, ses autres troupeaux en mangent", () => {
    const ici = page();
    const v = villeDesFonctions(ici);
    const seul = paysDuTroupeau(tenue(), [tenue()], { page: ici, v, predateurs: 2 }).patureUgb;
    const terre = { ...tenue(), fonction: { ...tenue().fonction, id: "t", objet: "land", gens: 1 } } as FonctionTenue;
    const vaches = { ...tenue(), fonction: { ...tenue().fonction, id: "v" }, troupeau: { espece: "cow" as const, adultes: 4, jeunes: [] } };
    expect(paysDuTroupeau(tenue(), [tenue(), terre], { page: ici, v, predateurs: 2 }).patureUgb).toBeGreaterThan(seul);
    expect(paysDuTroupeau(tenue(), [tenue(), vaches], { page: ici, v, predateurs: 2 }).patureUgb).toBe(seul - 4);
  });

  it("un troupeau donné sans bêtes prend celles du pays", () => {
    const { troupeau: _rien, ...nu } = tenue(30);
    void _rien;
    expect(avecSesBetes(nu, page()).troupeau).toEqual({ espece: "ewe", adultes: 30, jeunes: [] });
  });

  it("chaque bouton de la carte est compris, et lui seul", () => {
    for (const t of [tenue(), tenue(10, { upkeep: "none", young: "sell" })]) {
      for (const g of gestesDuTroupeau(t)) {
        const lu = paroleDeTroupeau(phraseDeTroupeau(g, t.troupeau!, 10));
        expect(lu, g).toEqual({ geste: g === "agrandir" ? "acheter" : g, sorte: "ewe", combien: g === "agrandir" ? 10 : null });
      }
    }
    for (const s of ["cow", "ewe", "goat", "sow", "mare", "hen", "camel", "giant-lizard"] as const) expect(paroleDeTroupeau(phraseDAchatDeTroupeau(s, 6)), s).toEqual({ geste: "acheter", sorte: s, combien: 6 });
    expect(paroleDeTroupeau("Je vends trois brebis au marché.")).toEqual({ geste: "vendre", sorte: "ewe", combien: 3 });
    for (const rien of ["J'achète une chèvre rôtie.", "J'achète deux poulets et du pain.", "J'achète trois chevaux.", "Je regarde un troupeau de moutons passer.", "Le berger vend son troupeau.", "Je vends mon épée."]) expect(paroleDeTroupeau(rien), rien).toBeNull();
    expect(reglerLeTroupeau(tenue(), "mesure")).toBeNull();
    expect(troupeauDontIlParle([tenue()], "cite", "cow")).toBeNull();
  });
});
