import { describe, expect, it } from "vitest";
import { gestesDuTour, jetDuTour, lireLesGestes, type SituationDuGeste, type TemoinDuGeste } from "./gestesDuTour";

/** V4-23 — Les gestes du personnage, lus sans modèle. */
const qui = (id: string, nom: string, plus: Partial<TemoinDuGeste> = {}): TemoinDuGeste => ({ id, noms: [nom], fiche: true, eveille: true, entrave: false, vaincu: false, ...plus });
const BRAM = qui("bram", "Bram");
const MIRA = qui("mira", "Mira Deval");
const situation = (phrase: string, plus: Partial<SituationDuGeste> = {}): SituationDuGeste => ({ phrase, presents: [BRAM], precedentes: [], jet: null, don: false, enCombat: false, soins: [], ...plus });
const lus = (phrase: string) => lireLesGestes(phrase).map((g) => g.geste);
const ressentis = (s: SituationDuGeste) => gestesDuTour(s).flatMap((g) => g.ressentis);

describe("lireLesGestes — ce que la phrase annonce", () => {
  it.each([
    ["Je lui rends sa bourse.", ["rendre"]],
    ["je l'insulte", ["insulter"]],
    ["Je vais lui rendre sa bourse", ["rendre"]],
    ["J'essaie de le soigner", ["soigner"]],
    ["Je m'approche de Bram, et l'insulte copieusement", ["insulter"]],
    ["Je lui rends sa bourse puis je l'insulte", ["rendre", "insulter"]],
    ["Rendre la bourse à Bram", ["rendre"]],
    ["Je m'interpose entre Bram et le garde", ["proteger"]],
    ["Je le traite de lâche", ["insulter"]],
    ["Je me moque de Bram", ["insulter"]],
    ["Je lui prête main-forte", ["aider"]],
    ["Je saccage l'autel", ["profaner"]],
  ])("%s", (phrase, attendu) => expect(lus(phrase)).toEqual(attendu));

  it.each([
    "Je ne l'insulte pas.",
    "Je n'insulte personne",
    "Si je l'insulte, il va se fâcher.",
    "Quand je lui rends sa bourse, il sourit",
    "Est-ce que je lui rends sa bourse ?",
    "Bram l'insulte",
    "Je regarde Bram, qui insulte Mira",
    "Je dis : je t'insulte si tu continues",
    "« Je vous rends la bourse », dis-je sans bouger",
    "Je rends visite à Bram",
    "Je me rends à la taverne",
    "Je me soigne",
    "Je me défends",
    "Je saccage la réserve",
    "Je lui ordonne de rendre la bourse",
    "Je refuse de l'aider",
    "Je regarde autour de moi",
    "",
  ])("rien : %s", (phrase) => expect(lus(phrase)).toEqual([]));

  it("l'objet se dit à la deuxième personne", () => {
    expect(lireLesGestes("Je lui rends sa bourse en cuir")[0]!.objet).toBe("sa bourse");
    expect(lireLesGestes("Je lui offre mon Épée à deux mains")[0]!.objet).toBe("ton Épée");
    expect(lireLesGestes("Je rends l’anneau à Mira")[0]!.objet).toBe("l’anneau");
    expect(lireLesGestes("Je lui rends tout")[0]!.objet).toBeNull();
  });
});

describe("gestesDuTour — ce que ça change", () => {
  it("rendre une bourse, puis insulter : chacun sa cause", () => {
    expect(ressentis(situation("je lui rends sa bourse"))).toEqual([{ npcId: "bram", axis: "trust_distrust", toward: "more", weight: "notable", cause: "Tu lui as rendu sa bourse." }]);
    expect(ressentis(situation("je l'insulte"))).toEqual([{ npcId: "bram", axis: "friendship_hostility", toward: "less", weight: "notable", cause: "Tu lui as lancé des insultes." }]);
  });

  it("personne, un absent, quelqu'un d'endormi ou sans fiche : rien à retenir", () => {
    expect(gestesDuTour(situation("je l'insulte", { presents: [] }))).toEqual([]);
    expect(gestesDuTour(situation("j'insulte Garin", { presents: [BRAM, MIRA] }))).toEqual([]);
    expect(gestesDuTour(situation("j'insulte Garin"))).toEqual([]);
    expect(gestesDuTour(situation("je l'insulte", { presents: [qui("bram", "Bram", { eveille: false })] }))).toEqual([]);
    expect(gestesDuTour(situation("je l'insulte", { presents: [qui("s1", "Un vieux pêcheur", { fiche: false })] }))).toEqual([]);
  });

  it("à plusieurs : le nom dit, sinon la dernière personne nommée, sinon rien", () => {
    const presents = [BRAM, MIRA];
    const cible = (phrase: string, precedentes: string[] = []) => ressentis(situation(phrase, { presents, precedentes }))[0]?.npcId ?? null;
    expect(cible("j'insulte Mira")).toBe("mira");
    expect(cible("je rends la bourse à Bram devant Mira")).toBe("bram");
    expect(cible("je me tourne vers Mira et l'insulte")).toBe("mira");
    expect(cible("je l'insulte", ["je salue Bram", "je parle à Mira"])).toBe("bram");
    expect(cible("je l'insulte")).toBeNull();
  });

  it("un geste envers une chose n'est pas un geste envers la seule personne présente", () => {
    expect(gestesDuTour(situation("je défends la porte"))).toEqual([]);
    expect(gestesDuTour(situation("je libère la corde"))).toEqual([]);
    expect(gestesDuTour(situation("je prends la bourse et la rends"))).toEqual([]);
  });

  it("une menace qui porte pèse plus qu'une menace ratée", () => {
    const poids = (issue: "reussi" | "rate") => ressentis(situation("je menace Bram", { jet: { skill: "intimidation", issue, cibleId: "bram" } }));
    expect(poids("reussi").map((r) => [r.axis, r.weight])).toEqual([["fear_assurance", "notable"], ["friendship_hostility", "broutille"]]);
    expect(poids("rate").map((r) => [r.axis, r.weight])).toEqual([["friendship_hostility", "broutille"]]);
  });

  it("un vol ou un mensonge réussi ne se voit pas ; raté, si ; sans jet, on n'en sait rien", () => {
    const vol = (jet: SituationDuGeste["jet"]) => gestesDuTour(situation("je vole la bourse de Bram", { jet }));
    expect(vol({ skill: "sleight_of_hand", issue: "reussi", cibleId: "bram" })).toEqual([]);
    expect(vol(null)).toEqual([]);
    // Un jet d'une autre compétence n'a rien décidé du vol.
    expect(vol({ skill: "perception", issue: "rate", cibleId: "bram" })).toEqual([]);
    expect(vol({ skill: "sleight_of_hand", issue: "rate", cibleId: "bram" })).toMatchObject([{ ressentis: [{ cause: "Tu as essayé de lui voler la bourse.", toward: "less" }], hautFait: { kind: "vol", victimId: "bram" } }]);
  });

  it("offrir exige un objet vraiment donné", () => {
    expect(gestesDuTour(situation("je lui offre ma dague"))).toEqual([]);
    expect(ressentis(situation("je lui offre ma dague", { don: true }))[0]!.cause).toBe("Tu lui as offert ta dague.");
  });

  it("épargner exige quelqu'un de vaincu, et fait un haut fait", () => {
    expect(gestesDuTour(situation("j'épargne Bram"))).toEqual([]);
    expect(gestesDuTour(situation("j'épargne Bram", { presents: [qui("bram", "Bram", { vaincu: true })] }))).toMatchObject([{ hautFait: { kind: "clemence", victimId: "bram" } }]);
  });

  it("protéger ne fait parler qu'en combat, libérer que si la personne était retenue", () => {
    expect(gestesDuTour(situation("je protège Bram"))[0]!.hautFait).toBeNull();
    expect(gestesDuTour(situation("je protège Bram", { enCombat: true }))[0]!.hautFait).toMatchObject({ kind: "protection" });
    expect(gestesDuTour(situation("je détache Bram"))[0]!.hautFait).toBeNull();
    expect(gestesDuTour(situation("je détache Bram", { presents: [qui("bram", "Bram", { entrave: true })] }))[0]!.hautFait).toMatchObject({ kind: "liberation" });
  });

  it("profaner se retient chez tous ceux qui voient, trois au plus", () => {
    const presents = ["a", "b", "c", "d"].map((id) => qui(id, `Nom${id}`));
    const [g] = gestesDuTour(situation("je profane l'autel", { presents }));
    expect(g!.ressentis.map((r) => r.npcId)).toEqual(["a", "b", "c"]);
    expect(g!.hautFait).toMatchObject({ kind: "profanation", victimId: null });
  });

  it("des points de vie rendus se constatent, quelle que soit la phrase ; relever quelqu'un lui sauve la vie", () => {
    expect(gestesDuTour(situation("je lance Soins", { soins: [{ id: "bram", de: 3 }] }))).toMatchObject([{ hautFait: { kind: "guerison" }, uneFois: false }]);
    expect(gestesDuTour(situation("je soigne Bram", { soins: [{ id: "bram", de: 0 }] }))).toMatchObject([{ ressentis: [{ weight: "marquant", cause: "Tu lui as sauvé la vie." }], hautFait: { kind: "sauvetage" } }]);
  });
});

describe("jetDuTour — l'issue, d'après le journal", () => {
  it("un jet encaissé, une réussite ou un refus sans dé, rien", () => {
    expect(jetDuTour({ intent: { kind: "skill_check", action_id: "intimidation", target_id: "entity:bram" }, check: { verdict: "success" } }, "je menace Bram")).toEqual({ skill: "intimidation", issue: "reussi", cibleId: "bram" });
    expect(jetDuTour({ intent: { kind: "free" }, resolution: "sans_jet_refus" }, "je menace Bram")).toEqual({ skill: "intimidation", issue: "rate", cibleId: null });
    expect(jetDuTour({ intent: { kind: "free" }, resolution: "sans_jet_automatique" }, "je regarde")).toBeNull();
    expect(jetDuTour({ intent: { kind: "free" }, resolution: "aucune" }, "je menace Bram")).toBeNull();
  });
});
