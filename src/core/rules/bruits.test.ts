import { describe, expect, it } from "vitest";
import type { ParoleDIci } from "../worldgen/paroleEnVille";
import { biaisDuBruit, blesseSonSujet, bruitsVides, bruitVise, courtIci, ddDuBruit, ddDuDementi, dementir, estVrai, etouffer, faitsDesBruits, interetDuBruit, lancerUnBruit, lireLaParole, nomsPropres, parleDeja, poidsDuBruit, refusDeLaVoix, remplacer, sujetDuBruit, vivreLesBruits, voixPayee, zBruits, type Bruit } from "./bruits";

const VOIX_TOUTES = (["crier", "sermon", "market", "pedlars", "letters", "placards", "stage"] as const).map((voix) => ({ voix, atteint: "all" }) as unknown as ParoleDIci["voix"][number]);
const parole = (x: Partial<ParoleDIci> = {}): ParoleDIci => ({ cityId: "brumeval", voix: VOIX_TOUTES, regime: { censorship: "none", proclamation: "announcements", watch: "none" }, interdits: [], foiLesee: false, memeEtat: new Set(["brumeval"]), perdues: new Set(), gagnees: new Set(), ...x });
const JOUR = 100;
const base = { par: "pc" as const, auteur: { id: "pj", nom: "Ash" }, sujet: { genre: "guild" as const, id: null, nom: "les gens de métier de Brumeval" }, dit: "l'acier du maître de guilde casse", vrai: false, blesse: true, voix: "market" as const, cityId: "brumeval", siteId: "c1", ville: "Brumeval", heure: JOUR * 24 };
const lance = (x: Partial<Bruit> = {}) => lancerUnBruit(bruitsVides(14), { ...base, ...x });

describe("lire la parole (§9.7)", () => {
  it("reconnaît les sept gestes et ce qu'ils font dire", () => {
    expect(lireLaParole("Je fais courir le bruit que l'acier du maître casse.")).toEqual({ geste: "spread", dit: "l'acier du maître casse" });
    expect(lireLaParole("Je paie un barde pour raconter que le seigneur a fui")).toEqual({ geste: "pay", dit: "le seigneur a fui" });
    expect(lireLaParole("Je placarde : « Le pain manque »")).toEqual({ geste: "placard", dit: "Le pain manque" });
    expect(lireLaParole("Je demande au prêtre de prêcher que la guerre est un péché")?.geste).toBe("preach");
    expect(lireLaParole("Je démens le bruit : « l'acier casse ».")?.geste).toBe("deny");
    expect(lireLaParole("Je paie pour faire taire le bruit : « l'acier casse ».")).toEqual({ geste: "silence", dit: null });
    expect(lireLaParole("Je le menace pour qu'il se taise")?.geste).toBe("silence");
    expect(lireLaParole("J'écris une lettre à Lise de Marenque pour dire que le grain manque")).toEqual({ geste: "write", dit: "le grain manque" });
  });
  it("ne prend ni une question, ni un refus, ni une phrase ordinaire", () => {
    for (const p of ["Est-ce que je fais courir un bruit ?", "Je ne lance pas de rumeur.", "Je demande quelle rumeur court.", "Je paie le barde.", "J'entends que le roi est mort", "Je paie mon repas"]) expect([p, lireLaParole(p)?.dit ?? null]).toEqual([p, null]);
  });
  it("sait ce qu'il manque : le geste sans ce qu'il fait dire", () => expect(lireLaParole("Je lance une rumeur au marché")).toEqual({ geste: "spread", dit: null }));
  it("sait qui l'on paie", () => {
    expect(voixPayee("je paie la crieuse")).toBe("crier");
    expect(voixPayee("j'engage une troupe")).toBe("stage");
    expect(voixPayee("je paie un barde")).toBe("pedlars");
  });
});

describe("de qui il parle, et s'il est vrai", () => {
  const p = { connus: [{ id: "e1", nom: "Orsan Vell" }], ville: "Brumeval" };
  it("une personne nommée d'abord, puis le pouvoir, la foi, les métiers", () => {
    expect(sujetDuBruit("Orsan Vell a volé la couronne", p)).toEqual({ genre: "person", id: "e1", nom: "Orsan Vell" });
    expect(sujetDuBruit("le seigneur a fui", p).genre).toBe("power");
    expect(sujetDuBruit("les prêtres boivent", p).genre).toBe("faith");
    expect(sujetDuBruit("l'acier du maître de guilde casse", p).genre).toBe("guild");
    expect(sujetDuBruit("il neigera demain", p).genre).toBe("matter");
    expect(nomsPropres("on dit que Orsan Vell a menti à Lise")).toEqual(["Orsan Vell", "Lise"]);
  });
  it("louer n'est pas blesser, nier une qualité l'est", () => {
    expect(blesseSonSujet("le seigneur est juste")).toBe(false);
    expect(blesseSonSujet("le seigneur n'est pas juste")).toBe(true);
    expect(blesseSonSujet("le seigneur a fui")).toBe(true);
  });
  it("vrai seulement s'il redit un fait que le moteur tient", () => {
    const faits = [{ key: "epidemie", ville: "Marenque", ici: false }, { key: "disette", ville: "Brumeval", ici: true }];
    expect(estVrai("la peste est à Marenque", faits)).toBe(true);
    expect(estVrai("la peste est à Orme", faits)).toBe(false);
    expect(estVrai("le grain va manquer", faits)).toBe(true);
    expect(estVrai("la disette n'est pas là", faits)).toBe(false);
    expect(estVrai("l'acier casse", faits)).toBe(false);
  });
});

describe("qui tient une voix", () => {
  const contreLui = interetDuBruit({ sujet: { genre: "power", id: null, nom: "x" }, dit: "le seigneur a fui", blesse: true });
  it("refuse ce qui le blesse, et n'existe pas partout", () => {
    expect(contreLui.sujet).toBe("ruler");
    expect(refusDeLaVoix(parole(), "crier", contreLui)).toBe("wounded");
    expect(refusDeLaVoix(parole(), "pedlars", contreLui)).toBeNull();
    expect(refusDeLaVoix(parole(), "stage", contreLui)).toBeNull();
    expect(refusDeLaVoix(parole({ regime: { censorship: "licensed", proclamation: "official_story", watch: "informers" } }), "stage", contreLui)).toBe("wounded");
    expect(refusDeLaVoix(parole(), "sermon", interetDuBruit({ sujet: { genre: "faith", id: null, nom: "x" }, dit: "les prêtres boivent", blesse: true }))).toBe("wounded");
    expect(refusDeLaVoix(parole({ voix: [] }), "market", contreLui)).toBe("absent");
  });
  it("payée, elle dit ce qu'on lui demande ; le prêche y met les dieux", () => {
    expect(biaisDuBruit(parole(), "pedlars", contreLui)).toBe("plain");
    expect(biaisDuBruit(parole(), "sermon", contreLui)).toBe("pious");
    expect(biaisDuBruit(parole(), "placards", contreLui)).toBe("hostile");
    expect(biaisDuBruit(parole(), "placards", interetDuBruit(base))).toBe("plain");
  });
});

describe("les DD", () => {
  it("suivent ce que les gens croient déjà", () => {
    const p = { legitimite: 0, dejaDit: false };
    expect(ddDuBruit(base, p)).toBe(16);
    expect(ddDuBruit({ ...base, vrai: true }, p)).toBe(12);
    expect(ddDuBruit({ ...base, blesse: false }, p)).toBe(8);
    const seigneur = { ...base, sujet: { genre: "power" as const, id: null, nom: "x" } };
    expect(ddDuBruit(seigneur, { ...p, legitimite: 100 })).toBeGreaterThan(ddDuBruit(seigneur, { ...p, legitimite: -100 }));
    expect(ddDuDementi({ vrai: true, force: 1 })).toBeGreaterThan(ddDuDementi({ vrai: false, force: 1 }));
  });
});

describe("le bruit du §9.8, de bout en bout", () => {
  const route = (id: string) => (id === "brumeval" ? 8 * 24 : 0);
  it("met huit jours à gagner Marenque, le maître dément par un barde, et remonte à son auteur", () => {
    const { bruits, bruit } = lance();
    expect(bruit.vrai).toBe(false);
    expect(zBruits.parse(bruits)).toEqual(bruits);
    // Sur place, tout de suite ; à Marenque, au huitième jour, par un colporteur.
    const ici = faitsDesBruits(bruits, { cityId: "brumeval", jour: JOUR, heure: JOUR * 24, route, parole: parole() });
    expect(ici.map((f) => f.phrase)).toEqual(["Au marché, on raconte : « l'acier du maître de guilde casse. »"]);
    const marenque = (jour: number, b = bruits) => faitsDesBruits(b, { cityId: "marenque", jour, heure: jour * 24, route, parole: parole({ cityId: "marenque" }) });
    expect(marenque(JOUR + 7)).toEqual([]);
    expect(marenque(JOUR + 8)).toMatchObject([{ voix: "pedlars", ailleurs: true, origine: "brumeval", jour: JOUR + 8, phrase: "Un colporteur raconte : « à Brumeval, on dit ceci : l'acier du maître de guilde casse. »" }]);
    // Deux semaines, et des dés heureux pour le maître.
    const suite = vivreLesBruits(bruits, { semaine: 17, d20: () => 18 });
    expect(suite.suites.map((s) => s.quoi)).toEqual(["denied", "found_out"]);
    const b = suite.bruits.liste[0]!;
    expect(b.dementi).toMatchObject({ par: "target", tenu: true });
    expect(b.decouvert).toBeDefined();
    // Le démenti suit la même route.
    const jour = b.dementi!.jour;
    expect(marenque(jour + 7, suite.bruits)).toHaveLength(1);
    expect(marenque(jour + 8, suite.bruits)[1]!.phrase).toContain("On fait démentir");
    expect(poidsDuBruit(b, false)).toBeNull();
    // La riposte passe par la même fonction, et le personnage la dément.
    const riposte = lancerUnBruit(suite.bruits, { ...base, par: "npc", auteur: { id: null, nom: "les gens de métier" }, sujet: { genre: "person", id: "pj", nom: "Ash" }, dit: "Ash vend des mensonges", heure: 120 * 24 });
    expect(riposte.bruits.liste).toHaveLength(2);
    const vise = bruitVise(riposte.bruits, "Je démens ce bruit", { cityId: "brumeval", heure: 121 * 24, route: () => 0, pcEntityId: "pj" })!;
    expect(vise.id).toBe(riposte.bruit.id);
    const apres = remplacer(riposte.bruits, dementir(vise, { jour: 121, par: "pc", tenu: true }));
    expect(bruitVise(apres, "Je démens ce bruit", { cityId: "brumeval", heure: 121 * 24, route: () => 0, pcEntityId: "pj" })).toBeNull();
  });
  it("sans chance, personne ne remonte à lui et le démenti ne prend pas", () => {
    const { bruits, suites } = vivreLesBruits(lance().bruits, { semaine: 17, d20: () => 2 });
    expect(suites.map((s) => s.quoi)).toEqual(["denied"]);
    expect(bruits.liste[0]).toMatchObject({ dementi: { tenu: false }, indices: 0 });
  });
});

describe("étouffer, peser, voyager", () => {
  it("un bruit étouffé ne se dit plus ; s'il se sait, il pèse double", () => {
    const { bruits, bruit } = lance({ sujet: { genre: "power", id: null, nom: "x" } });
    const tus = remplacer(bruits, etouffer(bruit, JOUR));
    expect(faitsDesBruits(tus, { cityId: "brumeval", jour: JOUR, heure: JOUR * 24, route: () => 0, parole: parole() })).toEqual([]);
    expect(poidsDuBruit(tus.liste[0]!, true)).toBeNull();
    const { bruits: sus, suites } = vivreLesBruits(tus, { semaine: 15, d20: () => 17 });
    expect(suites[0]!.quoi).toBe("leaked");
    const b = sus.liste[0]!;
    expect(b.force).toBe(2);
    expect(poidsDuBruit(b, true)).toEqual({ genre: "contest_helped", force: 1 });
    expect(poidsDuBruit(bruit, true)).toEqual({ genre: "contest_helped", force: 0.5 });
  });
  it("une lettre n'atteint que sa ville, un bruit s'oublie après une saison", () => {
    const lettre = lance({ voix: "letters", vers: "marenque" }).bruit;
    expect(courtIci(lettre, { cityId: "brumeval", heure: 101 * 24, route: () => 0 })).toBeNull();
    expect(courtIci(lettre, { cityId: "marenque", heure: 101 * 24, route: () => 24 })).toBe(0);
    expect(courtIci(lance().bruit, { cityId: "marenque", heure: 101 * 24, route: () => null })).toBeNull();
    expect(vivreLesBruits(lance().bruits, { semaine: 40, d20: () => 1 }).bruits.liste).toEqual([]);
  });
  it("on ne redit pas du même sujet au même endroit", () => {
    const { bruits, bruit } = lance();
    expect(parleDeja(bruits, bruit.sujet, { cityId: "brumeval", heure: JOUR * 24 })).toBe(true);
    expect(parleDeja(bruits, bruit.sujet, { cityId: "marenque", heure: JOUR * 24 })).toBe(false);
  });
});
