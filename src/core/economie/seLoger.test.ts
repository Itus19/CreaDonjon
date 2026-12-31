import { describe, expect, it } from "vitest";
import type { PriceListOffer } from "../schemas/blocks/priceList";
import { maisonVide, passerLesJours } from "../rules/maisonDuPersonnage";
import { SERVICES_SRD } from "../rules/servicesSrd";
import type { GenreDePassage } from "../worldgen/passages";
import { phraseDesServicesFr, phraseDuLogis, vueDuLogis } from "../../i18n/logementFr";
import { auxPrixDesServices, ecartDesServices } from "./carteDesServices";
import { LANDLORDS, type Landlord } from "./logement";
import { bourseDuCommanditaire, devoirAuPersonnage, partager, type Commanditaire } from "./recompense";
import { duAuLogis, logisAPrendre, paroleDeLogis, repondreAuLogis, type VilleOuSeLoger } from "./seLoger";
import { tablesDIci, type VilleDesServices } from "./services";

const BRUMEVAL: VilleDesServices = { taille: "ville", richesse: 1.3, vivres: 1, passages: new Set<GenreDePassage>(["foire"]), epidemie: false, travail: { journee: 1.1, qualifie: 1.1 } };
const PORT_CENDRE: VilleDesServices = { taille: "bourgade", richesse: 0.8, vivres: 1.96, passages: new Set(), epidemie: false, travail: { journee: 0.8, qualifie: 0.8 } };
const NUIT: PriceListOffer = { id: "lodging-1", label: "Une nuit à l'auberge", group: "lodging", price: { amount: 5, coin: "sp" } };
const REPAS: PriceListOffer = { id: "mains-1", label: "Ragoût", group: "mains", price: { amount: 3, coin: "sp" } };
const EPEE: PriceListOffer = { id: "goods-1", label: "Épée", group: "goods", price: { amount: 15, coin: "gp" } };

describe("la carte au prix de la ville (§10.7)", () => {
  const prix = (v: VilleDesServices | null, q: Parameters<typeof auxPrixDesServices>[2]) => auxPrixDesServices([NUIT, REPAS, EPEE], v, q).map((o) => o.price);
  it("les deux villes s'y lisent, et une épée n'y change pas", () => {
    expect(prix(BRUMEVAL, "merchant")).toEqual([{ amount: 10, coin: "sp" }, { amount: 6, coin: "sp" }, { amount: 15, coin: "gp" }]);
    expect(prix(PORT_CENDRE, "gate")).toEqual([{ amount: 3, coin: "sp" }, { amount: 24, coin: "cp" }, { amount: 15, coin: "gp" }]);
    expect(prix(null, "gate")).toEqual([NUIT.price, REPAS.price, EPEE.price]);
  });
  it("un plat qui suit déjà sa denrée ne paie pas les vivres deux fois", () => {
    const [seul, suivi] = [{ ...REPAS, price: { amount: 10, coin: "gp" as const } }, { ...REPAS, price: { amount: 10, coin: "gp" as const }, family: "fish" as const }].map((o) => auxPrixDesServices([o], PORT_CENDRE, null)[0]!.price.amount);
    expect([seul, suivi]).toEqual([12, 8]);
  });
  it("dit pourquoi quand le prix s'écarte, et se tait sinon", () => {
    expect(ecartDesServices(BRUMEVAL, null)).toEqual({ sens: "cher", raison: "foire" });
    expect(ecartDesServices(PORT_CENDRE, "gate")).toEqual({ sens: "bon_marche", raison: "bas_quartier" });
    expect(ecartDesServices(PORT_CENDRE, null)).toEqual({ sens: "bon_marche", raison: "pauvre" });
    expect(ecartDesServices({ ...PORT_CENDRE, richesse: 1 }, null)).toBeNull();
    expect(ecartDesServices(null, "castle")).toBeNull();
    expect(phraseDesServicesFr({ sens: "cher", raison: "foire" })).toContain("foire");
  });
  it("la journée de vie se paie au prix d'ici ; au réglage simple, c'est la table", () => {
    expect(tablesDIci(null, null)).toBe(SERVICES_SRD);
    expect(tablesDIci(PORT_CENDRE, null).trainDeVieCp.pauvre).toBe(22);
    expect(tablesDIci(BRUMEVAL, null).gagesCp).toEqual(SERVICES_SRD.gagesCp);
  });
});

const ou = (landlord: Landlord = "houses", ville: VilleDesServices | null = BRUMEVAL): VilleOuSeLoger => ({ cityId: "v", ville, landlord, quartiers: ["castle", "market", "slum", "gate"] });

describe("ce qui se prend ici", () => {
  it("un quartier par ligne, jamais le château ; rien à acheter là où les murs ne se vendent pas", () => {
    expect([...new Set(logisAPrendre(ou()).map((o) => o.quartier))]).toEqual(["slum", "gate", "market"]);
    expect(LANDLORDS.filter((l) => logisAPrendre(ou(l)).some((o) => o.toit === "own"))).toEqual(["houses", "self"]);
    for (const l of LANDLORDS) expect(logisAPrendre(ou(l)).some((o) => o.toit === "lodger")).toBe(true);
    expect(logisAPrendre({ ...ou(), quartiers: ["farm"] }).length).toBeGreaterThan(0);
  });

  it("chaque phrase que l'écran propose est comprise telle quelle", () => {
    const offres = logisAPrendre({ ...ou(), quartiers: ["slum", "gate", "craftsmen", "market", "merchant", "patriciate"] });
    const vue = vueDuLogis({ logis: undefined, cityId: "v", jour: 1, landlord: "houses", offres, ecart: null });
    const phrases = vue.quartiers.flatMap((q) => q.cases.map((c) => c.phrase));
    expect(phrases).toHaveLength(offres.length);
    expect(phrases.map(paroleDeLogis)).toEqual(offres.map((o) => ({ geste: "prendre", toit: o.toit, quartier: o.quartier })));
  });

  it("une nuit d'auberge, une bière ou une maison où l'on entre ne sont pas un logis", () => {
    for (const t of ["Je loue une chambre pour la nuit.", "Je prends une bière.", "J'entre dans la maison.", "Je paie l'aubergiste.", "Je quitte la ville.", "Je m'installe à une table."]) expect(paroleDeLogis(t), t).toBeNull();
    expect(paroleDeLogis("J'achète une maison dans les beaux quartiers")).toEqual({ geste: "prendre", toit: "own", quartier: "patriciate" });
    expect(paroleDeLogis("Je paie mon loyer.")).toEqual({ geste: "regler" });
    expect(paroleDeLogis("Je quitte ma chambre chez l'habitant.")).toEqual({ geste: "quitter" });
  });
});

describe("se loger", () => {
  const dire = (texte: string, p: { logis?: Parameters<typeof duAuLogis>[0]; bourseCp?: number; ou?: VilleOuSeLoger } = {}) => repondreAuLogis(paroleDeLogis(texte)!, { logis: p.logis, ou: p.ou ?? ou(), bourseCp: p.bourseCp ?? 1_000_000, jour: 5 })!;

  it("un logis se paie au terme échu, une chambre d'avance ; sans l'argent, rien n'est conclu", () => {
    const logis = dire("Je m'installe dans un logis au mois, quartier du marché.");
    expect(logis).toMatchObject({ payeCp: 0, logis: { toit: "rent", quartier: "market", parMoisCp: 1_400, prochaine: 35 }, suite: { sorte: "installe" } });
    const chambre = dire("Je m'installe chez l'habitant.");
    expect(chambre.logis).toMatchObject({ toit: "lodger", quartier: "slum" });
    expect(chambre.payeCp).toBe(chambre.logis!.parMoisCp);
    expect(dire("Je m'installe chez l'habitant.", { bourseCp: 3 })).toMatchObject({ payeCp: 0, logis: undefined, suite: { sorte: "trop_cher" } });
    expect(dire("Je m'installe dans une maison à moi.", { ou: ou("temple") }).suite).toEqual({ sorte: "pas_ici", toit: "own" });
  });

  it("qui doit un loyer règle d'abord ; l'arriéré se paie avant les mois en cours", () => {
    const logis = { ...dire("Je m'installe dans un logis au mois, quartier du marché.").logis!, impayes: 1, arriereCp: 500 };
    expect(dire("Je m'installe chez l'habitant.", { logis }).suite).toEqual({ sorte: "arriere", duCp: 1_900 });
    expect(dire("Je paie mon loyer.", { logis })).toMatchObject({ payeCp: 1_900, logis: { impayes: 0, arriereCp: 0 }, suite: { resteCp: 0 } });
    expect(dire("Je paie mon loyer.", { logis, bourseCp: 800 })).toMatchObject({ payeCp: 500, logis: { impayes: 1, arriereCp: 0 }, suite: { resteCp: 1_400 } });
    const parti = dire("Je quitte mon logis.", { logis });
    expect(parti.logis).toMatchObject({ toit: "street", arriereCp: 1_900 });
    expect(phraseDuLogis(parti.suite)).toContain("doit encore");
  });

  it("une maison achetée reste à soi : on y revient sans la payer de nouveau", () => {
    const maison = dire("Je m'installe dans une maison à moi, quartier du marché.");
    expect(maison).toMatchObject({ payeCp: 1_400 * 180, logis: { toit: "own", parMoisCp: 0 } });
    const parti = dire("Je quitte mon logis.", { logis: maison.logis });
    expect(parti.logis!.biens).toEqual([{ cityId: "v", quartier: "market" }]);
    const retour = dire("Je m'installe dans une maison à moi, quartier du marché.", { logis: parti.logis, bourseCp: 0 });
    expect(retour).toMatchObject({ payeCp: 0, logis: { toit: "own" } });
    expect(retour.logis).not.toHaveProperty("biens");
  });
});

describe("la bourse de qui promet", () => {
  const c = (p: Partial<Commanditaire> = {}): Commanditaire => ({ aisance: "enough", archetype: "artisan", institution: null, ...p });
  it("un mois de sa vie pour une personne, une saison pour une maison noble, la caisse à la mesure de sa force pour une guilde", () => {
    const vie = SERVICES_SRD.trainDeVieCp;
    expect(bourseDuCommanditaire(c())).toBe(vie.modeste * 30);
    expect(bourseDuCommanditaire(c({ aisance: "poor" }))).toBe(0);
    expect(bourseDuCommanditaire(c({ aisance: "wealthy", archetype: "noble" }))).toBe(vie.aristocratique * 90);
    expect(bourseDuCommanditaire(c({ aisance: "poor", institution: 0.5 }))).toBe(vie.confortable * 45);
  });
  it("au-delà, le reste est dû, et se rend mois par mois ; rien ne se perd", () => {
    const { payeCp, duCp } = partager(5_000, bourseDuCommanditaire(c()));
    expect([payeCp, duCp]).toEqual([3_000, 2_000]);
    expect(partager(100, 3_000)).toEqual({ payeCp: 100, duCp: 0 });
    let m = devoirAuPersonnage(maisonVide(1), { avec: "mira", nom: "Mira", cityId: "v", jour: 1, duCp, commanditaire: c() });
    let recu = 0;
    for (let jour = 31; m.dettes.length > 0 && jour < 400; jour += 30) {
      const r = passerLesJours(m, { jour, cityId: "v", joursParAn: 365 });
      m = r.maison;
      recu += r.recuCp;
    }
    expect(recu).toBe(2_000);
    expect(m.dettes).toEqual([]);
  });
});
