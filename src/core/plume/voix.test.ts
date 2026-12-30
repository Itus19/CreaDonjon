import { describe, expect, it } from "vitest";
import { REPLIQUES_FR } from "@/src/i18n/repliquesFr";
import { SeededRng } from "../dice/rng";
import { direAvecSaVoix, FACONS_DE_PRONONCER, segmenter, tirerLaVoix, type FaconDePrononcer, type VoixEcrites } from "./voix";

const dire = (texte: string, facon: FaconDePrononcer | null, extra: { noms?: string[]; reglage?: VoixEcrites; graine?: number; premiere?: boolean } = {}) =>
  direAvecSaVoix({ texte, facon, noms: extra.noms ?? [], reglage: extra.reglage ?? "marquees", graine: extra.graine ?? 7, premiere: extra.premiere ?? false });
const ecrit = (...p: Parameters<typeof dire>) => dire(...p).texte;

const mots = (t: string): string[] => t.match(/[\p{L}\d][\p{L}\d'’-]*/gu) ?? [];
const TOUTES = Object.values(REPLIQUES_FR).flatMap((m) => Object.values(m).flat()).map((t) => t.replace("{dit}", "Mabelle doit 12 pièces d'argent à Jehan Sorel, le forgeron du Fanal.").replace("{vers}", "Le Fanal"));
const NOMS = ["Mabelle", "Jehan Sorel", "Le Fanal"];

describe("les façons de prononcer", () => {
  it("zozotement : s, ç, c doux, j et g doux deviennent z", () => {
    expect(ecrit("Je vous jure que j'ai rien vu.", "lisp")).toBe("Ze vous zure que z'ai rien vu.");
    expect(ecrit("Ça suffit.", "lisp")).toBe("Za suffit.");
  });
  it("zozotement : une lettre muette ou déjà sonore ne bouge pas", () => {
    for (const t of ["Pas vous.", "Une maison.", "Il est là.", "Un chat gris."]) expect(ecrit(t, "lisp")).toBe(t);
  });
  it("chuintement : s et c doux deviennent ch, j et g ne bougent pas", () => {
    expect(ecrit("C'est pas moi, seigneur.", "hushing")).toBe("Ch'est pas moi, cheigneur.");
    expect(ecrit("Je mange.", "hushing")).toBe("Je mange.");
  });
  it("bégaiement : la première consonne d'un mot sur cinq au plus", () => {
    for (let graine = 0; graine < 50; graine++) {
      const t = ecrit("Je ne sais pas du tout de quoi vous parlez, vraiment.", "stutter", { graine });
      const touches = t.match(/\b(\p{L}{1,2})-\1/giu) ?? [];
      expect(touches.length).toBeGreaterThan(0);
      expect(touches.length).toBeLessThanOrEqual(2);
    }
    expect(ecrit("Non.", "stutter")).toBe("N-non.");
  });
  it("mots mangés : finales avalées, « ne » tombe, « je » et « le » se collent", () => {
    expect(ecrit("Je peux pas vous le rendre.", "clipped")).toBe("J'peux pas vous l'rendre.");
    expect(ecrit("Va donc rendre l'autre livre.", "clipped")).toBe("Va donc rend' l'autre liv'.");
    expect(ecrit("Je n'ai pas vu.", "clipped")).toBe("J'ai pas vu.");
    expect(ecrit("Ce n'est pas moi.", "clipped")).toBe("C'est pas moi.");
    expect(ecrit("N'importe qui.", "clipped")).toBe("N'importe qui.");
    expect(ecrit("Elle parle à la terre.", "clipped")).toBe("Elle parle à la terre.");
  });
  it("débit haché : la virgule devient un point", () => {
    expect(ecrit("Non, pas ici, pas ce soir.", "halting")).toBe("Non. Pas ici. Pas ce soir.");
    expect(ecrit("Cela vaut 2,5 po.", "halting")).toBe("Cela vaut 2,5 po.");
  });
  it("voix qui porte : majuscules, deux phrases au plus, jamais sur un nom", () => {
    expect(ecrit("Pas ici !", "loud")).toBe("PAS ICI !");
    expect(ecrit("Où est Mabelle ? Dehors ! Je reste.", "loud", { noms: ["Mabelle"] })).toBe("OÙ EST Mabelle ? DEHORS ! Je reste.");
  });
  it("murmure : des points de suspension en tête", () => {
    expect(ecrit("Pas ici.", "whisper")).toBe("… pas ici.");
    expect(ecrit("Mabelle dort.", "whisper", { noms: ["Mabelle"] })).toBe("… Mabelle dort.");
  });
  it("sans façon, rien ne change", () => {
    expect(dire("Je sais.", null, { premiere: true })).toEqual({ texte: "Je sais.", incise: null });
  });
});

describe("ce qu'aucun filtre ne touche", () => {
  it("les noms, les chiffres et les nombres", () => {
    for (const texte of TOUTES)
      for (const facon of FACONS_DE_PRONONCER)
        for (const reglage of ["marquees", "legeres"] as const) {
          const t = ecrit(texte, facon, { noms: NOMS, reglage });
          for (const garde of ["Mabelle", "Jehan Sorel", "12"]) if (texte.includes(garde)) expect(t, `${facon} : ${texte}`).toContain(garde);
          if (texte.includes("Fanal")) expect(t, `${facon} : ${texte}`).toContain("Fanal");
        }
    expect(ecrit("Cinq pièces, sept jours.", "lisp")).toBe("Cinq pièces, sept zours.");
  });
  it("un prix, avec sa pièce", () => {
    for (let graine = 0; graine < 40; graine++) expect(ecrit("La bière est à 4 pc, la chambre à 12 pa.", "stutter", { graine })).toMatch(/à 4 pc, .* 12 pa\.$/);
  });
  it("un nom propre que personne n'a donné, au milieu d'une phrase", () => {
    expect(ecrit("Va voir Sigismond.", "lisp")).toBe("Va voir Sigismond.");
    expect(ecrit("Sigismond Sarrasin dort.", "lisp")).toBe("Sigismond Sarrasin dort.");
  });
  it("un sujet au nom commun, même en tête de phrase", () => {
    expect(ecrit("La cité engloutie ? Je sais.", "lisp", { noms: ["la cité engloutie"] })).toBe("La cité engloutie ? Ze zais.");
  });
  it("les segments remis bout à bout redonnent le texte", () => {
    for (const texte of TOUTES) expect(segmenter(texte, NOMS).map((s) => s.texte).join("")).toBe(texte);
  });
});

describe("la lisibilité", () => {
  const touches = (avant: string, apres: string) => {
    const reste = mots(avant);
    return mots(apres).filter((m) => { const i = reste.indexOf(m); if (i < 0) return true; reste.splice(i, 1); return false; }).length;
  };
  it("un mot touché sur trois au plus, un sur six en léger", () => {
    for (const texte of TOUTES)
      for (const facon of ["lisp", "hushing", "clipped"] as const) {
        const n = mots(texte).length;
        expect(touches(texte, ecrit(texte, facon, { noms: NOMS })), `${facon} : ${texte}`).toBeLessThanOrEqual(Math.ceil(n / 3));
        expect(touches(texte, ecrit(texte, facon, { noms: NOMS, reglage: "legeres" })), `${facon} : ${texte}`).toBeLessThanOrEqual(Math.ceil(n / 6));
      }
  });
  it("les mots les plus longs sont épargnés d'abord", () => {
    expect(ecrit("Je soupçonne ce sinistre personnage.", "lisp")).toBe("Ze soupçonne ze sinistre personnage.");
  });
  it("aucun mot vidé, aucune espace en trop", () => {
    for (const texte of TOUTES) for (const facon of FACONS_DE_PRONONCER) expect(ecrit(texte, facon, { noms: NOMS }), texte).not.toMatch(/ {2}|^ | [.,]|''/);
  });
});

describe("le réglage", () => {
  it("« non » : la réplique est intacte, et l'incise dit la façon", () => {
    expect(dire("Je sais.", "lisp", { reglage: "non", premiere: true })).toEqual({ texte: "Je sais.", incise: "C'est dit en zozotant." });
    expect(dire("Je sais.", "lisp", { reglage: "non" })).toEqual({ texte: "Je sais.", incise: null });
  });
  it("le nez et le murmure ne s'écrivent pas ou mal : une incise, la première fois, à tous les réglages", () => {
    expect(dire("Oui.", "nasal", { premiere: true })).toEqual({ texte: "Oui.", incise: "C'est dit du nez." });
    expect(dire("Oui.", "whisper", { premiere: true }).incise).toBe("C'est dit dans un murmure.");
    expect(dire("Oui.", "loud", { premiere: true }).incise).toBeNull();
  });
  it("la même réplique rejouée donne le même texte", () => {
    for (const facon of FACONS_DE_PRONONCER) for (const texte of TOUTES.slice(0, 40)) expect(ecrit(texte, facon)).toBe(ecrit(texte, facon));
  });
});

describe("tirer une voix", () => {
  it("la plupart des gens n'en ont pas, et toutes sortent", () => {
    const vues = Array.from({ length: 4000 }, (_, i) => tirerLaVoix(new SeededRng(i), "posé"));
    const avec = vues.filter((v): v is FaconDePrononcer => v !== null);
    expect(avec.length / vues.length).toBeGreaterThan(0.08);
    expect(avec.length / vues.length).toBeLessThan(0.18);
    expect([...new Set(avec)].sort()).toEqual([...FACONS_DE_PRONONCER].sort());
  });
  it("jamais une voix que sa façon de parler contredit", () => {
    for (let i = 0; i < 4000; i++) {
      expect(tirerLaVoix(new SeededRng(i), "à voix basse, du bout des lèvres")).not.toBe("loud");
      expect(tirerLaVoix(new SeededRng(i), "un peu trop fort")).not.toBe("whisper");
    }
  });
});
