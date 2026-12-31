import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { MORES_AXES } from "../worldgen/moeurs";
import { cleDeLoi } from "../worldgen/lois";
import { regimeEnRangs, type Regime } from "../worldgen/regimeAxes";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { saisonDesGens } from "./employer";
import { compteDeSaison } from "./comptes";
import { zFonction, type Employe, type FonctionTenue } from "./fonction";
import { cleDuGroupe, demandesDIci, effetDeLaLoi, loisAPrendre, prevoir, villeAGouverner, voterLaLoi } from "./gouverner";
import { gouvernementVide } from "./gouvernement";
import { colonnesDesGroupes, effetDuReglage, GROUPES_MAX, lignesDesLois, optionsAPrendre } from "./tableau";
import { villeDesFonctions } from "./ville";

const ROI: Regime = { lawmaker: "one", voice: "none", belonging: "blood", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "tradition" };
const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland",
  peoples: [{ key: "a", share: 80 }, { key: "b", share: 20 }], trades: [{ key: "paysan·ne", share: 50 }, { key: "tisserand·e", share: 30 }, { key: "commerçant·e", share: 20 }],
  history_present: {
    stability: 0.4, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 },
    society: { classes: [18, 60, 6, 6, 10], institutions: [{ key: "town_council", force: 6, since: 900, origin: "custom" }, { key: "smugglers", force: 4, since: 900, origin: "custom" }] }, politics: { axes: regimeEnRangs(ROI) },
  },
});
const v = villeAGouverner(page)!;

describe("le tableau d'un pouvoir (V4-300)", () => {
  it("huit colonnes au plus, les groupes qui comptent d'abord, et jamais un groupe qui se cache", () => {
    const lignes = lignesDesLois(v, loisAPrendre(v, "state").map((loi) => ({ loi, posee: true })), () => null);
    const colonnes = colonnesDesGroupes(v, lignes);
    expect(colonnes.length).toBeGreaterThan(3);
    expect(colonnes.length).toBeLessThanOrEqual(GROUPES_MAX);
    const caches = v.groupes.filter((g) => g.secret).map(cleDuGroupe);
    expect(colonnes.map(cleDuGroupe).some((c) => caches.includes(c))).toBe(false);
  });
  it("chaque case est ce que le moteur applique, une fois la loi prise", () => {
    for (const { loi, posee, cellules } of lignesDesLois(v, loisAPrendre(v, "state").map((loi) => ({ loi, posee: true })), () => null)) {
      const applique = prevoir(page, gouvernementVide(), { loi: cleDeLoi(loi), posee, annee: 1200, etat: true });
      for (const e of applique) {
        const c = cellules[e.cle]!;
        expect(Math.sign(c.sens), cleDeLoi(loi)).toBe(Math.sign(e.avis));
        expect(c.pourquoi.every((k) => e.effets[k] !== 0)).toBe(true);
      }
      expect(Object.keys(cellules).sort()).toEqual(effetDeLaLoi(v, loi, posee).map((e) => e.cle).sort());
    }
  });
  it("ce qu'on demande passe devant, puis ce qui a le plus de voix", () => {
    const vote = (loi: Parameters<typeof voterLaLoi>[1], posee: boolean) => voterLaLoi(v, loi, posee, { renom: 0, appuis: [] });
    const options = optionsAPrendre(v, "state", vote);
    const demandees = demandesDIci(v, "state").filter((d) => !d.groupe.secret);
    const n = options.filter((o) => o.demandee).length;
    expect(n).toBe(demandees.length);
    expect(options.slice(0, n).every((o) => o.demandee)).toBe(true);
    const voix = options.slice(n).map((o) => o.vote!.pour);
    expect([...voix].sort((a, b) => b - a)).toEqual(voix);
  });
});

describe("le tableau d'une équipe", () => {
  const f = (decisions: Record<string, string>) => zFonction.parse({ id: "e", genre: "employer", objet: "people", nom: "Ses gens", cityId: "cite", quartier: "craftsmen", gens: 6, decisions });
  const gens: Employe[] = Array.from({ length: 6 }, (_, k) => ({ nom: `P${k}`, seed: k + 1, talent: "fair", loyaute: 50, apprise: 0, malPayee: 0, depuis: 0 }));
  const tenue = (decisions: Record<string, string>): FonctionTenue => ({ fonction: f(decisions), depuis: 0, aCompter: 0, duCp: 0, coffreCp: 0, employes: gens });
  it("l'effet annoncé sur chaque personne est celui de la saison vécue", () => {
    const ville = villeDesFonctions(page);
    const vivre = (t: FonctionTenue) => {
      const compte = { ...compteDeSaison(t.fonction, { talent: "fair", absence: 0 }, { ...ville, calme: true }, 1) };
      return saisonDesGens(gens, { f: t.fonction, compte, payee: true, places: 6, ville, page, graine: 1, vies: new Map(), amities: new Map() }).restent.map((e) => e.loyaute);
    };
    const avant = tenue({});
    for (const decisions of [{ wages: "low" }, { wages: "high" }, { conditions: "hard" }, { conditions: "kind" }] as Record<string, string>[]) {
      const apres = tenue(decisions);
      const { cellules } = effetDuReglage(avant, apres);
      const [a, b] = [vivre(avant), vivre(apres)];
      gens.forEach((_, k) => expect(Math.sign(cellules[`person:${k}`]!.sens)).toBe(Math.sign(b[k]! - a[k]!)));
    }
  });
  it("le risque baisse ou monte avec le réglage", () => {
    expect(effetDuReglage(tenue({}), tenue({ wages: "low" })).cellules.risk!.sens).toBe(-2);
    expect(effetDuReglage(tenue({}), tenue({ conditions: "kind" })).cellules.risk!.sens).toBe(2);
    expect(effetDuReglage(tenue({}), tenue({})).cellules).toEqual({});
  });
});
