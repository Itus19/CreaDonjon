import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { PLUME, TOURNURES } from "@/src/i18n/plume";
import { accordable } from "./accord";
import { conditionsVraies, type Situation } from "./conditions";
import { developper, grammaireDe, type Demande, type Lot } from "./grammaire";
import { SYMBOLES } from "./symboles";
import { verifierLesTournures } from "./verifier";

const ESSAI: readonly Lot<string>[] = [
  { lot: "arr", symbole: "arrivee", textes: ["{ou}.", "Voici {ou}."] },
  { lot: "arr-bougie", symbole: "arrivee", si: ["moment:nuit", "flamme"], textes: ["{ou}, à la bougie."] },
  { lot: "geste", symbole: "geste", textes: ["{#ouverture} {nom} {geste}."] },
  { lot: "ouv", symbole: "ouverture", textes: ["Pendant ce temps,", "De son côté,"] },
  { lot: "ouv-nuit", symbole: "ouverture", si: ["moment:nuit"], textes: ["Dans la nuit,"] },
];
const G = grammaireDe(ESSAI);
const dire = (symbole: string, graine: number, s: Situation = {}, plus: Partial<Demande<string>> = {}) =>
  developper(G, { symbole, vraies: conditionsVraies(s), cases: { ou: "Le Fanal", nom: "Anna", geste: "attend" }, rng: new SeededRng(graine), ...plus });
const cent = (f: (graine: number) => string | undefined) => new Set(Array.from({ length: 100 }, (_, i) => f(i)));

describe("la grammaire de tournures", () => {
  it("une case qui ouvre une phrase au milieu de la tournure prend sa majuscule (V4-308)", () => {
    const g = grammaireDe([{ lot: "x", symbole: "x", textes: ["Raté. {nom} attend ; {nom} regarde."] }]);
    expect(developper(g, { symbole: "x", vraies: new Set(), cases: { nom: "le loup" }, rng: new SeededRng(1) })?.texte).toBe("Raté. Le loup attend ; le loup regarde.");
    const parole = grammaireDe([{ lot: "y", symbole: "y", textes: ["« Attends. » {nom} recule. « Oui », dit {nom}."] }]);
    expect(developper(parole, { symbole: "y", vraies: new Set(), cases: { nom: "le garde" }, rng: new SeededRng(1) })?.texte).toBe("« Attends. » Le garde recule. « Oui », dit le garde.");
  });

  it("redonne le même texte à graine égale", () => {
    for (let i = 0; i < 50; i++) expect(dire("geste", i)).toEqual(dire("geste", i));
  });

  it("« nuit et flamme » sort de nuit à la bougie, jamais en plein jour ni sans flamme", () => {
    const bougie = "Le Fanal, à la bougie.";
    expect(cent((i) => dire("arrivee", i, { moment: "nuit", flamme: true })?.texte)).toContain(bougie);
    for (const s of [{ moment: "midi", flamme: true }, { moment: "nuit" }, {}] as Situation[]) expect(cent((i) => dire("arrivee", i, s)?.texte)).not.toContain(bougie);
  });

  it("la plus précise l'emporte souvent, pas toujours", () => {
    const sorties = Array.from({ length: 700 }, (_, i) => dire("arrivee", i, { moment: "nuit", flamme: true })!.tournures[0]);
    // Poids 5 contre 1 et 1 : cinq fois sur sept.
    const precises = sorties.filter((t) => t === "arr-bougie:0").length;
    expect(precises).toBeGreaterThan(430);
    expect(precises).toBeLessThan(570);
  });

  it("emboîte les symboles, avec les mêmes conditions, et rend toutes les tournures employées", () => {
    expect(cent((i) => dire("geste", i)?.texte)).toEqual(new Set(["Pendant ce temps, Anna attend.", "De son côté, Anna attend."]));
    expect(cent((i) => dire("geste", i, { moment: "nuit" })?.texte)).toContain("Dans la nuit, Anna attend.");
    expect(dire("geste", 1)!.tournures).toEqual(["geste:0", expect.stringMatching(/^ouv:/)]);
  });

  it("une tournure déjà lue laisse sa place, sauf s'il n'en reste pas d'autre", () => {
    expect(cent((i) => dire("arrivee", i, {}, { dejaDites: new Set(["arr:0"]) })?.texte)).toEqual(new Set(["Voici Le Fanal."]));
    expect(cent((i) => dire("geste", i, {}, { dejaDites: new Set(["geste:0", "ouv:1"]) })?.texte)).toEqual(new Set(["Pendant ce temps, Anna attend."]));
    expect(cent((i) => dire("arrivee", i, {}, { dejaDites: new Set(["arr:0", "arr:1"]) })?.tournures[0])).toEqual(new Set(["arr:0"]));
    // Tout a servi : la plus ancienne revient (V4-311).
    expect(cent((i) => dire("arrivee", i, {}, { dejaDites: new Set(["arr:1", "arr:0"]) })?.tournures[0])).toEqual(new Set(["arr:1"]));
  });

  it("ne fait jamais de trou : une case absente écarte la tournure, et sans tournure il n'y a pas de texte", () => {
    const g = grammaireDe([{ lot: "a", symbole: "s", textes: ["{x} et {y}.", "{x}.", "{#vide} {x}.", "{#boucle}"] }, { lot: "b", symbole: "boucle", textes: ["{#boucle}"] }]);
    for (let i = 0; i < 50; i++) expect(developper(g, { symbole: "s", vraies: new Set(), cases: { x: "Un" }, rng: new SeededRng(i) })?.texte).toBe("Un.");
    expect(developper(g, { symbole: "s", vraies: new Set(), rng: new SeededRng(1) })).toBeNull();
    expect(dire("inconnu", 1)).toBeNull();
  });

  it("un genre inconnu écarte la tournure qui l'accorde, un nom absent aussi (V4-305)", () => {
    const g = grammaireDe([{ lot: "a", symbole: "s", textes: ["{nom:x} {v.passe:entrer:x}.", "Voilà {nom:x}.", "{le:absent}"] }]);
    const avec = (genre: "f" | "inconnu") => cent((i) => developper(g, { symbole: "s", vraies: new Set(), noms: { x: accordable("Anna", { genre }) }, rng: new SeededRng(i) })?.texte);
    expect(avec("inconnu")).toEqual(new Set(["Voilà Anna."]));
    expect(avec("f")).toEqual(new Set(["Voilà Anna.", "Anna est entrée."]));
  });

  it("prend une tournure qui s'enchaîne tant qu'il en reste une, sinon une jamais lue (V4-306)", () => {
    const g = grammaireDe([{ lot: "a", symbole: "s", textes: ["Le vent souffle.", "Il vente.", "Le vent est là."] }]);
    const avec = (dejaDites: string[]) => cent((i) => developper(g, { symbole: "s", vraies: new Set(), dejaDites: new Set(dejaDites), convient: (t) => !t.startsWith("Le"), rng: new SeededRng(i) })?.texte);
    expect(avec([])).toEqual(new Set(["Il vente."]));
    expect(avec(["a:1"])).toEqual(new Set(["Le vent souffle.", "Le vent est là."]));
  });

  it("ne développe pas une accolade venue d'un nom écrit à la main", () => {
    expect(dire("arrivee", 1, {}, { cases: { ou: "{#ouverture} {nom}" } })!.texte).toContain("{#ouverture} {nom}");
  });
});

describe("les conditions", () => {
  it("la période se déduit du moment, et un axe inconnu ne rend rien vrai", () => {
    expect([...conditionsVraies({ moment: "nuit", flamme: true, lumiere: null })].sort()).toEqual(["flamme", "moment:nuit", "periode:nuit"]);
    expect(conditionsVraies({ moment: "soir" }).has("periode:jour")).toBe(true);
    expect(conditionsVraies({ flamme: false }).size).toBe(0);
  });
});

describe("le vérificateur", () => {
  const symboles = { arrivee: ["ou"], geste: ["nom", "geste"], ouverture: [] };
  const fautes = (lot: Partial<Lot<string>> & Record<string, unknown>) => verifierLesTournures([...ESSAI, { lot: "x", symbole: "arrivee", textes: ["{ou} !"], ...lot } as Lot<string>], symboles).join("\n");

  it("n'a rien à redire aux tournures du jeu", () => {
    expect(verifierLesTournures(TOURNURES, SYMBOLES)).toEqual([]);
    expect(PLUME.size).toBe(Object.keys(SYMBOLES).length);
  });

  it("une case accordée : son nom est au contrat, son mot au lexique, sa préposition en elle", () => {
    const s = { ...symboles, arrivee: ["ou", "@lieu", "n"] };
    const accord = (...textes: string[]) => verifierLesTournures([...ESSAI, { lot: "x", symbole: "arrivee", textes }], s).join("\n");
    expect(accord("Le chemin mène {a:lieu}.", "{nom:lieu} {v.passe:entrer:lieu}, {adj:secoué:lieu}, en {chiffre:heure:n}.", "On dit que {nom:lieu} dort, vers {le:lieu}.")).toBe("");
    expect(accord("{a:ville}")).toContain("x:0 : le nom « ville » n'est pas donné");
    expect(accord("{chiffre:heure:jours}")).toContain("le nombre « jours » n'est pas donné");
    expect(accord("{v:danser:lieu}")).toContain("« danser » n'est pas au lexique");
    expect(accord("{adj:mauve:lieu}")).toContain("« mauve » n'est pas au lexique");
    for (const t of ["{vers:lieu}", "{v:entrer}", "{v.futur:entrer:lieu}", "{a.passe:lieu}", "{le:}"]) expect(accord(t), t).toContain("case accordée mal écrite");
    for (const t of ["Le pas mène à {le:lieu}.", "Au pied du {nom:lieu}.", "Près d'{un:lieu}."]) expect(accord(t), t).toContain("devant une case qui a le sien");
    const seule = verifierLesTournures([{ lot: "y", symbole: "s", textes: ["{il:x} dort.", "{nom:x} {v.passe:entrer:x}."] }], { s: ["@x"] });
    expect(seule).toEqual(["« s » n'a pas de tournure sans accord, pour un genre inconnu"]);
  });

  it("nomme la faute et la tournure", () => {
    expect(fautes({})).toBe("");
    expect(fautes({ symbole: "nimporte" })).toContain("x : symbole inconnu « nimporte »");
    expect(fautes({ textes: ["{#nimporte}"] })).toContain("x:0 : symbole inconnu « nimporte »");
    expect(fautes({ si: ["moment:minuit"] as never })).toContain("condition inconnue « moment:minuit »");
    expect(fautes({ si: ["moment:nuit", "moment:midi"] })).toContain("même axe");
    expect(fautes({ textes: ["{ou}", "{odeur}"] })).toContain("x:1 : la case {odeur} n'est pas donnée à « arrivee »");
    expect(fautes({ textes: ["{#geste}"] })).toContain("« geste » demande la case {nom}");
    expect(fautes({ textes: ["{ou"] })).toContain("accolade orpheline");
    expect(fautes({ textes: ["{ou}", "{ou}"] })).toContain("x:1 : déjà écrite");
    for (const t of ["Au pied de {ou}.", "L'arrivée à {ou}.", "Voici l'{ou}.", "On dit que {ou} brûle."]) expect(fautes({ textes: [t] }), t).toContain("x:0 : une préposition");
    expect(fautes({ textes: ["Un pas, et {ou}. Voilà {ou}."] })).toBe("");
    expect(fautes({ textes: ["Tu entres : {ou}."] })).toContain("x:0 : s'adresse à quelqu'un");
    expect(fautes({ textes: [] })).toContain("x : ");
    expect(fautes({ lot: "arr" })).toContain("deux lots");
    expect(fautes({ code: "alert(1)" })).toContain("x : ");
    expect(fautes({ symbole: "ouverture", textes: ["{#ouverture}"] })).toContain("en boucle");
    expect(verifierLesTournures(ESSAI, { ...symboles, muet: [] })).toEqual(["« muet » n'a aucune tournure"]);
  });
});
