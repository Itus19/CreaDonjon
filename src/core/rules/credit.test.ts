import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, pente, phraseDeLaCondition, psycheCalculee } from "../worldgen/condition";
import { reprobation, cranDeLaReprobation } from "../worldgen/coutumes";
import { dettesDeCorpsAdmises, quiNeRendPas, statutDeLUsure, tauxDuPret } from "../worldgen/credit";
import { FORMES_DE_SERVITUDE } from "../worldgen/servitude";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS, type Valeur } from "../worldgen/valeurs";
import { betesASaisir, cePeutRendre, creancierNomme, emprunter, enCachette, nouveauCredit, offresDePret, paroleDeCredit, passerLesEcheances, PLAFOND_CP, preter, pretDeLArdoise, rembourser, saisieDuJour, sommeDite, termeDit, type Demande } from "./credit";
import { zCredit, type Credit, type Pret } from "./creditEtat";

const dixiemes = (cles: readonly Valeur[], v: Partial<Record<Valeur, number>>) => cles.map((k) => Math.round((v[k] ?? 0) * 10));
const LOI = (admises: string[]) => FORMES_DE_SERVITUDE.map((f) => (admises.includes(f) ? 2 : 0));
const ville = (v: Partial<Record<Valeur, number>>, plus: object = {}, present: object = {}): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland",
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: dixiemes(MORES_AXES, v), values: dixiemes(NOUVELLES_VALEURS, v), traces: [], labour: [{ sector: "land", owner: "house", bond: "wage", wage_setter: "custom", entry: "open" }], ...present },
    ...plus,
  });
/** Une société où l'usure est rejetée, dont on règle le commerce à part. */
const REJETTE = { piety: 1, mutual_aid: 1, commerce: -1 };
const OUVERTE = ville({ commerce: 1, piety: -0.5, mutual_aid: -0.5 });
const DEFENDUE = ville(REJETTE);
const QUI = { parente: false, deGuilde: false, marque: false };
const demande = (d: Partial<Demande> = {}): Demande => ({ montantCp: null, terme: "season", gage: null, caution: null, cache: false, chez: null, ...d });
const ANNEAU = { ligne: { id: "a", label: "Anneau", qty: 1 }, nom: "Anneau", valeurCp: 5_000 };
const MIRA = { id: "mira", nom: "Mira" };
const ICI = { cityId: "cite", jour: 100 };
const minuit = (c: Credit, p: Partial<Parameters<typeof passerLesEcheances>[1]> = {}) => passerLesEcheances(c, { jour: 190, cityId: "cite", bourseCp: 0, servitude: false, paroleHaute: false, gageDuJourCp: 20, debiteurs: new Map(), ...p });
const doit = (d: Partial<Demande>, v = OUVERTE, qui = QUI): Pret => {
  const r = emprunter(nouveauCredit(100), offresDePret(v, qui).offres, demande(d), ICI);
  if (typeof r === "string") throw new Error(r);
  return r.pret;
};
const avec = (...prets: Pret[]): Credit => ({ ...nouveauCredit(100), prets });

describe("le statut de l'usure", () => {
  it("suit le jugement de la ville, et le prêt réservé nomme à qui il revient", () => {
    expect(statutDeLUsure(OUVERTE)).toEqual({ statut: "open", groupe: null });
    expect(statutDeLUsure(DEFENDUE)).toEqual({ statut: "forbidden", groupe: null });
    // La même réprobation, un commerce qui n'est pas bas, et une minorité.
    const entreDeux = [0, 0.1, 0.2, 0.3].map((commerce) => ville({ piety: 1, mutual_aid: 1, commerce }, { peoples: [{ key: "Humains", share: 8 }, { key: "Gnomes", share: 2 }] }));
    const reservee = entreDeux.find((v) => ["shunned", "punished"].includes(cranDeLaReprobation(reprobation("usury", v))));
    expect(reservee).toBeDefined();
    expect(statutDeLUsure(reservee!)).toEqual({ statut: "reserved", groupe: { genre: "people", cle: "Gnomes" } });
    expect(statutDeLUsure({ ...reservee!, peoples: [] }).statut).toBe("forbidden");
  });

  it("là où l'usure est défendue, aucun prêt à intérêt ne s'offre au grand jour ; il en reste un, caché, bien plus cher", () => {
    const { offres } = offresDePret(ville(REJETTE, {}, { society: undefined }), { ...QUI, parente: true, deGuilde: true });
    expect(offres.filter((o) => !o.cache).map((o) => o.tauxAn)).toEqual([0, 0]);
    expect(offres.filter((o) => o.cache).map((o) => o.tauxAn)).toEqual([50]);
    expect(emprunter(nouveauCredit(1), offresDePret(DEFENDUE, QUI).offres, demande({ montantCp: 1_000 }), ICI)).toBe("personne");
    for (const c of ["person", "guild", "temple", "state"] as const) expect(tauxDuPret(c, "forbidden")).toBe(0);
  });
});

describe("emprunter et rendre", () => {
  it("V4-355 — au coffre de la guilde d'aventure, un mois de vie modeste sur parole ; une guilde de métier prête plus", () => {
    const chez = (plus: object) => offresDePret(OUVERTE, { ...QUI, ...plus }).offres.find((o) => o.creancier === "guild");
    expect(chez({})).toBeUndefined();
    expect(chez({ coffre: true })).toMatchObject({ suretes: ["word"], plafondCp: PLAFOND_CP.light });
    expect(chez({ coffre: true, deGuilde: true })).toMatchObject({ plafondCp: PLAFOND_CP.heavy });
  });

  it("un étranger ne reçoit rien sur parole ; sur un gage, la moitié de ce qu'il vaut, et l'intérêt est dit d'avance", () => {
    const { offres } = offresDePret(OUVERTE, QUI);
    expect(emprunter(nouveauCredit(100), offres, demande({ montantCp: 500 }), ICI)).toBe("surete");
    expect(emprunter(nouveauCredit(100), offres, demande({ montantCp: 2_600, gage: ANNEAU }), ICI)).toBe("trop");
    const pret = doit({ gage: ANNEAU });
    // Un cinquième par an, pour une saison : un vingtième.
    expect(pret).toMatchObject({ principalCp: 2_500, resteCp: 2_625, surete: "pledge", terme: 190 });
    expect(zCredit.parse(avec(pret))).toEqual(avec(pret));
    expect(emprunter(nouveauCredit(100), offresDePret(OUVERTE, { ...QUI, marque: true }).offres, demande({ gage: ANNEAU }), ICI)).toBe("personne");
  });

  it("les siens prêtent sans rien prendre, avant tout autre", () => {
    expect(doit({}, OUVERTE, { ...QUI, parente: true, deGuilde: true })).toMatchObject({ proche: true, principalCp: PLAFOND_CP.light, resteCp: PLAFOND_CP.light });
  });

  it("on rend en plusieurs fois ; la dernière efface la dette et la marque", () => {
    const fuite: Pret = { ...doit({ montantCp: 1_000 }, OUVERTE, { ...QUI, parente: true }), enFuite: true };
    const un = rembourser({ ...avec(fuite), marques: ["cite"] }, fuite, 400)!;
    expect(un).toMatchObject({ payeCp: 400, fini: false, credit: { marques: ["cite"] } });
    expect(rembourser(un.credit, un.credit.prets[0]!, 9_999)).toMatchObject({ payeCp: 600, fini: true, credit: { prets: [], marques: [] } });
    expect(rembourser(avec(fuite), fuite, 0)).toBeNull();
  });
});

describe("qui ne rend pas : le même ordre pour tout le monde", () => {
  it("le gage, la caution, la saisie, la servitude là où la loi l'admet, sinon la fuite", () => {
    const base = { duCp: 100, cache: false, saisissableCp: 30, servitude: false };
    expect(quiNeRendPas({ ...base, surete: "pledge" })).toEqual([{ quoi: "pledge_lost" }]);
    expect(quiNeRendPas({ ...base, surete: "surety" })).toEqual([{ quoi: "surety_pays", cp: 100 }]);
    expect(quiNeRendPas({ ...base, surete: "word" })).toEqual([{ quoi: "seized", cp: 30 }, { quoi: "flight", cp: 70 }]);
    expect(quiNeRendPas({ ...base, surete: "word", servitude: true })).toEqual([{ quoi: "seized", cp: 30 }, { quoi: "bonded", cp: 70 }]);
    expect(quiNeRendPas({ ...base, surete: "word", saisissableCp: 100, servitude: true })).toEqual([{ quoi: "seized", cp: 100 }]);
    expect(quiNeRendPas({ ...base, surete: "word", cache: true, servitude: true })).toEqual([{ quoi: "flight", cp: 100 }]);
  });

  it("le personnage : prévenu une fois, puis le gage est perdu et la dette avec", () => {
    const c = avec(doit({ gage: ANNEAU }));
    const avant = minuit(c, { jour: 185 });
    expect(avant.suites.map((s) => s.quoi)).toEqual(["preavis"]);
    expect(minuit(avant.credit, { jour: 186 }).suites).toEqual([]);
    const apres = minuit(avant.credit);
    expect(apres.suites).toMatchObject([{ quoi: "defaut", etape: { quoi: "pledge_lost" } }]);
    expect(apres.credit).toMatchObject({ prets: [], marques: [] });
  });

  it("quand la bourse ne suffit pas, on prend ses bêtes : celle qui couvre, sinon la plus chère d'abord", () => {
    const betes = [{ id: "m", nom: "Mule", qty: 2, prixCp: 800 }, { id: "c", nom: "Cheval", qty: 1, prixCp: 7_500 }];
    expect(betesASaisir(betes, 300).map((b) => b.nom)).toEqual(["Mule"]);
    expect(betesASaisir(betes, 600)).toEqual([{ id: "c", nom: "Cheval", cp: 3_750 }]);
    expect(betesASaisir(betes, 4_000).map((b) => b.nom)).toEqual(["Cheval", "Mule"]);
    expect(betesASaisir(betes, 0)).toEqual([]);
    const c = avec(doit({ montantCp: 1_000 }, OUVERTE, { ...QUI, parente: true }), doit({ gage: ANNEAU }));
    expect(saisieDuJour(c, { jour: 190, cityId: "cite" })).toBe(1_000);
    expect(saisieDuJour(c, { jour: 190, cityId: "ailleurs" })).toBe(0);
  });

  it("la caution paie, et il lui doit la somme sans intérêt", () => {
    const r = minuit(avec(doit({ montantCp: 1_000, caution: MIRA })));
    expect(r.credit.prets).toMatchObject([{ du: true, avec: MIRA, resteCp: 1_050, surete: "word", proche: true }]);
  });

  it("sur parole : on saisit la bourse, puis il est marqué ; revenu avec de l'argent, il est quitte", () => {
    const c = avec(doit({ montantCp: 1_000 }, OUVERTE, { ...QUI, parente: true }));
    const r = minuit(c, { bourseCp: 300 });
    expect(r.mouvementCp).toBe(-300);
    expect(r.credit).toMatchObject({ prets: [{ resteCp: 700, enFuite: true }], marques: ["cite"] });
    expect(minuit(r.credit, { jour: 191 }).suites).toEqual([]);
    expect(minuit(r.credit, { jour: 191, cityId: null, bourseCp: 5_000 }).mouvementCp).toBe(0);
    const quitte = minuit(r.credit, { jour: 191, bourseCp: 5_000 });
    expect(quitte).toMatchObject({ mouvementCp: -700, credit: { prets: [], marques: [] } });
  });

  it("là où la loi l'admet, il sert son créancier, jour après jour ; s'il s'en va, il est en fuite", () => {
    const r = minuit(avec(doit({ montantCp: 1_000 }, OUVERTE, { ...QUI, parente: true })), { servitude: true });
    expect(r.credit).toMatchObject({ prets: [], servitude: { cityId: "cite", jours: 50 } });
    expect(minuit(r.credit, { jour: 240 })).toMatchObject({ suites: [{ quoi: "libere" }] });
    expect(minuit(r.credit, { jour: 240 }).credit.servitude).toBeUndefined();
    expect(minuit(r.credit, { jour: 192, cityId: null })).toMatchObject({ suites: [{ quoi: "evade" }], credit: { marques: ["cite"] } });
  });

  it("un PNJ qui n'a plus rien suit cet ordre, et n'est asservi que là où la loi l'admet", () => {
    const admise = ville({}, {}, { bondage: { law: LOI(["debt_bondage"]), share: 1, origin: null, market: "none" } });
    expect(dettesDeCorpsAdmises(admise)).toBe(true);
    const defauts = (v: SettlementBlockData) =>
      Array.from({ length: 1_500 }, (_, seed) => conditionDe({ seed, archetype: "journalier" }, v)).flatMap((c) => (c.dette?.defaut ? [{ c, attendu: quiNeRendPas({ surete: c.dette.surete!, duCp: 1, cache: false, saisissableCp: 0, servitude: dettesDeCorpsAdmises(v) })[0]!.quoi }] : []));
    for (const v of [admise, ville({})]) {
      const d = defauts(v);
      expect(d.length).toBeGreaterThan(20);
      for (const x of d) expect(x.c.dette!.defaut).toBe(x.attendu);
      expect(new Set(d.map((x) => x.c.dette!.defaut))).toEqual(new Set(["pledge_lost", "surety_pays", v === admise ? "bonded" : "flight"]));
      expect(phraseDeLaCondition(d[0]!.c, [], d[0]!.c.aisance)).toContain("Le terme est passé");
    }
    // Qui évite son créancier part plus tôt que la même personne sans terme passé.
    const fuyards = defauts(ville({})).filter((x) => x.attendu === "flight");
    const part = (f: (c: (typeof fuyards)[number]["c"]) => boolean) => fuyards.filter((x) => f(x.c)).length;
    expect(part((c) => pente(c, psycheCalculee(3), "leave"))).toBeGreaterThanOrEqual(part((c) => pente({ ...c, dette: { ...c.dette!, defaut: undefined } }, psycheCalculee(3), "leave")));
  });
});

describe("prêter à quelqu'un", () => {
  it("à intérêt seulement là où cela se fait au grand jour ; rendu selon ce que la personne a", () => {
    const p = { avec: MIRA, montantCp: 1_000, terme: "season" as const, interet: true, cityId: "cite", jour: 100 };
    expect(preter(nouveauCredit(100), { ...p, usure: statutDeLUsure(DEFENDUE) })).toBe("defendu");
    const r = preter(nouveauCredit(100), { ...p, usure: statutDeLUsure(OUVERTE) });
    if (typeof r === "string") throw new Error(r);
    expect(preter(r.credit, { ...p, usure: statutDeLUsure(OUVERTE) })).toBe("deja");
    const chez = (aisance: "destitute" | "poor" | "enough", servitude = false) => minuit(r.credit, { servitude, debiteurs: new Map([["mira", { aisance, travail: "precarious" as const }]]) });
    expect(chez("enough")).toMatchObject({ mouvementCp: 1_050, credit: { prets: [] } });
    expect(chez("poor")).toMatchObject({ mouvementCp: 525, suites: [{ quoi: "rendu" }, { quoi: "pas_rendu", etape: { quoi: "flight" } }], credit: { prets: [] } });
    expect(chez("destitute", true)).toMatchObject({ mouvementCp: 0, credit: { prets: [{ resteCp: 1_050, terme: 280 }] } });
    expect(cePeutRendre(100, { aisance: "poor", travail: "none" }, true)).toBe(100);
    // Absent, il ne reçoit rien, et la créance attend.
    expect(minuit(r.credit, { cityId: null }).credit.prets).toHaveLength(1);
  });

  it("l'ardoise d'un lieu est un prêt d'une personne d'ici, sur parole et sans intérêt", () => {
    expect(pretDeLArdoise({ locationId: "l", label: "Bière", priceCp: 4, creditor: "Mabelle" })).toEqual({ creancier: "person", surete: "word", tauxAn: 0, resteCp: 4, nom: "Mabelle", pour: "Bière" });
  });
});

describe("la parole", () => {
  it.each([
    ["Qui prête de l'argent, ici ?", "demande"],
    ["J'emprunte 20 po au temple pour un an.", "emprunter"],
    ["Je laisse mon anneau en gage chez un marchand.", "emprunter"],
    ["Peux-tu me prêter 5 po ?", "emprunter"],
    ["Je prête 20 po à Mira, à intérêt.", "preter"],
    ["Je rembourse ce que je dois à Mira.", "rembourser"],
    ["Je prête serment à la maison.", null],
    ["Je prête attention au bruit.", null],
    ["Je bois une bière.", null],
  ])("« %s »", (texte, attendu) => expect(paroleDeCredit(texte)).toBe(attendu));
  it("la somme, le terme, le créancier, la cachette", () => {
    expect(sommeDite("J'emprunte 2 po et 5 pa")).toBe(250);
    expect(sommeDite("J'emprunte un peu")).toBeNull();
    expect([termeDit("pour un an"), termeDit("vite")]).toEqual(["year", "season"]);
    expect([creancierNomme("au temple"), creancierNomme("à ma guilde"), creancierNomme("ici")]).toEqual(["temple", "guild", null]);
    expect(enCachette("Je cherche un usurier")).toBe(true);
  });
});
