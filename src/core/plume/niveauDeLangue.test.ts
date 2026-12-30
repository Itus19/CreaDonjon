import { describe, expect, it } from "vitest";
import { ATTITUDES, REPLIQUES } from "@/src/i18n/plume/repliquesFr";
import { NIVEAUX } from "@/src/i18n/plume/niveauxFr";
import { VERBES_DES_REPLIQUES_FR } from "@/src/i18n/repliquesFr";
import type { SorteDeReplique } from "../rules/conversation";
import { composerLaReplique, MANIERES } from "../rules/repliques";
import type { Mores } from "../worldgen/moeurs";
import { adresseEnvers, avecSonTitre, estEnColere, niveauDe, NIVEAUX_DE_LANGUE, pronomDe, rangDe, rangPrete, seContredit, type Langue, type NiveauDeLangue, type Pronom, type RangDeQuiParle } from "./niveauDeLangue";
import { direAvecSaVoix } from "./voix";

const SORTES = Object.keys(VERBES_DES_REPLIQUES_FR) as SorteDeReplique[];
const DEHORS: RangDeQuiParle = { classe: "outcasts", aisance: "destitute", archetype: "journalier" };
const JOURNALIERE: RangDeQuiParle = { classe: "workers", aisance: "poor", archetype: "journalier" };
const ARTISANE: RangDeQuiParle = { classe: "workers", aisance: "enough", archetype: "artisan" };
const MARCHANDE: RangDeQuiParle = { classe: "owners", aisance: "comfortable", archetype: "marchand_etabli" };
const PRETRESSE: RangDeQuiParle = { classe: "clergy", aisance: "enough", archetype: "pretre" };
const NOBLE: RangDeQuiParle = { classe: "owners", aisance: "wealthy", archetype: "noble" };
const langue = (niveau: NiveauDeLangue, pronom: Pronom, titre: string | null = null): Langue => ({ niveau, adresse: { pronom, titre } });
const dire = (l: Langue, extra: Partial<Parameters<typeof composerLaReplique>[0]> = {}) =>
  composerLaReplique({ graine: 7, pnj: "bran", cle: null, echange: 1, sorte: "renseigner", maniere: "bref", ton: "neutre", tics: [], dit: "Le pont est coupé.", vers: "Le Lavoir", derniere: null, langue: l, ...extra }).texte;

describe("le niveau de langue", () => {
  it("suit la classe, puis le métier, puis la colère", () => {
    const de = (p: RangDeQuiParle, plus: { metier?: string; colere?: boolean } = {}) => niveauDe({ ...p, metier: null, ...plus });
    expect([DEHORS, JOURNALIERE, ARTISANE, MARCHANDE, PRETRESSE, NOBLE].map((p) => de(p))).toEqual(["populaire", "populaire", "courant", "soigne", "soigne", "soutenu"]);
    expect([de(JOURNALIERE, { metier: "Copiste" }), de(ARTISANE, { metier: "Scribe public" }), de(NOBLE, { metier: "Historienne" })]).toEqual(["courant", "soigne", "soutenu"]);
    expect([de(NOBLE, { colere: true }), de(DEHORS, { colere: true })]).toEqual(["soigne", "populaire"]);
  });

  it("un métier se lit en début de mot : une transcription n'en est pas un", () => {
    expect(niveauDe({ ...ARTISANE, metier: "préjugée incapable" })).toBe("courant");
  });

  it("la colère demande une hostilité montrée et une nature impulsive", () => {
    const poles = [{ key: "impulse_prudence" as const, value: 60 }];
    expect([estEnColere({ montre: "fermee", poles }), estEnColere({ montre: "neutre", poles }), estEnColere({ montre: "fermee", poles: [] })]).toEqual([true, false, false]);
  });
});

describe("le rang prêté au personnage", () => {
  it("se lit à sa mise, à ce qu'il porte et à son renom, jamais ailleurs", () => {
    expect(rangPrete({ vecu: null, porte: [] })).toBe(1);
    expect(rangPrete({ vecu: "mendiant", porte: ["dagger"] })).toBe(0);
    expect(rangPrete({ vecu: "modeste", porte: ["clothes-fine"] })).toBe(2);
    expect(rangPrete({ vecu: "aristocratique", porte: [] })).toBe(3);
    expect(rangPrete({ vecu: "miserable", porte: [], honore: true })).toBe(2);
  });
});

describe("l'adresse", () => {
  const de = (parle: RangDeQuiParle, prete: 0 | 1 | 2 | 3, ton: "froid" | "neutre" | "chaleureux", plus: Partial<Parameters<typeof adresseEnvers>[0]> = {}) =>
    adresseEnvers({ parle: rangDe(parle), prete, ton, niveau: niveauDe({ ...parle, metier: null }), maniere: "bref", genre: "f", ...plus });

  it("une noble tutoie qui passe pour un vagabond, et vouvoie la même personne une fois sa charge connue", () => {
    const vu = { vecu: "mendiant" as const, porte: [] };
    expect(de(NOBLE, rangPrete(vu), "neutre").pronom).toBe("tu");
    expect(de(NOBLE, rangPrete({ ...vu, charge: 3 }), "neutre").pronom).toBe("vous");
  });

  it("vers le haut : vous, avec un titre accordé, sauf qui bat froid", () => {
    expect(de(JOURNALIERE, 3, "neutre")).toEqual({ pronom: "vous", titre: "Madame" });
    expect(de(JOURNALIERE, 3, "chaleureux", { genre: "m" }).titre).toBe("Messire");
    expect(de(JOURNALIERE, 3, "chaleureux", { genre: "n" }).titre).toBe("Votre Grâce");
    expect(de(JOURNALIERE, 3, "froid")).toEqual({ pronom: "vous", titre: null });
  });

  it("entre égaux : l'amitié et l'hostilité tutoient, selon le niveau", () => {
    expect(de(ARTISANE, 1, "chaleureux")).toEqual({ pronom: "tu", titre: "L'amie" });
    expect(de(ARTISANE, 1, "neutre").pronom).toBe("vous");
    expect(de(ARTISANE, 1, "neutre", { maniere: "familier" }).pronom).toBe("tu");
    expect(de(ARTISANE, 1, "froid")).toEqual({ pronom: "tu", titre: null });
    expect(de(MARCHANDE, 2, "chaleureux").pronom).toBe("vous");
  });

  it("vers le bas : tu, distant ou sans égard", () => {
    expect(de(NOBLE, 1, "froid")).toEqual({ pronom: "tu", titre: "Toi, là" });
    expect(de(NOBLE, 1, "chaleureux")).toEqual({ pronom: "tu", titre: null });
    expect(de(MARCHANDE, 1, "neutre").pronom).toBe("vous");
  });

  it("là où l'on tient très fort à la liberté, on parle à une noble en égale ; là où l'autorité prime, on ne se tutoie pas", () => {
    const mores = (freedom: number): Mores => [0, freedom, 0, 0, 0, 0];
    expect(de(ARTISANE, 3, "chaleureux", { mores: mores(8) })).toEqual({ pronom: "tu", titre: "L'amie" });
    expect(de(ARTISANE, 3, "chaleureux", { mores: mores(4) }).pronom).toBe("vous");
    expect(de(ARTISANE, 1, "neutre", { maniere: "familier", mores: mores(-8) }).pronom).toBe("vous");
  });
});

describe("les tournures par niveau", () => {
  const toutes = [...REPLIQUES, ...ATTITUDES, ...NIVEAUX].flatMap((l) => l.textes.map((texte) => ({ lot: l.lot, texte })));

  it("jamais tu et vous dans la même tournure", () => {
    expect(toutes.filter((t) => seContredit(t.texte))).toEqual([]);
  });

  it("chaque lot de niveau : deux qui tutoient, deux qui vouvoient, deux sans adresse ; les croisements et les attitudes n'en ont aucune", () => {
    for (const l of NIVEAUX) expect(l.textes.map(pronomDe), l.lot).toEqual(l.textes.length === 6 ? ["tu", "tu", "vous", "vous", null, null] : l.textes.map(() => null));
  });

  it("toutes les tournures ordinaires d'une manière familière tutoient ou ne s'adressent à personne ; les autres, l'inverse", () => {
    for (const l of REPLIQUES) for (const t of l.textes) expect(pronomDe(t), t).not.toBe(l.si?.includes("maniere:familier") ? "vous" : "tu");
  });

  it("aucun trou : chaque sorte a de quoi dire à chaque niveau, chaque manière et chaque pronom, sans se tromper d'adresse", () => {
    for (const sorte of SORTES)
      for (const maniere of MANIERES)
        for (const niveau of NIVEAUX_DE_LANGUE)
          for (const pronom of ["tu", "vous"] as const)
            for (const ton of ["froid", "neutre", "chaleureux"] as const)
              for (let echange = 0; echange < 4; echange++) {
                const t = dire(langue(niveau, pronom), { sorte, maniere, ton, echange });
                expect(t, `${sorte}/${maniere}/${niveau}`).toMatch(/^\p{Lu}.*[.!?…]$/u);
                expect(pronomDe(t), t).not.toBe(pronom === "tu" ? "vous" : "tu");
              }
  });

  it("aucune tournure en double", () => {
    const vus = new Map<string, string>();
    for (const l of NIVEAUX) for (const t of l.textes) {
      expect(vus.get(t), `${l.lot} : ${t}`).toBeUndefined();
      vus.set(t, l.lot);
    }
  });
});

describe("la même réponse, d'en bas et d'en haut", () => {
  it("ne se lit pas pareil, et porte les mêmes faits", () => {
    for (let echange = 0; echange < 30; echange++) {
      const [bas, haut] = [dire(langue("populaire", "vous"), { echange }), dire(langue("soutenu", "vous"), { echange })];
      for (const t of [bas, haut]) expect(t).toContain("Le pont est coupé.");
      if (bas !== "Le pont est coupé.") expect(bas).not.toBe(haut);
    }
    const lus = (n: NiveauDeLangue) => new Set(Array.from({ length: 40 }, (_, echange) => dire(langue(n, "vous"), { echange })));
    expect([...lus("populaire")].filter((t) => lus("soutenu").has(t))).toEqual([]);
  });

  it("le titre se dit en tête, au premier échange puis de temps en temps, jamais devant la réponse elle-même", () => {
    const l = langue("populaire", "vous", "Messire");
    expect(dire(l, { echange: 0, sorte: "refuser" })).toMatch(/^Messire, \p{Ll}/u);
    const suite = Array.from({ length: 60 }, (_, i) => dire(l, { echange: i + 1 }));
    const avec = suite.filter((t) => t.startsWith("Messire, "));
    expect(avec.length).toBeGreaterThan(5);
    expect(avec.length).toBeLessThan(30);
    expect(suite.some((t) => t.includes("Messire, le pont"))).toBe(false);
  });

  it("un salut porte le titre après lui ; une exclamation n'en prend pas", () => {
    const de = (texte: string, titre = "Messire") => avecSonTitre({ texte, titre, commence: true, premier: true, graine: 1 });
    expect([de("Bonjour. Je vous écoute."), de("Bien le bonjour.", "Votre Grâce"), de("Oh… bonjour."), de("Je l'ignore.", "L'amie")]).toEqual(["Bonjour, messire. Je vous écoute.", "Bien le bonjour, Votre Grâce.", "Oh… bonjour.", "L'amie, je l'ignore."]);
  });

  it("se redit à l'identique ; sans niveau, la réplique ne change pas", () => {
    expect(dire(langue("soigne", "tu"))).toBe(dire(langue("soigne", "tu")));
    const sans = composerLaReplique({ graine: 7, pnj: "bran", cle: null, echange: 1, sorte: "refuser", maniere: "bref", ton: "neutre", tics: [] });
    expect(["Non.", "Pas à vous.", "Ça ne vous regarde pas."]).toContain(sans.texte);
  });
});

describe("les marques populaires", () => {
  const dite = (texte: string, plus: Partial<Parameters<typeof direAvecSaVoix>[0]> = {}) => direAvecSaVoix({ texte, facon: null, noms: ["Corvin"], reglage: "marquees", graine: 1, premiere: false, populaire: true, ...plus }).texte;

  it("« ne » tombe, « il y a » et « tu as » se resserrent, les noms restent", () => {
    expect(dite("Je ne sais pas.")).toBe("Je sais pas.");
    expect(dite("Je n'ai rien vu.")).toBe("J'ai rien vu.");
    expect(dite("Ce n'est pas Corvin.")).toBe("C'est pas Corvin.");
    expect(dite("Il y a du monde ce soir.")).toBe("Y a du monde ce soir.");
    expect(dite("Il n'y a personne.")).toBe("Y a personne.");
    expect(dite("Tu as raison.")).toBe("T'as raison.");
    expect(dite("N'importe qui le sait.")).toBe("N'importe qui le sait.");
  });

  it("un mot sur trois au plus, un sur six en léger, aucun au réglage « non »", () => {
    const texte = "Je ne sais pas, je ne dis rien.";
    expect(dite(texte)).toBe("Je sais pas, je dis rien.");
    expect(dite("Je ne sais pas, je ne dis rien, je ne veux pas.", { reglage: "legeres" })).toBe("Je sais pas, je dis rien, je ne veux pas.");
    expect(dite(texte, { reglage: "non" })).toBe(texte);
  });

  it("se croisent avec une voix, dans la même limite", () => {
    expect(dite("Je ne sais pas.", { facon: "lisp" })).toBe("Ze sais pas.");
  });
});
