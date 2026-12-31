import { describe, expect, it } from "vitest";
import { zQuestBlockData } from "../schemas/blocks/quest";
import { construireQueteProposee, etapesConstatees, repondreALOffre, RIEN_A_CONSTATER, validerAnnonce, type ContexteDEtape } from "./soloQuests";
import { niveauDeLaSource } from "./compagniesRivales";
import { GENRES_D_AFFICHE, SANS_FAIT, tableauDe, type FaitsDuTableau, type MaisonAuTableau } from "./tableauDeQuetes";

/** V4-353 (`specs/societes.md` §11.6) — le tableau : une vue des faits du monde. */
const COMPTOIR: MaisonAuTableau = { cityId: "brumeval", nom: "Brumeval", forme: "counter", force: 4, population: 5_000, richesse: "correcte" };
const SALLE: MaisonAuTableau = { ...COMPTOIR, forme: "hall", force: 9 };
const ici = { jours: 0, memePays: true };
const MENACE = { ...ici, seed: 7, nom: "Morts qui se relèvent (Brumeval)", ville: "Brumeval", etape: 1, empire: 40, prime: true };
const BANDE = { id: "bande:780:v", genre: "brigands" as const, cause: "famine" as const, effectif: 40, chefs: ["Aude"], ville: "Brumeval", vers: ["Orsène"] };
const garin = { id: "garin", nom: "Garin" };

const faits = (p: Partial<FaitsDuTableau> = {}): FaitsDuTableau => ({ jour: 10, ...SANS_FAIT, ...p });
const TOUT = faits({
  menaces: [MENACE, { ...MENACE, seed: 8, etape: 3 }],
  bandes: [BANDE],
  convois: [{ ...ici, jours: 2, vers: { id: "orsene", nom: "Orsène" }, denree: "grain", nomDeLaDenree: "du grain", bande: true }],
  lieux: [{ ...ici, jours: 1, id: "tour", nom: "Tour brisée", fp: 4 }],
  bete: { cle: "wolf", nom: "Loup", peau: "Peau de loup", fp: 0.25 },
  plante: { cle: "garance", nom: "Garance", rare: true, pour: garin },
  disparus: [{ id: "lise", nom: "Lise" }],
  intrigues: [{ seed: 3, victime: garin, bourseCp: 9_000 }],
  liens: [{ de: garin, vers: { id: "mira", nom: "Mira" } }],
  fetes: [{ genre: "foire", fin: 16 }],
  perdues: [{ ...ici, nom: "les Trois Lanternes", titre: "Les morts du gué", rang: 2, membre: { id: "odran", nom: "Odran" }, depuis: 5 }],
});
const parGenre = (g: string) => tableauDe(COMPTOIR, TOUT).find((a) => a.genre === g)!;

describe("ce qui s'affiche", () => {
  it("un monde sans fait a un tableau vide", () => {
    expect(tableauDe(COMPTOIR, faits())).toEqual([]);
    expect(tableauDe(SALLE, faits())).toEqual([]);
  });
  it("les douze genres, chacun citant son fait et prêt à devenir une quête", () => {
    const affiches = tableauDe(COMPTOIR, TOUT);
    expect(new Set(affiches.map((a) => a.genre))).toEqual(new Set(GENRES_D_AFFICHE));
    for (const a of affiches) {
      expect(a.fait).toMatch(/^\p{Lu}.*\.$/u);
      expect(a.source).not.toBe("");
      const valide = validerAnnonce(a.quete, { titresConnus: [] });
      if (!valide.ok) throw new Error(valide.raison);
      expect(zQuestBlockData.safeParse(construireQueteProposee(valide, { giverId: null, rewards: [], newId: () => "x" })).success).toBe(true);
      expect(a.quete.objectives.some((o) => o.check)).toBe(true);
    }
    expect(new Set(affiches.map((a) => a.quete.title)).size).toBe(affiches.length);
  });
  it("le rang vient du danger du fait", () => {
    const rangs = Object.fromEntries(tableauDe(COMPTOIR, TOUT).map((a) => [a.genre, a.rang]));
    expect(rangs).toEqual({ threat: 1, call: 3, bounty_band: 1, escort: 1, survey: 2, hunt: 0, gather: 1, missing: 1, inquiry: 1, delivery: 0, guard: 0, rescue: 2 });
  });
  it("une menace que personne ne paie ne s'affiche pas, sauf quand le lieu est perdu", () => {
    expect(tableauDe(COMPTOIR, faits({ menaces: [{ ...MENACE, prime: false }] }))).toEqual([]);
    expect(tableauDe(COMPTOIR, faits({ menaces: [{ ...MENACE, prime: false, etape: 3 }] }))[0]).toMatchObject({ genre: "call", pourTous: true });
  });
  it("V4-360 — le grand donjon a une affiche par niveau, au rang de ce niveau, que la ville paie", () => {
    const donjon = { ...ici, jours: 1, id: "antre", lieuId: "lieu:7:b", nom: "Antre de Vharzul", niveau: 4, rang: 2 as const };
    const [a] = tableauDe(COMPTOIR, faits({ donjons: [donjon] }));
    const [b] = tableauDe(COMPTOIR, faits({ donjons: [{ ...donjon, niveau: 5 }] }));
    expect(a).toMatchObject({ genre: "survey", source: "antre#4", rang: 2 });
    expect(a!.quete.objectives[0]!.check).toEqual({ kind: "level_reached", place: "lieu:7:b", level: 4 });
    expect(b!.source).not.toBe(a!.source);
    expect(b!.quete.title).not.toBe(a!.quete.title);
    expect(niveauDeLaSource(a!.source)).toEqual({ page: "antre", niveau: 4 });
    expect(niveauDeLaSource("tour")).toBeNull();
  });
  it("une épidémie appelle des remèdes", () => {
    const [a] = tableauDe(COMPTOIR, faits({ epidemie: { plante: { cle: "sauge", nom: "Sauge" }, pour: garin } }));
    expect(a).toMatchObject({ genre: "call", rang: 0, pourTous: true });
  });
});

describe("la portée", () => {
  const loin = (jours: number, memePays: boolean) => faits({ menaces: [{ ...MENACE, jours, memePays }] });
  it("un jour pour un panneau, trois pour un comptoir, tout le pays pour une salle", () => {
    expect(tableauDe({ ...COMPTOIR, forme: "board" }, loin(2, true))).toHaveLength(0);
    expect(tableauDe(COMPTOIR, loin(3, false))).toHaveLength(1);
    expect(tableauDe(COMPTOIR, loin(4, true))).toHaveLength(0);
    expect(tableauDe(SALLE, loin(12, true))).toHaveLength(1);
    expect(tableauDe(SALLE, loin(12, false))).toHaveLength(0);
  });
});

describe("la prime et l'échéance", () => {
  it("ne dépasse jamais la bourse de qui paie, et laisse sa part à la guilde", () => {
    expect(tableauDe(COMPTOIR, faits({ intrigues: [{ seed: 3, victime: garin, bourseCp: 1_000 }] }))[0]!.primeCp).toBe(900);
    const pauvre = { ...COMPTOIR, population: 200 };
    expect(tableauDe(pauvre, faits({ menaces: [{ ...MENACE, etape: 3 }] }))[0]!.primeCp).toBeLessThanOrEqual(2_000);
  });
  it("est la même à chaque lecture", () => {
    expect(tableauDe(COMPTOIR, TOUT)).toEqual(tableauDe(COMPTOIR, TOUT));
  });
  it("une menace porte la date où elle empire, et tombe ce jour-là", () => {
    expect(parGenre("threat").echeance).toBe(40);
    expect(tableauDe(COMPTOIR, { ...faits({ menaces: [MENACE] }), jour: 40 })).toEqual([]);
  });
});

describe("ce que le moteur constate", () => {
  const prise = (genre: string) => {
    const valide = validerAnnonce(parGenre(genre).quete, { titresConnus: [] });
    if (!valide.ok) throw new Error(valide.raison);
    let n = 0;
    const r = repondreALOffre(construireQueteProposee(valide, { giverId: null, rewards: [], newId: () => `o${++n}` }), "accept");
    if (!r.ok) throw new Error(r.raison);
    return r.data;
  };
  const vu = (genre: string, ctx: Partial<ContexteDEtape>) => etapesConstatees(prise(genre), { ...RIEN_A_CONSTATER, ...ctx });
  it("la bande est brisée quand son chef tombe, ou qu'il en reste trop peu", () => {
    const perte = (force: number, chefs?: number) => ({ pertesDesBandes: [{ genre: "bande_touchee" as const, bande: BANDE.id, force, ...(chefs ? { chefs } : {}) }] });
    expect(vu("bounty_band", perte(5))).toEqual([]);
    expect(vu("bounty_band", perte(5, 1))).toEqual(["o1"]);
    expect(vu("bounty_band", perte(31))).toEqual(["o1"]);
  });
  it("le convoi arrive avec le personnage dans la ville promise", () => {
    expect(vu("escort", { ville: "brumeval" })).toEqual([]);
    expect(vu("escort", { ville: "orsene" })).toEqual(["o1"]);
  });
  it("on ne rend compte qu'après être allé voir", () => {
    expect(vu("survey", { ville: "brumeval" })).toEqual([]);
    const allee = prise("survey");
    allee.objectives[0]!.done = true;
    expect(etapesConstatees(allee, { ...RIEN_A_CONSTATER, ville: "brumeval" })).toEqual(["o2"]);
  });
  it("V4-360 — un niveau de donjon s'atteint dans ce lieu-là, à ce rang ou plus bas", () => {
    const [a] = tableauDe(COMPTOIR, faits({ donjons: [{ ...ici, id: "antre", lieuId: "l", nom: "Antre", niveau: 4, rang: 2 }] }));
    const valide = validerAnnonce(a!.quete, { titresConnus: [] });
    if (!valide.ok) throw new Error(valide.raison);
    const r = repondreALOffre(construireQueteProposee(valide, { giverId: null, rewards: [], newId: () => "o" }), "accept");
    if (!r.ok) throw new Error(r.raison);
    const la = (niveau?: ContexteDEtape["niveau"]) => etapesConstatees(r.data, { ...RIEN_A_CONSTATER, ...(niveau ? { niveau } : {}) }).length > 0;
    expect([la(), la({ lieuId: "l", rang: 3 }), la({ lieuId: "autre", rang: 9 }), la({ lieuId: "l", rang: 4 }), la({ lieuId: "l", rang: 6 })]).toEqual([false, false, false, true, true]);
  });
  it("la garde tient si l'on est encore là le dernier jour", () => {
    expect(vu("guard", { ville: "brumeval", jour: 15 })).toEqual([]);
    expect(vu("guard", { ville: null, jour: 16 })).toEqual([]);
    expect(vu("guard", { ville: "brumeval", jour: 16 })).toEqual(["o1"]);
  });
});
