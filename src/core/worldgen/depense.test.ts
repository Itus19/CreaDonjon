import { describe, expect, it } from "vitest";
import { LEVIES, REGLES_DE_LEVEE } from "./armes";
import { EMEUTE, GREVE, griefContre, issueDe, tortDe, type MesuresDeContestation, type MomentDeLIssue } from "./contestation";
import { coupesDeLAnnee, forceDeLaLevee, ordreDesPostes, peutPrendreLeTrone, postesPayes, postesVoulus, seMutine, tireSurLesSiens, type ImpotRessenti, type Poste } from "./depense";
import { deplacementDe } from "./deplacements";
import { direLaLoi, direLIssue } from "./direLaContestation";
import type { Groupe } from "./groupes";
import { cleDeLoi, loiDeLaCle, type Loi } from "./lois";
import { regimeDeDepart, type Regime } from "./regimeAxes";
import { VALEURS } from "./valeurs";

const groupe = (cle: string, x: Partial<Groupe> = {}): Groupe => ({ genre: "class", cle, part: 0.2, bourse: 0.3, rang: 0.5, organisation: 0.1, secret: false, ...x });
const PAUVRES = groupe("workers", { part: 0.7 });
const RICHES = groupe("owners", { part: 0.1, bourse: 0.8 });
const CLERGE = groupe("clergy", { part: 0.05, bourse: 0.55 });
const SOLDATS = groupe("arms", { part: 0.05, organisation: 0.5 });
const GENS = [RICHES, PAUVRES, CLERGE, SOLDATS];
const valeurs = VALEURS.map(() => 0);
const base = regimeDeDepart("orders", valeurs, 0);
const regime = (voice: Regime["voice"]): Regime => ({ ...base, voice, selection: "birth" });
const calme = { epidemie: false, rente: false, entretient: new Set<Poste>() };

describe("les postes (§7.3)", () => {
  it("le pouvoir paie d'abord ce que veulent les gens qu'il écoute", () => {
    expect(ordreDesPostes(GENS, { ...calme, regime: regime("owners") })[0]).toBe("guard");
    expect(ordreDesPostes(GENS, { ...calme, regime: regime("adults") })[0]).toBe("granaries");
    expect(ordreDesPostes(GENS, { ...calme, regime: regime("initiates") })).toEqual(["splendour", "guard"]);
    // Personne n'a voix : la cour paie sa garde et son faste.
    expect(ordreDesPostes(GENS, { ...calme, regime: regime("none") })).toEqual(["guard", "splendour"]);
  });

  it("le soin passe devant pendant une épidémie, on entretient ce qu'on a, et le grain se distribue sur une rente", () => {
    expect(ordreDesPostes(GENS, { ...calme, epidemie: true, regime: regime("none") })[0]).toBe("care");
    expect(ordreDesPostes(GENS, { ...calme, entretient: new Set(["granaries"]), regime: regime("none") })).toContain("granaries");
    expect(ordreDesPostes(GENS, { ...calme, regime: regime("adults") })).not.toContain("dole");
    expect(ordreDesPostes(GENS, { ...calme, rente: true, regime: regime("adults") })).toContain("dole");
    expect(ordreDesPostes(GENS, { ...calme, rente: true, regime: regime("none") })).not.toContain("dole");
  });

  it("un poste coûte un dixième d'année : le surplus en paie autant, un trésor à l'aise les paie tous, des coffres vides en coupent un par an", () => {
    expect(postesPayes(4, 0.3, 0.5, 0)).toBe(3);
    expect(postesPayes(4, -0.1, 0.5, 0)).toBe(0);
    expect(postesPayes(4, -0.1, 5, 0)).toBe(4);
    expect(postesPayes(4, 0.7, 0.5, 3)).toBe(1);
    let coupes = 0;
    for (let k = 0; k < 9; k++) coupes = coupesDeLAnnee(coupes, -1, 4);
    expect(coupes).toBe(4);
    expect(coupesDeLAnnee(coupes, 0.2, 4)).toBe(3);
  });

  it("qui se cache, qui est tenu et qui porte les armes ne demandent pas de poste", () => {
    for (const g of [{ ...PAUVRES, secret: true }, groupe("bonded", { genre: "bonded" }), SOLDATS]) expect(postesVoulus(g)).toEqual([]);
  });
});

const IMPOT: Loi = { sorte: "fiscal", assiette: "heads" };
const impot = (x: Partial<ImpotRessenti> = {}): ImpotRessenti => ({ percepteur: 1, paye: new Set(), coupe: new Set(), remise: false, ...x });
const mesures = (i?: ImpotRessenti): MesuresDeContestation => ({ valeurs, legitimite: 0.3, zele: 0.2, declin: false, ouverture: true, exemple: false, ...(i ? { impot: i } : {}) });

describe("le tort de l'impôt", () => {
  it("un fermier d'impôt fait plus mal qu'une commune ; un poste rendu et un impôt allégé font accepter", () => {
    // Un groupe qu'une attente déçue a déjà monté contre l'impôt : chaque cran s'y voit.
    const tort = (x: Partial<ImpotRessenti> = {}) => tortDe(IMPOT, PAUVRES, { ...mesures(impot(x)), declin: true });
    expect(tort({ percepteur: 1.5 })).toBeGreaterThan(tort());
    expect(tort({ percepteur: 0.7 })).toBeLessThan(tort());
    expect(tort({ paye: new Set(["granaries"]) })).toBeLessThan(tort());
    expect(tort({ remise: true })).toBeLessThan(tort());
    // La garde n'est pas pour eux.
    expect(tort({ paye: new Set(["guard"]) })).toBe(tort());
  });

  it("un impôt supportable ne met personne dans la rue", () => {
    expect(tortDe(IMPOT, PAUVRES, mesures(impot()))).toBe(0);
    expect(tortDe(IMPOT, PAUVRES, mesures(impot({ percepteur: 1.5, coupe: new Set(["granaries"]) })))).toBeGreaterThan(0);
  });

  it("un poste coupé fait monter le grief du groupe qui le voulait, et de lui seul", () => {
    const grief = (g: Groupe, x: Partial<ImpotRessenti>) => griefContre(IMPOT, g, mesures(impot(x)))?.grief ?? 0;
    const coupe = { coupe: new Set<Poste>(["granaries"]) };
    expect(grief(PAUVRES, coupe)).toBeGreaterThan(grief(PAUVRES, {}));
    expect(grief(CLERGE, coupe)).toBe(grief(CLERGE, {}));
    // Même qui ne paie rien se sent volé de ce qu'on lui a retiré.
    expect(grief(CLERGE, { coupe: new Set(["splendour"]) })).toBeGreaterThan(0);
  });
});

describe("l'armée et le pouvoir (§7.5)", () => {
  it("chaque levée se bat selon sa règle, et faiblit de sa propre façon", () => {
    const paix = { ansDeGuerre: 0, tresor: 1, venus: 1 };
    for (const l of LEVIES) expect(forceDeLaLevee(l, paix), l).toBe(REGLES_DE_LEVEE[l].force);
    expect(forceDeLaLevee("all_free", { ...paix, ansDeGuerre: 3 })).toBe(0.8);
    expect(forceDeLaLevee("paid", { ...paix, ansDeGuerre: 3 })).toBe(1.1);
    expect(forceDeLaLevee("mercenaries", { ...paix, tresor: -0.1 })).toBe(0);
    expect(forceDeLaLevee("sworn", { ...paix, venus: 0.5 })).toBeCloseTo(0.45);
  });

  it("qui vit de sa solde se mutine ; le pays en armes ne tire pas sur les siens, et ne renverse personne", () => {
    expect(LEVIES.filter(seMutine)).toEqual(["slave_soldiers", "paid"]);
    expect(LEVIES.filter((l) => !tireSurLesSiens(l))).toEqual(["all_adults", "all_free"]);
    expect(LEVIES.filter((l) => !peutPrendreLeTrone(l))).toEqual(["raised", "all_adults", "all_free"]);
  });

  it("un coup de force demande trois choses : une armée qui n'obéit pas d'abord, un tort, une légitimité basse", () => {
    const m: MomentDeLIssue = { degre: EMEUTE, regime: base, emprise: "lets_be", voix: false, part: 0.05, organisation: 0.5, tresor: -1, zele: 0.8, legitimite: 0.3, adoucissable: false, peutPartir: false, armee: true, solde: true };
    expect(issueDe(m, 0, 0)).toBe("coup");
    expect(issueDe({ ...m, legitimite: 0.7 }, 0, 0)).toBeNull();
    expect(issueDe({ ...m, armee: false }, 0, 0)).toBeNull();
    expect(issueDe({ ...m, degre: GREVE }, 0, 0)).toBeNull();
    expect(issueDe({ ...m, armee: false, solde: false }, 0, 0)).not.toBe("coup");
  });

  it("un coup de force met le pouvoir dans une main, puis sur la force", () => {
    const conseil: Regime = { ...base, lawmaker: "council", legitimacy_source: "law" };
    const m = { entraide: 0, guerrier: 0 };
    expect(deplacementDe(new Set(["coup"]), conseil, [], 100, m)?.pas).toEqual({ axe: "lawmaker", valeur: "one" });
    expect(deplacementDe(new Set(["coup"]), { ...conseil, lawmaker: "one" }, [], 100, m)?.pas).toEqual({ axe: "legitimacy_source", valeur: "force" });
  });

  it("la solde due se garde et se dit comme une loi ; un impôt ne se retire pas, il s'allège", () => {
    expect(loiDeLaCle(cleDeLoi({ sorte: "unpaid" }))).toEqual({ sorte: "unpaid" });
    expect(direLaLoi({ sorte: "unpaid" })).toContain("solde");
    expect(tortDe({ sorte: "unpaid" }, SOLDATS, mesures())).toBeGreaterThan(0.5);
    expect(tortDe({ sorte: "unpaid" }, PAUVRES, mesures())).toBe(0);
    expect(direLIssue("withdrawn", IMPOT)).toBe("Le pouvoir allège l'impôt.");
    expect(direLIssue("repressed", IMPOT)).toMatch(/l'impôt reste/);
  });
});
