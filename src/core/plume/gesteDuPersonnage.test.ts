import { describe, expect, it } from "vitest";
import { INTENT_VERBS_FR, TRADE_VERBS_FR, DEPLACEMENT_FR } from "@/src/i18n/fr";
import { GESTES_FR } from "@/src/i18n/gestesFr";
import { TOURNURES_DU_PERSONNAGE } from "@/src/i18n/plume";
import { CHOSES_DU_GESTE, LEXIQUE_DES_GESTES } from "@/src/i18n/plume/lexiqueDesGestesFr";
import type { RecitPersonne } from "../campaigns/recit";
import { SKILLS } from "../rules/abilities";
import { casesDeLaCible, direLesGestes, gestesDuTour, quiEstRegarde, type TourALire } from "./gesteDuPersonnage";
import { SYMBOLES_DU_PERSONNAGE } from "./symboles";
import { verifierLesTournures } from "./verifier";

const PRESENTS = [
  { id: "m", name: "Mabelle" },
  { id: "g", name: "le garde" },
];
const lire = (phrase: string, plus: Partial<TourALire> = {}) => gestesDuTour({ phrase, presents: PRESENTS, adresseId: null, bouge: null, detail: {}, ...plus });
const dire = (phrase: string, plus: Partial<TourALire> = {}, personne: RecitPersonne = "tu", tour = "t") =>
  direLesGestes({ gestes: lire(phrase, plus), personne, nom: "Edran" }, { graine: 7, tour, dejaDites: new Set() }).map((d) => d.texte).join(" ");
const jet = (action_id: string, total: number, dc = 15, kind = "skill_check") => ({ intent: { kind, action_id }, check: { total, dc, verdict: total >= dc ? "success" : "fail" } });
const bref = (phrase: string, plus: Partial<TourALire> = {}) => lire(phrase, plus).map((g) => [g.verbe, g.cible?.nom ?? null]);

/** Les phrases courantes du ticket, avec ce que le moteur en a décidé. */
const COURANTES: [string, string, Partial<TourALire>?][] = [
  ["J'ouvre la porte.", "ouvrir"],
  ["J'entre dans l'auberge", "entrer", { bouge: { ou: "Le Fanal" } }],
  ["Je sors", "sortir", { bouge: { ou: "Valombre" } }],
  ["Je monte à l'étage", "monter", { bouge: { ou: "La chambre" } }],
  ["je fouille le coffre", "fouiller"],
  ["Fouiller la pièce", "fouiller"],
  ["Je frappe le garde", "attaquer"],
  ["Je frappe à la porte", "toquer"],
  ["Je parle à Mabelle", "parler"],
  ["Je demande à Mabelle s'il y a une chambre ?", "demander"],
  ["Je me cache", "se_cacher"],
  ["J'achète une bière", "acheter", { detail: { trade: { direction: "buy", label: "une chope de bière", status: "settled" } } }],
  ["Je m'assieds à une table", "s_asseoir"],
  ["J'attends un peu", "attendre"],
  ["Je vais essayer de crocheter la serrure", "crocheter", { detail: jet("sleight_of_hand", 9) }],
  ["J'essaie de crocheter la serrure", "crocheter", { detail: jet("sleight_of_hand", 9) }],
  ["J'observe les gens autour de moi", "observer"],
  ["Je tends l'oreille", "ecouter", { detail: jet("perception", 4) }],
  ["Je salue le garde", "saluer"],
  ["Je ramasse la clé", "prendre"],
  ["J'escalade le mur", "escalader", { detail: jet("athletics", 20) }],
  ["Je m'approche du comptoir", "approcher"],
  ["Je lis le parchemin", "lire"],
  ["Je bois ma chope", "boire"],
];

describe("les tournures du personnage", () => {
  it("sont bien formées, aux trois personnes", () => {
    expect(verifierLesTournures(TOURNURES_DU_PERSONNAGE, SYMBOLES_DU_PERSONNAGE)).toEqual([]);
  });

  it("chaque verbe se dit sans cible, et par au moins cinq tournures", () => {
    for (const v of Object.keys(LEXIQUE_DES_GESTES)) {
      const lot = TOURNURES_DU_PERSONNAGE.find((l) => l.symbole === `pc.${v}` && l.si?.length === 1 && l.si[0] === "vise:aucune");
      expect(lot?.textes.length ?? 0, v).toBeGreaterThanOrEqual(5);
    }
  });

  it("aucune issue n'est écrite pour ce que le personnage ne peut pas savoir", () => {
    for (const cle of ["perception", "investigation", "insight", "stealth", "survival"]) expect(lire("Je fouille la pièce", { detail: jet(cle, 3) })[0]!.issue).toBeNull();
  });
});

describe("le lexique", () => {
  const termes = new Set(Object.values(LEXIQUE_DES_GESTES).flatMap((e) => e.termes.flatMap((t) => t.split("/"))));
  const connu = (t: string) => termes.has(t) || [...termes].some((x) => t.startsWith(`${x} `) || x === `me ${t}` || x === `m'${t}`);

  it("sait raconter ce que les autres lexiques du moteur savent lire", () => {
    // Les gestes les plus graves n'en sont pas : leur fait parle pour eux.
    const inconnus = [
      ...INTENT_VERBS_FR.flatMap((v) => v.terms),
      ...TRADE_VERBS_FR.flatMap((v) => v.terms),
      ...Object.entries(GESTES_FR).filter(([k]) => !["trahir", "profaner", "epargner", "humilier"].includes(k)).flatMap(([, g]) => g.termes.map((t) => t.present)),
      ...DEPLACEMENT_FR.verbes.filter((v) => v.startsWith("je ") || v.startsWith("j'")).map((v) => v.replace(/^je |^j'/, "")),
    ].filter((t) => !connu(t));
    // Ce qui ne se raconte que par son jet ou son échange : un verbe trop vague seul (« je mets », « je glisse »), une forme au tutoiement, une tournure sans verbe.
    expect([...new Set(inconnus.map((t) => t.split(" ")[0]))].sort()).toEqual([
      "a", "achetes", "attaques", "commandes", "congedies", "contre", "descend", "donnes", "embauches", "enfile", "enfiler", "engages", "enroule", "enrouler", "faire", "fais", "frappes",
      "glisse", "glisser", "lui", "met", "mets", "mettre", "moyennant", "noue", "nouer", "offres", "prend", "rabats", "rabattre", "regles", "roule", "rouler", "s'il", "si", "vend", "y",
    ]);
  });

  it("chaque chose est écrite avec son article", () => {
    for (const [mot, nom] of Object.entries(CHOSES_DU_GESTE)) {
      expect(mot).toMatch(/^[a-z]+$/);
      expect(nom).toMatch(/^(?:l[ae]s? |l')/);
    }
  });
});

describe("ce que le moteur a lu", () => {
  it.each(COURANTES)("« %s » se lit %s et se raconte, aux trois personnes", (phrase, verbe, plus) => {
    expect(lire(phrase, plus)[0]?.verbe).toBe(verbe);
    for (const personne of ["tu", "vous", "il"] as const) {
      for (let i = 0; i < 12; i++) {
        const t = dire(phrase, plus, personne, `t${i}`);
        expect(t).toMatch(/^\p{Lu}.*[.»]$/u);
        expect(t).not.toMatch(/[[\]{}|]/);
        if (personne !== "tu") expect(t).not.toMatch(/(?<!\p{L})(?:tu|ta|ton|tes|te)(?!\p{L})/iu);
        if (personne === "il") expect(t).not.toMatch(/(?<!\p{L})(?:vous|votre|vos)(?!\p{L})/iu);
      }
    }
  });

  it("nomme la cible et l'article sous le nom du moteur, avec les contractions", () => {
    expect(bref("Je lui parle", { adresseId: "g" })).toEqual([["parler", "le garde"]]);
    expect(bref("Je prends une mousse", { detail: { trade: { direction: "buy", label: "une chope de bière", status: "tab" } } })).toEqual([["acheter", "une chope de bière"]]);
    expect(casesDeLaCible("Le Borgne")).toEqual({ cible: "le Borgne", a_cible: "au Borgne", de_cible: "du Borgne" });
    expect(casesDeLaCible("l'étagère")).toEqual({ cible: "l'étagère", a_cible: "à l'étagère", de_cible: "de l'étagère" });
    expect(casesDeLaCible("Ysolde").de_cible).toBe("d'Ysolde");
    expect(casesDeLaCible("Lars").cible).toBe("Lars");
  });

  it("aucun mot tapé n'entre dans le récit hors des guillemets", () => {
    const phrases = [
      "J'ouvre la porte vermoulue du zigourat avec ma pince krondienne", "Je fouille le coffre frobnique", "Je parle à Mabelle de la quintefeuille", "Je m'approche du zorglub",
      "Je me cache derrière le brimborion", "J'attends que la quintefeuille refroidisse",
    ];
    for (const phrase of phrases) {
      expect(lire(phrase).length).toBeGreaterThan(0);
      for (let i = 0; i < 20; i++) expect(dire(phrase, {}, "tu", `t${i}`)).not.toMatch(/vermoulu|zigourat|krondien|pince|frobnique|quintefeuille|zorglub|brimborion|refroidi/i);
    }
    expect(dire("Je dis à Mabelle : « Le zorglub arrive. »")).toContain("« Le zorglub arrive. »");
    expect(dire("« Bonsoir ! »", { adresseId: "m" })).toMatch(/Mabelle.*« Bonsoir ! »/);
  });

  it("une parole trop longue n'est pas recopiée", () => {
    const longue = "bla ".repeat(80).trim();
    expect(dire(`Je dis à Mabelle « ${longue} »`)).toMatch(/Mabelle/);
    expect(dire(`Je dis à Mabelle « ${longue} »`)).not.toContain("bla");
  });

  it("une phrase à moitié comprise ne raconte que cette moitié", () => {
    expect(bref("J'ouvre la porte et je zigouigouille le truc")).toEqual([["ouvrir", "la porte"]]);
    expect(bref("Je frobnique le machin, puis je salue Mabelle")).toEqual([["saluer", "Mabelle"]]);
    // Un verbe qui dirait autre chose sans son complément ne se raconte pas.
    expect(bref("Je prends froid")).toEqual([]);
    expect(bref("Je suis fatigué")).toEqual([]);
    expect(bref("Je cherche un marchand d'éponges")).toEqual([]);
    expect(bref("Blabla machin")).toEqual([]);
  });

  it("ne raconte ni une négation, ni une hypothèse, ni une question, ni le geste d'un autre", () => {
    for (const phrase of ["Je n'ouvre pas la porte", "Si j'ouvre la porte", "Est-ce que j'ouvre la porte ?", "Mabelle ouvre la porte", "Il ouvre la porte", "« J'ouvre la porte »"]) {
      expect(lire(phrase).map((g) => g.verbe), phrase).not.toContain("ouvrir");
    }
  });

  it("un déplacement qui n'a pas eu lieu ne se raconte pas", () => {
    expect(lire("Je vais à la forge")).toEqual([]);
    expect(bref("Je vais au Fanal", { bouge: { ou: "Le Fanal" } })).toEqual([["aller", "Le Fanal"]]);
    expect(bref("Je vais à l'auberge", { bouge: { ou: "Auberge du Fanal" } })).toEqual([["aller", null]]);
  });
});

describe("l'issue", () => {
  it("suit le geste que le dé jugeait, et le raté arrête la suite", () => {
    const rate = lire("Je crochète la serrure et j'ouvre la porte", { detail: jet("sleight_of_hand", 9) });
    expect(rate).toEqual([{ verbe: "crocheter", cible: { sorte: "chose", nom: "la serrure" }, paroles: null, issue: { epreuve: "mains", reussie: false, marge: -6 } }]);
    expect(lire("Je crochète la serrure et j'ouvre la porte", { detail: jet("sleight_of_hand", 18) }).map((g) => g.verbe)).toEqual(["crocheter", "ouvrir"]);
  });

  it("change avec le résultat", () => {
    const dits = (total: number) => new Set(Array.from({ length: 30 }, (_, i) => dire("J'escalade le mur", { detail: jet("athletics", total) }, "tu", `t${i}`)));
    for (const x of dits(3)) expect(dits(25).has(x)).toBe(false);
  });

  it("un test demandé sans verbe se raconte quand même, quelle que soit la compétence", () => {
    for (const skill of SKILLS) expect(dire("Jet !", { detail: jet(skill, 12) }), skill).not.toBe("");
    for (const cle of ["str", "dex", "con", "int", "wis", "cha"]) expect(dire("Jet !", { detail: jet(cle, 12, 15, "saving_throw") }), cle).not.toBe("");
  });

  it("un achat manqué, un sort lancé", () => {
    expect(lire("J'achète une épée", { detail: { trade: { direction: "buy", label: "une épée longue", status: "short" } } })[0]!.issue).toEqual({ epreuve: "echange", reussie: false, marge: null });
    expect(bref("Je lance Lumière", { detail: { intent: { kind: "cast_spell" }, spell: { label: "Lumière" } } })).toEqual([["lancer_un_sort", "Lumière"]]);
  });
});

it("cent tours de suite ne se redisent pas tout de suite", () => {
  const vus: string[] = [];
  let avant = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const [d] = direLesGestes({ gestes: lire("J'attends"), personne: "tu", nom: "" }, { graine: 7, tour: `t${i}`, dejaDites: avant });
    expect(d!.texte).not.toBe(vus.at(-1));
    vus.push(d!.texte);
    avant = new Set(d!.tournures);
  }
  expect(new Set(vus).size).toBeGreaterThanOrEqual(8);
});

it("qui la phrase regarde exprès", () => {
  const presents = [{ id: "t", name: "Tilo Vance" }, { id: "m", name: "Mira Vance" }];
  expect(quiEstRegarde("Je regarde Mira Vance", presents)).toBe("m");
  expect(quiEstRegarde("J'examine Tilo", presents)).toBe("t");
  for (const phrase of ["Je regarde la porte", "Je parle à Mira", "Je ne regarde pas Mira", "Je fouille Mira", "Tilo regarde Mira"]) expect(quiEstRegarde(phrase, presents), phrase).toBeNull();
});
