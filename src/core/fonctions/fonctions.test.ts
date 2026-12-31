import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { emptyScene, zSceneState } from "../rules/scene";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { cumuler, pese } from "../worldgen/history/sim/faits";
import { droitsDe, type Appartenance } from "../worldgen/regimeAxes";
import { villeDevantLaLoiDeLaPage } from "../worldgen/financesEnVille";
import { prixDUneMaison } from "../economie/logement";
import { villeDesServices } from "../economie/services";
import { compteDeSaison, graineDeSaison, RISQUES, type Titulaire } from "./comptes";
import { FONCTIONS, leviersDe, OBJETS, zFonction, type Fonction, type GenreDeFonction, type Objet } from "./fonction";
import { decider, faitDeDecision, faitDeFonction, faitDeFondation, fonctionsDUnPnj, idDeFonction, prendre, rangDeSaison, rattraper, rendre } from "./registre";
import { ceQuiManque, exigencesDe, villeDesFonctions } from "./ville";

const page = (h: object = {}, plus: object = {}): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland",
    history_present: {
      stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0),
      services: { wealth: 1, food: 1, labour: 1, skilled: 1 }, ...h,
    },
    ...plus,
  });
const BRUMEVAL = page();
const ville = villeDesFonctions(BRUMEVAL);
const fonction = (genre: GenreDeFonction, plus: Partial<Fonction> = {}): Fonction => zFonction.parse({ id: `${genre}:essai`, genre, objet: OBJETS[genre][0], nom: "Essai", cityId: "cite", quartier: "market", gens: 6, decisions: {}, ...plus });
const LA: Titulaire = { talent: "fair", absence: 0 };
/** Une graine où rien n'arrive, et une où un incident donné arrive. */
const graineDe = (f: Fonction, veut: (i: readonly string[]) => boolean, v = ville): number => Array.from({ length: 5_000 }, (_, k) => k).find((g) => veut(compteDeSaison(f, LA, v, g).incidents))!;
const calme = (f: Fonction, v = ville) => graineDe(f, (i) => i.length === 0, v);

describe("les neuf fonctions (V4-293, specs/societes.md §12.2)", () => {
  it("chacune a son objet et ses leviers, et le premier cran ne change rien", () => {
    expect(FONCTIONS).toHaveLength(9);
    for (const g of FONCTIONS) {
      expect(Object.keys(leviersDe(g)).length).toBeGreaterThan(0);
      for (const crans of Object.values(leviersDe(g))) expect(Object.values(crans)[0]).toEqual({});
    }
  });
  it("une décision hors de la liste, ou un objet d'une autre fonction, est refusée", () => {
    expect(zFonction.safeParse({ ...fonction("owner"), decisions: { rent: "free" } }).success).toBe(false);
    expect(zFonction.safeParse({ ...fonction("owner"), decisions: { war: "high" } }).success).toBe(false);
    expect(zFonction.safeParse({ ...fonction("owner"), decisions: { rent: "toString" } }).success).toBe(false);
    expect(zFonction.safeParse({ ...fonction("owner"), objet: "judge" }).success).toBe(false);
  });
});

describe("le compte d'une saison", () => {
  it("la même fonction tenue par le personnage puis par un PNJ, même graine, mêmes comptes", () => {
    // Le PNJ tient l'auberge parce qu'il en est responsable ; le personnage, parce qu'on la lui a donnée.
    const [duPnj] = fonctionsDUnPnj({ id: "odile", cityId: "cite", quartier: "market", lieu: { id: "gue", type: "inn", nom: "Le Gué" } });
    const tenues = prendre([], { ...fonction("keeper"), id: idDeFonction("keeper", "gue"), gens: 1 }, 10);
    if (typeof tenues === "string") throw new Error(tenues);
    const r = rattraper(tenues[0]!, { saison: 14, bourseCp: 0, ville, graine: 42, talent: "fair" });
    expect(r.comptes).toHaveLength(3);
    expect(r.comptes).toEqual([0, 1, 2].map((k) => compteDeSaison(duPnj!, { talent: "fair", absence: k }, ville, graineDeSaison(42, duPnj!, 11 + k))));
  });

  it("chacune des neuf rend un compte, en cuivre rond, dont le solde est la différence", () => {
    for (const genre of FONCTIONS)
      for (const objet of OBJETS[genre] as readonly Objet[]) {
        const c = compteDeSaison(fonction(genre, { objet }), LA, ville, 3);
        for (const l of [...c.recettes, ...c.couts]) expect(Number.isInteger(l.cp) && l.cp > 0).toBe(true);
        expect(c.soldeCp).toBe(c.recettes.reduce((n, l) => n + l.cp, 0) - c.couts.reduce((n, l) => n + l.cp, 0));
      }
  });

  it("une maison louée : trois mois de loyer, un dixième d'entretien ; quinze ans la remboursent", () => {
    const f = fonction("owner");
    const c = compteDeSaison(f, LA, ville, calme(f));
    const prix = prixDUneMaison({ ville: villeDesServices(BRUMEVAL), landlord: "houses", quartier: "market" })!;
    expect(c.recettes).toEqual([{ quoi: "rent", cp: prix / 60 }]);
    expect(c.couts).toEqual([{ quoi: "upkeep", cp: Math.round(prix / 600) }]);
    expect(compteDeSaison({ ...f, decisions: { use: "live" } }, LA, ville, calme(f)).recettes).toEqual([]);
  });

  it("employer rapporte ce que retient qui possède, moins l'outil et la matière", () => {
    const f = fonction("employer");
    const c = compteDeSaison(f, LA, ville, calme(f));
    expect(c.soldeCp / c.recettes[0]!.cp).toBeCloseTo(0.2, 2);
  });

  it("un loyer haut rapporte plus et se paie moins ; la famine double les mauvais payeurs", () => {
    const haut = fonction("owner", { decisions: { rent: "high" } });
    expect(compteDeSaison(haut, LA, ville, calme(haut)).soldeCp).toBeGreaterThan(compteDeSaison(fonction("owner"), LA, ville, calme(haut)).soldeCp);
    const impayes = (f: Fonction, v = ville) => Array.from({ length: 4_000 }, (_, g) => compteDeSaison(f, LA, v, g)).filter((c) => c.incidents.includes("unpaid_rent")).length / 4_000;
    expect(impayes(fonction("owner"))).toBeCloseTo(0.08, 1);
    expect(impayes(haut)).toBeGreaterThan(1.7 * impayes(fonction("owner")));
    expect(impayes(fonction("owner"), { ...ville, famine: true })).toBeGreaterThan(1.7 * impayes(fonction("owner")));
  });

  it("sans personne, un quart de moins par saison, jusqu'au quart", () => {
    const f = fonction("owner");
    const g = calme(f);
    const de = (absence: number) => compteDeSaison(f, { talent: "fair", absence }, ville, g).recettes[0]!.cp;
    expect([1, 2, 3, 9].map((n) => Math.round((100 * de(n)) / de(0)))).toEqual([75, 50, 25, 25]);
  });

  it("l'impôt ne prend que sur son assiette, et le percepteur y ajoute", () => {
    const terre = fonction("owner", { objet: "land" });
    const g = calme(terre);
    const impot = (base: "land" | "heads", tort: number) => compteDeSaison(terre, LA, { ...ville, impot: { base, tort } }, g).couts.find((l) => l.quoi === "tax")?.cp ?? 0;
    expect(impot("heads", 1)).toBe(0);
    expect(impot("land", 1)).toBeGreaterThan(0);
    expect(impot("land", 1.5) / impot("land", 1)).toBeCloseTo(1.5, 2);
  });

  it("chaque risque arrive et se paie comme sa table le dit", () => {
    for (const genre of FONCTIONS)
      for (const r of RISQUES[genre]) {
        const f = fonction(genre);
        const c = compteDeSaison(f, LA, ville, graineDe(f, (i) => i.length === 1 && i[0] === r.quoi));
        const sans = compteDeSaison(f, LA, ville, calme(f));
        if (r.perd || r.coute) expect(c.soldeCp, r.quoi).toBeLessThan(sans.soldeCp);
        else expect(c.soldeCp).toBe(sans.soldeCp);
      }
  });

  it("une saison de vingt fonctions coûte moins d'une milliseconde", () => {
    const vingt = Array.from({ length: 20 }, (_, k) => fonction(FONCTIONS[k % 9]!, { id: `f${k}` }));
    const saison = (s: number) => vingt.forEach((f) => compteDeSaison(f, LA, ville, graineDeSaison(1, f, s)));
    for (let s = 0; s < 200; s++) saison(s);
    const debut = performance.now();
    for (let s = 0; s < 500; s++) saison(s);
    expect((performance.now() - debut) / 500).toBeLessThan(1);
  });
});

describe("ce que la loi du lieu exige (§12.3)", () => {
  const loi = villeDevantLaLoiDeLaPage(BRUMEVAL);
  const quoi = (genre: GenreDeFonction, objet: Objet, appartenance: Appartenance, v = ville, plus = {}) =>
    ceQuiManque(exigencesDe({ genre, objet }, v), { appartenance, droits: droitsDe(loi, { appartenance }), metiers: new Set(), parLaVoie: false, ...plus }).map((e) => e.quoi);
  const vend = { ...ville, landlord: "houses" as const };

  it("des nôtres, tout ; habitant, une maison mais pas la terre ; hôte, louer seulement", () => {
    expect(quoi("owner", "house", "ours", vend)).toEqual([]);
    expect(quoi("owner", "land", "ours", vend)).toEqual([]);
    expect(quoi("owner", "house", "resident", vend)).toEqual([]);
    expect(quoi("owner", "land", "resident", vend)).toEqual(["rang"]);
    expect(quoi("owner", "house", "guest", vend)).toEqual(["rang"]);
  });
  it("là où les murs sont au trône, on ne les achète pas : on les reçoit", () => {
    const trone = { ...ville, landlord: "crown" as const };
    expect(quoi("owner", "house", "ours", trone)).toEqual(["ne_se_vend_pas"]);
    expect(quoi("owner", "house", "ours", trone, { parLaVoie: true })).toEqual([]);
  });
  it("un métier fermé demande d'y être reçu, une charge d'y venir par la voie du régime", () => {
    const ferme = { ...ville, secteurs: { workshops: { retient: 0.3, entry: "guild_closed" as const, owner: "guild" as const } } };
    expect(quoi("keeper", "workshop", "ours", ferme)).toEqual(["metier"]);
    expect(quoi("keeper", "workshop", "ours", ferme, { metiers: new Set(["workshops"]) })).toEqual([]);
    expect(quoi("office", "judge", "ours")).toEqual(["voie"]);
    expect(quoi("office", "judge", "resident", ville, { parLaVoie: true })).toEqual(["rang", "droit"]);
  });
});

describe("le registre", () => {
  const f = fonction("owner");
  const prises = prendre([], f, 10);
  const [t] = Array.isArray(prises) ? prises : [];

  it("prendre, décider, rendre ; jamais deux fois la même", () => {
    expect(prendre([t!], f, 11)).toBe("deja");
    expect(prendre([], { ...f, objet: "judge" }, 11)).toBe("invalide");
    expect(prendre(Array.from({ length: 20 }, (_, k) => ({ ...t!, fonction: { ...f, id: `f${k}` } })), f, 11)).toBe("trop");
    expect(decider([t!], f.id, "rent", "high")![0]!.fonction.decisions).toEqual({ rent: "high" });
    expect(decider([t!], f.id, "rent", "free")).toBeNull();
    expect(decider([t!], "rien", "rent", "high")).toBeNull();
    expect(rendre([t!], f.id)).toEqual([]);
  });

  it("la saison entamée ne compte pas ; la même saison ne se compte pas deux fois", () => {
    const p = { bourseCp: 0, ville, graine: 42, talent: "fair" as const };
    expect(rattraper(t!, { ...p, saison: 11 }).comptes).toEqual([]);
    const un = rattraper(t!, { ...p, saison: 12 });
    expect(un.comptes).toHaveLength(1);
    expect(rattraper(un.tenue, { ...p, saison: 12 })).toEqual({ tenue: un.tenue, comptes: [], bourseCp: 0 });
  });

  it("ce que la bourse ne couvre pas reste dû, et se paie d'abord la fois d'après", () => {
    const vide = { ...t!, fonction: { ...f, decisions: { use: "empty" } } };
    const p = { ville, graine: 42, talent: "fair" as const };
    const r = rattraper(vide, { ...p, saison: 12, bourseCp: 5 });
    expect(r.bourseCp).toBe(-5);
    expect(r.tenue.duCp).toBe(-r.comptes[0]!.soldeCp - 5);
    const ensuite = rattraper({ ...r.tenue, fonction: f }, { ...p, saison: 13, bourseCp: 0 });
    expect(ensuite.bourseCp).toBe(ensuite.comptes[0]!.soldeCp - r.tenue.duCp);
    expect(ensuite.tenue.duCp).toBe(0);
  });

  it("les cotisations d'un corps vont à son coffre ; le trésor d'un État n'est pas à qui règne", () => {
    const de = (genre: GenreDeFonction) => rattraper({ ...t!, fonction: fonction(genre) }, { saison: 12, bourseCp: 0, ville, graine: 42, talent: "fair" });
    expect(de("master")).toMatchObject({ bourseCp: 0, tenue: { coffreCp: de("master").comptes[0]!.soldeCp } });
    expect(de("ruler")).toMatchObject({ bourseCp: 0, tenue: { coffreCp: 0, duCp: 0, aCompter: 12 } });
  });

  it("rien de calculé n'est gardé (règle 16), et la scène d'avant se relit", () => {
    const r = rattraper(t!, { saison: 14, bourseCp: 0, ville, graine: 42, talent: "fair" });
    expect(Object.keys(r.tenue).sort()).toEqual(["aCompter", "coffreCp", "depuis", "duCp", "fonction"]);
    const scene = emptyScene("p", { day: 1, hour: 8, minute: 0 });
    expect(zSceneState.parse(scene).fonctions).toBeUndefined();
    expect(zSceneState.parse({ ...scene, fonctions: { pj: [r.tenue] } }).fonctions).toEqual({ pj: [r.tenue] });
  });

  it("un PNJ : le lieu qu'il tient, son toit, son siège ; un héritier ne tient rien encore", () => {
    const pnj = { id: "a", cityId: "c", quartier: "market" as const };
    const genres = (p: object) => fonctionsDUnPnj({ ...pnj, ...p }).map((x) => x.genre);
    expect(genres({})).toEqual([]);
    expect(genres({ toit: "own", lieu: { id: "l", type: "workshop", nom: "La Teinture" } })).toEqual(["keeper", "owner"]);
    expect(genres({ siege: { genre: "throne", id: "e", nom: "Le trône", gens: 9_000 } })).toEqual(["ruler"]);
    expect(genres({ siege: { genre: "heir", id: "e", nom: "L'héritage", gens: 0 } })).toEqual([]);
    for (const x of fonctionsDUnPnj({ ...pnj, toit: "own", lieu: { id: "l", type: "inn", nom: "Le Gué" } })) expect(zFonction.safeParse(x).success).toBe(true);
  });
});

describe("les faits nouveaux (§12.13)", () => {
  const p = { quand: { annee: 1200, saison: 1 }, ville: "s1", source: "personnage" as const };
  it("une maison ne pèse pas, une charge de ville oui, une décision publique toujours, une fondation à trois villes ou par la loi", () => {
    expect(pese(faitDeFonction("fonction_prise", fonction("owner"), "x", p), 4_000)).toBe(false);
    expect(pese(faitDeFonction("fonction_perdue", fonction("office"), "x", p), 4_000)).toBe(true);
    expect(pese(faitDeDecision(fonction("ruler"), "wage_cap", "x", p), 4_000)).toBe(true);
    expect([2, 3].map((villes) => pese(faitDeFondation("u", "x", { villes, statut: false }, p), 4_000))).toEqual([false, true]);
    expect(pese(faitDeFondation("u", "x", { villes: 1, statut: true }, p), 4_000)).toBe(true);
    expect(rangDeSaison(p.quand)).toBe(4_801);
  });
  it("le même fait noté deux fois n'en fait qu'un", () => {
    const f = faitDeFonction("fonction_prise", fonction("lord"), "x", p);
    expect(cumuler(cumuler([], f), f)).toEqual([f]);
  });
});
