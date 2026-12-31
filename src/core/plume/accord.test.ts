import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { LEXIQUE, type Lexique } from "@/src/i18n/plume/lexiqueFr";
import { accoler, accordable, accorderLAdjectif, compter, conjuguer, pluriel, sElide, type Accordable, type Temps } from "./accord";
import type { Genre } from "./fait";
import { developper, grammaireDe } from "./grammaire";

/** Des mots que les tournures n'emploient pas encore : la règle se vérifie sur eux aussi. */
const ESSAI: Lexique = {
  noms: { ...LEXIQUE.noms, chope: { genre: "f" }, journal: { genre: "m" }, œil: { genre: "m", pluriel: "yeux" } },
  adjectifs: { ...LEXIQUE.adjectifs, las: "lasse", calme: "calme", royal: "royale" },
  verbes: {
    ...LEXIQUE.verbes,
    être: {}, avoir: {}, regarder: {}, manger: {}, lancer: {}, essuyer: {}, lever: {}, céder: {}, finir: {}, attendre: {}, "se lever": {}, "s'asseoir": { present: ["assieds", "assied", "asseyons", "asseyent"], participe: "assis" },
    appeler: { double: true }, jeter: { double: true }, dire: { present: ["dis", "dit", "disons", "disent"], vous: "dites", participe: "dit" },
  },
};

// Ce que la fiche dit du genre, le nom écrit, puis ce qu'on en attend : le nom dans la phrase, « de », « à ».
type Cas = [genre: Genre | null, nom: string, dit: string, de: string, a: string, accord: "f" | "m" | "n" | "fp" | "mp" | null];
const CAS: Cas[] = [
  // Des personnes, dont le genre vient de la fiche.
  ["f", "Anna", "Anna", "d'Anna", "à Anna", "f"],
  ["f", "Mabelle", "Mabelle", "de Mabelle", "à Mabelle", "f"],
  ["f", "Élie", "Élie", "d'Élie", "à Élie", "f"],
  ["f", "Hilda", "Hilda", "d'Hilda", "à Hilda", "f"],
  ["f", "Ysé", "Ysé", "d'Ysé", "à Ysé", "f"],
  ["f", "Yolande", "Yolande", "de Yolande", "à Yolande", "f"],
  ["f", "Œnone", "Œnone", "d'Œnone", "à Œnone", "f"],
  ["m", "Odon Barrique", "Odon Barrique", "d'Odon Barrique", "à Odon Barrique", "m"],
  ["m", "Bran", "Bran", "de Bran", "à Bran", "m"],
  ["m", "Yann", "Yann", "de Yann", "à Yann", "m"],
  ["m", "Hector", "Hector", "d'Hector", "à Hector", "m"],
  ["m", "Aubin", "Aubin", "d'Aubin", "à Aubin", "m"],
  ["m", "Léandre", "Léandre", "de Léandre", "à Léandre", "m"],
  ["n", "Alix", "Alix", "d'Alix", "à Alix", "n"],
  ["n", "Camille", "Camille", "de Camille", "à Camille", "n"],
  ["n", "Ombre", "Ombre", "d'Ombre", "à Ombre", "n"],
  ["n", "Sacha", "Sacha", "de Sacha", "à Sacha", "n"],
  [null, "Dominique", "Dominique", "de Dominique", "à Dominique", null],
  [null, "Uld", "Uld", "d'Uld", "à Uld", null],
  // Des silhouettes, que leur article genre ; il l'emporte sur la fiche.
  [null, "la femme au manteau gris", "la femme au manteau gris", "de la femme au manteau gris", "à la femme au manteau gris", "f"],
  [null, "une rousse", "une rousse", "d'une rousse", "à une rousse", "f"],
  ["m", "une personne voûtée", "une personne voûtée", "d'une personne voûtée", "à une personne voûtée", "f"],
  [null, "un vieux marin", "un vieux marin", "d'un vieux marin", "à un vieux marin", "m"],
  ["m", "l'homme à la cicatrice", "l'homme à la cicatrice", "de l'homme à la cicatrice", "à l'homme à la cicatrice", "m"],
  [null, "le brigand", "le brigand", "du brigand", "au brigand", "m"],
  [null, "la harpie", "la harpie", "de la harpie", "à la harpie", "f"],
  [null, "le héron", "le héron", "du héron", "au héron", "m"],
  ["m", "les gardes", "les gardes", "des gardes", "aux gardes", "mp"],
  ["f", "des lavandières", "des lavandières", "de lavandières", "à des lavandières", "fp"],
  // Des lieux qui portent leur article.
  [null, "Le Fanal", "le Fanal", "du Fanal", "au Fanal", "m"],
  [null, "La Main coupée", "la Main coupée", "de la Main coupée", "à la Main coupée", "f"],
  ["f", "L'Ancre", "l'Ancre", "de l'Ancre", "à l'Ancre", "f"],
  ["m", "L’Écu", "l'Écu", "de l'Écu", "à l'Écu", "m"],
  ["m", "Les Trois Ponts", "les Trois Ponts", "des Trois Ponts", "aux Trois Ponts", "mp"],
  [null, "Les Halles", "les Halles", "des Halles", "aux Halles", "fp"],
  [null, "La Halle aux grains", "la Halle aux grains", "de la Halle aux grains", "à la Halle aux grains", "f"],
  // Des lieux sans article, dont le premier mot est au lexique.
  [null, "Auberge du Pont", "l'Auberge du Pont", "de l'Auberge du Pont", "à l'Auberge du Pont", "f"],
  [null, "Taverne du Hibou", "la Taverne du Hibou", "de la Taverne du Hibou", "à la Taverne du Hibou", "f"],
  [null, "Temple de Séluné", "le Temple de Séluné", "du Temple de Séluné", "au Temple de Séluné", "m"],
  [null, "Hameau des Saules", "le Hameau des Saules", "du Hameau des Saules", "au Hameau des Saules", "m"],
  [null, "Halles", "les Halles", "des Halles", "aux Halles", "fp"],
  [null, "Écuries du roi", "les Écuries du roi", "des Écuries du roi", "aux Écuries du roi", "fp"],
  [null, "forge", "la forge", "de la forge", "à la forge", "f"],
  [null, "abbaye", "l'abbaye", "de l'abbaye", "à l'abbaye", "f"],
  [null, "entrepôt", "l'entrepôt", "de l'entrepôt", "à l'entrepôt", "m"],
  [null, "châteaux", "les châteaux", "des châteaux", "aux châteaux", "mp"],
  // Des villes et des pays, nus.
  ["f", "Valombre", "Valombre", "de Valombre", "à Valombre", "f"],
  ["f", "Ostrie", "Ostrie", "d'Ostrie", "à Ostrie", "f"],
  ["m", "Givreval", "Givreval", "de Givreval", "à Givreval", "m"],
  ["m", "Huit-Tours", "Huit-Tours", "de Huit-Tours", "à Huit-Tours", "m"],
];

const selon = <T,>(accord: Cas[5], formes: { f: T; m: T; n: T; fp: T; mp: T }): T | null => (accord ? formes[accord] : null);
const nombre = (accord: Cas[5], un: string, plusieurs: string) => (accord?.endsWith("p") ? plusieurs : un);
/** Vingt tournures. `null` : elle a besoin d'un genre qu'on ignore, et la grammaire en prend une autre. */
const TOURNURES: [string, (c: { dit: string; de: string; a: string; g: Cas[5] }) => string | null][] = [
  ["Voici {nom:x}.", (c) => `Voici ${c.dit}.`],
  ["Le chemin mène {a:x}.", (c) => `Le chemin mène ${c.a}.`],
  ["On parle {de:x}.", (c) => `On parle ${c.de}.`],
  ["Il paraît que {nom:x} dort.", (c) => `Il paraît ${accoler("que ", c.dit)} dort.`],
  ["Rien ne vaut {nom:x}.", (c) => `Rien ne vaut ${c.dit}.`],
  ["{nom:x} {v:regarder:x} ailleurs.", (c) => `${c.dit} ${nombre(c.g, "regarde", "regardent")} ailleurs.`],
  ["{nom:x} {v:essuyer:x} la table.", (c) => `${c.dit} ${nombre(c.g, "essuie", "essuient")} la table.`],
  ["{nom:x} {v:être:x} là.", (c) => `${c.dit} ${nombre(c.g, "est", "sont")} là.`],
  ["{nom:x} ne {v:attendre:x} plus.", (c) => `${c.dit} ${nombre(c.g, "n'attend", "n'attendent")} plus.`],
  ["{nom:x} {v.imparfait:manger:x}.", (c) => `${c.dit} ${nombre(c.g, "mangeait", "mangeaient")}.`],
  ["{nom:x} {v.imparfait:s'asseoir:x}.", (c) => `${c.dit} ${nombre(c.g, "s'asseyait", "s'asseyaient")}.`],
  ["{nom:x} {v.passe:finir:x}.", (c) => `${c.dit} ${nombre(c.g, "a fini", "ont fini")}.`],
  ["{nom:x} {v.passe:entrer:x}.", (c) => selon(c.g, { f: "est entrée", m: "est entré", n: "est entré·e", fp: "sont entrées", mp: "sont entrés" }) && `${c.dit} ${selon(c.g, { f: "est entrée", m: "est entré", n: "est entré·e", fp: "sont entrées", mp: "sont entrés" })}.`],
  ["{nom:x} {v.passe:se lever:x}.", (c) => selon(c.g, { f: "s'est levée", m: "s'est levé", n: "s'est levé·e", fp: "se sont levées", mp: "se sont levés" }) && `${c.dit} ${selon(c.g, { f: "s'est levée", m: "s'est levé", n: "s'est levé·e", fp: "se sont levées", mp: "se sont levés" })}.`],
  ["{nom:x} {v:être:x} {adj:secoué:x}.", (c) => selon(c.g, { f: "est secouée", m: "est secoué", n: "est secoué·e", fp: "sont secouées", mp: "sont secoués" }) && `${c.dit} ${selon(c.g, { f: "est secouée", m: "est secoué", n: "est secoué·e", fp: "sont secouées", mp: "sont secoués" })}.`],
  ["{adj:las:x}, {nom:x} {v:lever:x} les yeux.", (c) => selon(c.g, { f: "lasse", m: "las", n: "las·se", fp: "lasses", mp: "las" }) && `${selon(c.g, { f: "lasse", m: "las", n: "las·se", fp: "lasses", mp: "las" })}, ${c.dit} ${nombre(c.g, "lève", "lèvent")} les yeux.`],
  ["{nom:x} {v:appeler:x}, {adj:calme:x}.", (c) => `${c.dit} ${nombre(c.g, "appelle", "appellent")}, ${nombre(c.g, "calme", "calmes")}.`],
  ["Et si {il:x} {v:céder:x} ?", (c) => selon(c.g, { f: "Et si elle cède ?", m: "Et s'il cède ?", n: "Et si iel cède ?", fp: "Et si elles cèdent ?", mp: "Et s'ils cèdent ?" })],
  ["On sait qu'ici {nom:x} {v.passe:jeter:x} l'ancre.", (c) => `On sait qu'ici ${c.dit} ${nombre(c.g, "a jeté", "ont jeté")} l'ancre.`],
  ["Près {de:x}, on {v:dire:on} que {il:x} {v:dire:x} vrai.", (c) => selon(c.g, { f: "qu'elle dit", m: "qu'il dit", n: "qu'iel dit", fp: "qu'elles disent", mp: "qu'ils disent" }) && `Près ${c.de}, on dit ${selon(c.g, { f: "qu'elle dit", m: "qu'il dit", n: "qu'iel dit", fp: "qu'elles disent", mp: "qu'ils disent" })} vrai.`],
];

const dire = (texte: string, noms: Record<string, Accordable>, cases: Record<string, string> = {}) =>
  developper(grammaireDe([{ lot: "x", symbole: "s", textes: [texte] }]), { symbole: "s", vraies: new Set(), noms, cases, lexique: ESSAI, rng: new SeededRng(1) })?.texte ?? null;

describe("l'accord du français (V4-305)", () => {
  it("cinquante noms, vingt tournures", () => {
    expect(CAS).toHaveLength(50);
    expect(TOURNURES).toHaveLength(20);
    const on = accordable("on", { genre: "m" }, ESSAI);
    for (const [genre, nom, dit, de, a, g] of CAS) {
      const x = accordable(nom, genre ? { genre } : {}, ESSAI);
      for (const [texte, attendu] of TOURNURES) expect(dire(texte, { x, on }), `${nom} : ${texte}`).toBe(attendu({ dit, de, a, g }));
    }
  });

  it("s'adresse au personnage quand le récit lui parle", () => {
    const tu = accordable("Edran", { genre: "f", personne: "tu" });
    const vous = accordable("Edran", { genre: "m", personne: "vous" });
    expect(dire("{nom:x} {v:s'asseoir:x}, {adj:las:x}.", { x: tu })).toBe("tu t'assieds, lasse.");
    expect(dire("{nom:x} {v.passe:se lever:x}.", { x: vous })).toBe("vous vous êtes levé.");
    expect(dire("{nom:x} {v:dire:x} vrai, {nom:x} {v.imparfait:lancer:x}.", { x: vous })).toBe("vous dites vrai, vous lanciez.");
  });

  it("« un », « une », « des », et rien pour un nom propre", () => {
    const un = (nom: string) => dire("Voici {un:x}.", { x: accordable(nom, {}, ESSAI) });
    expect(["Auberge du Pont", "le brigand", "Halles", "chope"].map(un)).toEqual(["Voici une Auberge du Pont.", "Voici un brigand.", "Voici des Halles.", "Voici une chope."]);
    expect(un("Valombre")).toBeNull();
    expect(dire("{le:x} et {le:y}", { x: accordable("une chope"), y: accordable("Anna") })).toBe("la chope et Anna");
  });

  it("compte exactement, en lettres jusqu'à seize", () => {
    expect([1, 2, 16, 24].map((n) => compter(n, "heure"))).toEqual(["une heure", "deux heures", "seize heures", "24 heures"]);
    expect(dire("{chiffre:journal:n} et {chiffre:œil:n}", {}, { n: "2" })).toBe("deux journaux et deux yeux");
    expect(dire("{chiffre:jour:n}", {}, { n: "beaucoup" })).toBeNull();
    expect(compter(2, "licorne")).toBeNull();
  });

  it("met au pluriel", () => {
    const attendus = { château: "châteaux", cheval: "chevaux", bal: "bals", feu: "feux", pneu: "pneus", genou: "genoux", clou: "clous", vitrail: "vitraux", détail: "détails", bras: "bras", voix: "voix", nez: "nez", heure: "heures" };
    for (const [un, plusieurs] of Object.entries(attendus)) expect(pluriel(un)).toBe(plusieurs);
  });

  it("élide devant une voyelle ou un h muet, jamais devant un h aspiré", () => {
    for (const mot of ["auberge", "Écu", "homme", "herbe", "Ysé", "œuf", "Hilda"]) expect(sElide(mot), mot).toBe(true);
    for (const mot of ["halle", "Halles", "hiboux", "huit", "onze", "oui", "yaourt", "Yann", "forge", "hameaux", "", "« Anna »"]) expect(sElide(mot), mot).toBe(false);
    // Un mot de la tournure seulement s'il est élidable : pas la fin d'un autre, ni « prends-le ».
    expect([accoler("il dit que ", "Anna"), accoler("un disque ", "Anna"), accoler("dites-me ", "Anna"), accoler("Que ", "Bran")]).toEqual(["il dit qu'Anna", "un disque Anna", "dites-me Anna", "Que Bran"]);
  });

  it("forme le neutre au point médian", () => {
    const n = (m: string, f: string, combien: "s" | "p" = "s") => accorderLAdjectif(m, f, "n", combien);
    expect([n("blessé", "blessée"), n("heureux", "heureuse"), n("actif", "active"), n("premier", "première"), n("doux", "douce"), n("beau", "belle"), n("fou", "folle"), n("frais", "fraîche"), n("calme", "calme")]).toEqual(
      ["blessé·e", "heureux·se", "actif·ve", "premier·ère", "doux·ce", "beau·belle", "fou·folle", "frais·fraîche", "calme"]
    );
    expect([n("blessé", "blessée", "p"), n("heureux", "heureuse", "p"), n("calme", "calme", "p")]).toEqual(["blessé·es", "heureux·ses", "calmes"]);
    expect(accorderLAdjectif("royal", "royale", "m", "p")).toBe("royaux");
  });

  it("conjugue aux trois temps", () => {
    const x = (nombre: "s" | "p") => accordable("Bran", { genre: "m", nombre });
    const formes = (verbe: string, temps: Temps) => [accordable("", { personne: "tu", genre: "m" }), x("s"), accordable("", { personne: "vous", genre: "m" }), x("p")].map((q) => conjuguer(verbe, temps, q, ESSAI));
    expect(formes("regarder", "present")).toEqual(["regardes", "regarde", "regardez", "regardent"]);
    expect(formes("céder", "present")).toEqual(["cèdes", "cède", "cédez", "cèdent"]);
    expect(formes("jeter", "present")).toEqual(["jettes", "jette", "jetez", "jettent"]);
    expect(formes("finir", "present")).toEqual(["finis", "finit", "finissez", "finissent"]);
    expect(formes("attendre", "present")).toEqual(["attends", "attend", "attendez", "attendent"]);
    expect(formes("repartir", "present")).toEqual(["repars", "repart", "repartez", "repartent"]);
    expect(formes("être", "present")).toEqual(["es", "est", "êtes", "sont"]);
    expect(formes("être", "imparfait")).toEqual(["étais", "était", "étiez", "étaient"]);
    expect(formes("avoir", "imparfait")).toEqual(["avais", "avait", "aviez", "avaient"]);
    expect(formes("manger", "imparfait")).toEqual(["mangeais", "mangeait", "mangiez", "mangeaient"]);
    expect(formes("lancer", "imparfait")).toEqual(["lançais", "lançait", "lanciez", "lançaient"]);
    expect(formes("être", "passe")).toEqual(["as été", "a été", "avez été", "ont été"]);
    expect(formes("repartir", "passe")).toEqual(["es reparti", "est reparti", "êtes reparti", "sont repartis"]);
    expect(formes("attendre", "passe")).toEqual(["as attendu", "a attendu", "avez attendu", "ont attendu"]);
    expect(conjuguer("danser", "present", x("s"), ESSAI)).toBeNull();
  });

  it("met le pronom devant son verbe, élidé ou non (V4-386)", () => {
    const dit = (texte: string, x: Partial<Accordable>) => developper(grammaireDe([{ lot: "l", symbole: "s", textes: [texte] }]), { symbole: "s", vraies: new Set(), cases: {}, noms: { x: accordable("Bran", x) }, rng: new SeededRng(1) })?.texte ?? null;
    const formes = (x: Partial<Accordable>) => ["le coup {lui:x} laisse", "le coup {cod:x} perce", "le coup {cod:x} entaille", "ne {cod:x} atteint"].map((t) => dit(t, x));
    expect(formes({ genre: "m" })).toEqual(["le coup lui laisse", "le coup le perce", "le coup l'entaille", "ne l'atteint"]);
    expect(formes({ genre: "f" })).toEqual(["le coup lui laisse", "le coup la perce", "le coup l'entaille", "ne l'atteint"]);
    expect(formes({ genre: "f", nombre: "p" })).toEqual(["le coup leur laisse", "le coup les perce", "le coup les entaille", "ne les atteint"]);
    expect(formes({ personne: "tu" })).toEqual(["le coup te laisse", "le coup te perce", "le coup t'entaille", "ne t'atteint"]);
    expect(formes({ personne: "vous" })).toEqual(["le coup vous laisse", "le coup vous perce", "le coup vous entaille", "ne vous atteint"]);
    // Genre inconnu ou neutre : la tournure se passe, sauf là où le pronom ne le dit pas.
    for (const x of [{}, { genre: "n" as const }]) expect(formes(x)).toEqual(["le coup lui laisse", null, "le coup l'entaille", "ne l'atteint"]);
  });

  it("le lexique tient sous cinq cents mots (ADR 0198, point 7)", () => {
    const mots = Object.keys(LEXIQUE.noms).length + Object.keys(LEXIQUE.adjectifs).length + Object.keys(LEXIQUE.verbes).length;
    expect(mots).toBeLessThan(500);
  });
});
