import { describe, expect, it } from "vitest";
import { REPLIQUES } from "@/src/i18n/plume/repliquesFr";
import { SeededRng } from "../dice/rng";
import { langueTiree } from "../worldgen/langue";
import { accentsDuMonde, motDuPays, peupleDeChezElle, peupleDuPays, prononcer } from "./accents";
import { direAvecSaVoix, FACONS_DE_PRONONCER } from "./voix";

const PEUPLES = Array.from({ length: 24 }, (_, k) => ({ id: `peuple-${k}`, langue: k % 3 === 0 ? null : langueTiree(new SeededRng(k)) }));
const NOMS = ["Mabelle", "Jehan Sorel", "Le Fanal"];
const DITES = REPLIQUES.flatMap((l) => l.textes).map((t) => t.replace("{dit}", "Mabelle doit 12 pièces d'argent à Jehan Sorel, le forgeron du Fanal.").replace("{vers}", "Le Fanal"));
const dire = (texte: string, accent: ReturnType<typeof accents>[number], extra: Partial<Parameters<typeof direAvecSaVoix>[0]> = {}) =>
  direAvecSaVoix({ texte, accent, facon: null, noms: NOMS, reglage: "marquees", graine: 3, premiere: true, ...extra });
const accents = (graine = 11) => [...accentsDuMonde(graine, PEUPLES).values()];
const mots = (t: string): string[] => t.split(/\s+/);

describe("les accents des peuples (V4-310)", () => {
  it("chaque peuple a deux ou trois règles et quatre mots, distincts, les mêmes à la même graine", () => {
    for (let graine = 0; graine < 20; graine++) {
      const a = accents(graine);
      expect(new Set(a.map((x) => x.regles.map((r) => r.cle).sort().join())).size).toBe(PEUPLES.length);
      for (const x of a) {
        expect([2, 3]).toContain(x.regles.length);
        expect(new Set(Object.values(x.mots)).size).toBe(4);
      }
      expect(accentsDuMonde(graine, [...PEUPLES].reverse())).toEqual(accentsDuMonde(graine, PEUPLES));
    }
  });

  it("un mot prend une règle au plus, et garde sa majuscule", () => {
    const seul = (cle: string) => ({ ...accents()[0]!, regles: accents().flatMap((a) => a.regles).filter((r) => r.cle === cle).slice(0, 1) });
    const cas: [string, string, string][] = [
      ["rolled_r", "Rien", "Rrien"], ["rolled_r", "terre", "terre"], ["w_for_v", "Vous", "Wous"], ["p_for_b", "bien", "pien"], ["t_for_d", "demain", "temain"], ["t_for_d", "de", "de"],
      ["kh", "Quoi", "Khoi"], ["h_breath", "Argent", "Hargent"], ["h_breath", "l'argent", "l'hargent"], ["ou_for_u", "tu", "tou"], ["ou_for_u", "vous", "vous"], ["ou_for_u", "un", "un"], ["oe_for_oi", "moi", "moé"], ["ng_ends", "bien", "bieng"],
      ["sh_for_j", "jamais", "chamais"], ["tch", "chez", "tchez"], ["dropped_e", "petite", "petit'"], ["sh_for_s", "seigneur", "cheigneur"],
    ];
    for (const [cle, avant, apres] of cas) {
      expect(seul(cle).regles, cle).toHaveLength(1);
      expect(prononcer(avant, seul(cle)), `${cle} ${avant}`).toBe(apres);
    }
  });

  it("un accent touche un mot sur trois au plus, avec une façon de prononcer aussi, et jamais un nom ni un nombre", () => {
    for (const accent of accents().slice(0, 8)) {
      for (const facon of [null, ...FACONS_DE_PRONONCER.filter((f) => ["lisp", "hushing", "stutter"].includes(f))]) {
        for (const reglage of ["marquees", "legeres"] as const) {
          for (const t of DITES) {
            const dit = dire(t, accent, { facon, reglage }).texte;
            const [a, b] = [mots(t), mots(dit)];
            expect(b).toHaveLength(a.length);
            const change = a.filter((m, i) => m !== b[i]).length;
            expect(change, dit).toBeLessThanOrEqual(Math.ceil((t.match(/[\p{L}\d][\p{L}\d'’-]*/gu) ?? []).length / (reglage === "marquees" ? 3 : 6)));
            if (t.includes("Jehan")) for (const garde of ["Mabelle", "12", "Jehan Sorel"]) expect(dit).toContain(garde);
          }
        }
      }
    }
  });

  it("au réglage « non », la réplique est nette et l'incise dit l'accent, une fois", () => {
    const accent = accents()[0]!;
    expect(dire("Vous cherchez du travail ?", accent, { reglage: "non" })).toEqual({ texte: "Vous cherchez du travail ?", incise: "L'accent n'est pas d'ici." });
    expect(dire("Bien.", accent, { reglage: "non", facon: "lisp" }).incise).toBe("C'est dit en zozotant, avec un accent qui n'est pas d'ici.");
    expect(dire("Bien.", accent, { reglage: "non", premiere: false }).incise).toBeNull();
  });

  it("le peuple du pays est le plus nombreux ; celui d'une personne d'ailleurs est tiré chez elle, toujours le même", () => {
    const parts = [{ key: "nains", share: 20 }, { key: "elfes", share: 80 }];
    expect(peupleDuPays(parts)).toBe("elfes");
    expect(peupleDuPays([])).toBeNull();
    expect(peupleDeChezElle(1, "x", [])).toBeNull();
    const tires = Array.from({ length: 300 }, (_, k) => peupleDeChezElle(1, `p${k}`, parts));
    expect(tires).toEqual(Array.from({ length: 300 }, (_, k) => peupleDeChezElle(1, `p${k}`, parts)));
    expect(tires.filter((x) => x === "nains").length).toBeGreaterThan(30);
    expect(tires.filter((x) => x === "nains").length).toBeLessThan(90);
  });

  it("un mot du pays se glisse au salut, et parfois ailleurs", () => {
    const { mots: siens } = accents()[4]!;
    expect(motDuPays({ mots: siens, sorte: "saluer", graine: 1, legeres: false })?.toLowerCase()).toBe(`${siens.salut} !`);
    const combien = (legeres: boolean) => Array.from({ length: 300 }, (_, graine) => motDuPays({ mots: siens, sorte: "refuser", graine, legeres })).filter(Boolean).length;
    expect(combien(false)).toBeGreaterThan(combien(true));
    expect(combien(true)).toBeGreaterThan(20);
  });
});
