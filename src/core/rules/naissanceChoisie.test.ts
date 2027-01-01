import { describe, expect, it } from "vitest";
import type { TerreDeNaissance } from "../worldgen/terreDeNaissance";
import { JEU_D_ESSAI } from "./naissanceEssai";
import { ageOrdinaire, foyersPossibles, heuresLibres, naitreCommeChoisi, originesDIci, personneChoisie, refusDeCeDon, repartitionConseillee, zNaissanceChoisie, type Berceau, type NaissanceChoisie } from "./naissanceChoisie";
import { NAISSANCE_PAR_DEFAUT } from "./reglagesDeNaissance";
import { blocDeNaissance } from "./personnageNe";
import { zCharacterBlockData } from "../schemas/blocks/character";

const terre: TerreDeNaissance = {
  besoins: { town: false },
  metiers: [{ cle: "forgeron", part: 1 }],
  langue: null,
  foi: null,
  lettres: null,
  malheurs: [[70, "une peste"], [95, "un incendie"]],
  poids: {},
};
const berceau: Berceau = {
  jeu: JEU_D_ESSAI,
  especes: [{ key: "e-courte", label: "Courte vie", adulte: 18, gifts: [] }, { key: "e-longue", label: "Longue vie", adulte: 100, gifts: ["d-main"] }],
  reglages: NAISSANCE_PAR_DEFAUT,
  graine: 7,
  terre: null,
  annee: 100,
};
const choix: NaissanceChoisie = {
  prenom: "Ana",
  nom: "Vell",
  genre: "neutral",
  espece: "e-courte",
  age: 20,
  ville: null,
  foyers: [{ home: "two_parents", origin: "o-four", choices: [] }],
  jeunesse: "t-saut",
  libres: { "t-corps": 1000 },
  dons: [],
};

describe("la naissance choisie à l'écran (V5-26)", () => {
  it("donne les heures de ses trois temps, et le même résultat à chaque fois", () => {
    const [a, b] = [naitreCommeChoisi(choix, berceau), naitreCommeChoisi(choix, berceau)];
    expect(a).toEqual(b);
    expect("ne" in a && Object.keys(a.ne.practice.hours).sort()).toEqual(["t-corps", "t-pain", "t-saut"]);
  });

  it("refuse plus d'heures que l'âge n'en donne, et celles d'un apprentissage laissé vide se répartissent", () => {
    const libres = heuresLibres(choix, berceau);
    expect(heuresLibres({ ...choix, jeunesse: null }, berceau)).toBeGreaterThan(libres);
    expect(naitreCommeChoisi({ ...choix, libres: { "t-corps": libres } }, berceau)).toHaveProperty("ne");
    expect(naitreCommeChoisi({ ...choix, libres: { "t-corps": libres + 1 } }, berceau)).toEqual({ refus: [expect.stringContaining("heures libres placées")] });
  });

  it("une espèce inconnue de ces règles est refusée, pour l'un et l'autre parent", () => {
    expect(naitreCommeChoisi({ ...choix, espece: "e-rien" }, berceau)).toEqual({ refus: ["Cette espèce n'existe pas dans ces règles."] });
    expect(naitreCommeChoisi({ ...choix, autreParent: "e-rien" }, berceau)).toEqual({ refus: ["L'espèce de l'autre parent n'existe pas dans ces règles."] });
  });

  it("l'espèce apporte ses dons hors budget, et son âge adulte", () => {
    const ne = naitreCommeChoisi({ ...choix, espece: "e-longue", age: ageOrdinaire(100) }, berceau);
    expect("ne" in ne && ne.ne.gifts).toEqual([{ key: "d-main" }]);
    expect(ageOrdinaire(100)).toBe(111);
  });

  it("dit pourquoi un don ne se prend pas, sans confondre avec ce qu'il reste à nommer", () => {
    expect(refusDeCeDon({ key: "d-tout" }, [], [], berceau)).toEqual([]);
    expect(refusDeCeDon({ key: "d-roc" }, [{ key: "d-tout" }], [], berceau)[0]).toContain("le budget en permet 3");
    expect(refusDeCeDon({ key: "d-roc" }, [{ key: "t-verre" }], [], berceau)).toEqual(["« Roc » et « Verre » ne vont pas ensemble."]);
    expect(refusDeCeDon({ key: "d-sang" }, [], [], berceau)).toEqual([]);
    expect(refusDeCeDon({ key: "d-rare" }, [], [], berceau)[0]).toContain("c'est le sort");
  });

  it("une origine que la ville n'a pas se montre avec sa raison ; la magie fermée l'emporte", () => {
    const ici = originesDIci({ ...berceau, terre });
    expect(ici.find((o) => o.origine.key === "o-rue")?.refus).toBe("Le lieu est trop petit pour cela.");
    expect(ici.find((o) => o.origine.key === "o-four")?.refus).toBe("Aucun de ces métiers ne se pratique ici.");
    expect(ici.find((o) => o.origine.key === "o-forge")?.refus).toBeNull();
    expect(originesDIci(berceau).every((o) => o.refus === null)).toBe(true);
    expect(foyersPossibles({ raised_by: ["none"] })).toContain("none");
    expect(foyersPossibles({})).not.toContain("institution");
  });

  it("la répartition conseillée place tout ce qui reste, sans le dépasser", () => {
    for (const jeunesse of [null, "t-saut"]) {
      const libres = repartitionConseillee(JEU_D_ESSAI, heuresLibres({ ...choix, jeunesse }, berceau), jeunesse);
      expect(naitreCommeChoisi({ ...choix, jeunesse, libres }, berceau)).toHaveProperty("ne");
      expect(Object.values(libres).reduce((x, h) => x + h, 0)).toBe(heuresLibres({ ...choix, jeunesse }, berceau));
    }
  });

  it("garde ses deux foyers sur la fiche, et seulement les malheurs de son enfance", () => {
    const deux = { ...choix, foyers: [{ home: "two_parents" as const, origin: "o-forge", choices: ["t-fer"] }, { home: "kin" as const, origin: "o-forge", choices: ["t-fer"] }] };
    const r = personneChoisie(deux, { ...berceau, terre }, "Brume");
    if (!("personne" in r)) throw new Error(r.refus.join(" "));
    // En l'an 100, vingt ans : la peste de 70 est d'avant sa naissance.
    expect(r.personne.description).toContain("en 95 : un incendie");
    expect(r.personne.description).toContain("Lieu de naissance : Brume.");
    const bloc = zCharacterBlockData.parse(blocDeNaissance(r.personne));
    expect(bloc.upbringing?.homes).toEqual([{ home: "two_parents", origin: "o-forge" }, { home: "kin", origin: "o-forge" }]);
  });

  it("le corps d'une requête est fermé : ni niveau, ni don en trop", () => {
    expect(zNaissanceChoisie.safeParse(choix).success).toBe(true);
    expect(zNaissanceChoisie.safeParse({ ...choix, niveaux: { "t-feu": 20 } }).success).toBe(false);
    expect(zNaissanceChoisie.safeParse({ ...choix, prenom: "  " }).success).toBe(false);
  });
});
