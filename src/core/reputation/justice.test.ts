import { describe, expect, it } from "vitest";
import type { LoiDeLaVille } from "../worldgen/loi";
import { affaireDeContrebande, avancerLAffaire, chanceDeLaGarde, demandeLaLoi, fugitifReconnu, joursDeCachot, phraseDeLAffaire, phraseDeLExigence, quitterLaVille, repondreALaGarde, reponseALaGarde, retenirLAffaire, saisitLaContrebande, sansLAffaire, suiteDeLaLoi, zAffaire, type Affaire } from "./justice";

const LOI: LoiDeLaVille = {
  peines: { murder: "death", assault: "fine", theft: "jail", fraud: "fine", smuggling: "fine", sacrilege: "banishment", public_magic: "tolerated", jailbreak: "jail", forbidden_union: "tolerated", indecency: "tolerated", perjury: "tolerated", forbidden_fare: "tolerated", outrage_to_dead: "tolerated", breach_of_hospitality: "tolerated", desertion: "tolerated", sedition: "tolerated" },
  amendesCp: { murder: 20_000, assault: 500, theft: 1_000, fraud: 1_000, smuggling: 1_500, sacrilege: 1_500, public_magic: 500, jailbreak: 2_500, forbidden_union: 1_000, indecency: 500, perjury: 2_000, forbidden_fare: 300, outrage_to_dead: 1_500, breach_of_hospitality: 2_500, desertion: 3_000, sedition: 2_000 },
  zele: 0.6,
  corruption: 0.3,
  privilege: "none",
};
const vol = { kind: "vol", gravite: "notable", temoins: 2, heure: 100, lieuId: "taverne" } as const;
const affaire = (p: Partial<Affaire> = {}): Affaire => ({ delit: "theft", peine: "jail", montantCp: 1_500, statut: "posee", depuis: 100, lieuId: "taverne", ...p });

describe("suiteDeLaLoi — V4-47", () => {
  it("le même vol : le cachot ici, une amende ailleurs", () => {
    const ailleurs: LoiDeLaVille = { ...LOI, peines: { ...LOI.peines, theft: "fine" } };
    const a = suiteDeLaLoi(LOI, vol, 0);
    const b = suiteDeLaLoi(ailleurs, vol, 0);
    expect(a.issue === "affaire" && a.affaire.peine).toBe("jail");
    expect(b.issue === "affaire" && b.affaire.peine).toBe("fine");
  });

  it("personne n'a vu, l'acte est toléré, ou ce n'est pas un délit : rien", () => {
    expect(suiteDeLaLoi(LOI, { ...vol, temoins: 0 }, 0)).toEqual({ issue: "rien" });
    expect(suiteDeLaLoi(LOI, { ...vol, kind: "prodige" }, 0)).toEqual({ issue: "rien" });
    expect(suiteDeLaLoi(LOI, { ...vol, kind: "victoire" }, 0)).toEqual({ issue: "rien" });
    expect(suiteDeLaLoi(LOI, vol, 0.99)).toEqual({ issue: "rien" });
  });

  it("plus de témoins, un acte plus grave, une garde plus zélée : plus de chances qu'elle vienne", () => {
    const c = chanceDeLaGarde(LOI, { gravite: "notable", temoins: 1 });
    expect(chanceDeLaGarde(LOI, { gravite: "notable", temoins: 4 })).toBeGreaterThan(c);
    expect(chanceDeLaGarde(LOI, { gravite: "marquant", temoins: 1 })).toBeGreaterThan(c);
    expect(chanceDeLaGarde({ ...LOI, zele: 0.9 }, { gravite: "notable", temoins: 1 })).toBeGreaterThan(c);
  });

  it("le rang échappe à la justice, sauf pour un meurtre", () => {
    const loi: LoiDeLaVille = { ...LOI, privilege: "rich" };
    const statut = (l: LoiDeLaVille, p: Partial<Parameters<typeof suiteDeLaLoi>[1]>) => {
      const suite = suiteDeLaLoi(l, { ...vol, ...p }, 0);
      return suite.issue === "affaire" ? suite.affaire.statut : null;
    };
    expect(statut(loi, { palier: "riche" })).toBe("graciee");
    expect(statut(loi, { palier: "modeste" })).toBe("attendue");
    expect(statut(loi, { kind: "meurtre", palier: "riche" })).toBe("attendue");
    expect(statut({ ...LOI, privilege: "nobles" }, { palier: "riche" })).toBe("attendue");
    // La garde vient quand même, et le dit ; la faveur n'efface pas une affaire plus ancienne.
    const p = { loi: LOI, heure: 101, lieuId: "taverne", seed: 7 };
    expect(avancerLAffaire(affaire({ statut: "graciee" }), p)).toMatchObject({ affaire: null, fait: expect.stringContaining("rang") });
    const j = { v: affaire({ peine: "fine" }) };
    expect(retenirLAffaire(j, "v", affaire({ statut: "graciee", peine: "death" }))).toBe(j);
  });

  it("une faute mineure coûte un cran de moins", () => {
    const s = suiteDeLaLoi(LOI, { ...vol, gravite: "mineur" }, 0);
    expect(s.issue === "affaire" && s.affaire.peine).toBe("fine");
  });
});

describe("la réponse du personnage", () => {
  it.each([
    ["Je paie l'amende", "payer"],
    ["Je leur glisse une bourse", "soudoyer"],
    ["Je glisse discrètement quelques pièces au sergent", "soudoyer"],
    ["J'essaie de graisser la patte du garde", "soudoyer"],
    ["Je me rends", "se_rendre"],
    ["Je les suis sans faire d'histoire", "se_rendre"],
    ["Je quitte la ville", "partir"],
    ["Non !", "refuser"],
    ["Je m'enfuis par la fenêtre", "refuser"],
    ["Je ne me rends pas", "refuser"],
    ["J'attaque le premier garde", "refuser"],
    ["Je demande ce qu'on me reproche", null],
  ])("« %s » : %s", (texte, attendu) => {
    expect(reponseALaGarde(texte)).toBe(attendu);
  });

  it("payer l'amende clôt l'affaire et débite la bourse ; une bourse trop maigre mène au cachot", () => {
    const a = affaire({ peine: "fine" });
    expect(repondreALaGarde(LOI, a, "payer", { bourseCp: 5_000, heure: 101 })).toMatchObject({ affaire: null, debitCp: 1_500 });
    expect(repondreALaGarde(LOI, a, "payer", { bourseCp: 10, heure: 101 })).toMatchObject({ affaire: { statut: "purgee" }, debitCp: 0 });
  });

  it("un pot-de-vin ne marche qu'avec une garde corrompue ; sinon il aggrave le cas", () => {
    const a = affaire({ peine: "fine" });
    expect(repondreALaGarde({ ...LOI, corruption: 0.7 }, a, "soudoyer", { bourseCp: 5_000, heure: 101 })).toMatchObject({ affaire: null, debitCp: 800 });
    expect(repondreALaGarde(LOI, a, "soudoyer", { bourseCp: 5_000, heure: 101 })).toMatchObject({ affaire: { peine: "jail", statut: "posee" }, debitCp: 0 });
  });

  it("se rendre : le cachot à durée fixe, le bannissement, la cellule des condamnés", () => {
    const r = repondreALaGarde(LOI, affaire(), "se_rendre", { bourseCp: 0, heure: 101 });
    expect(r.affaire).toMatchObject({ statut: "purgee", fin: 101 + joursDeCachot(affaire()) * 24 });
    expect(repondreALaGarde(LOI, affaire({ peine: "banishment" }), "se_rendre", { bourseCp: 0, heure: 101 }).affaire?.statut).toBe("bannie");
    expect(repondreALaGarde(LOI, affaire({ peine: "death" }), "se_rendre", { bourseCp: 0, heure: 101 }).fait).toContain("exécution");
  });

  it("partir obéit à un bannissement, et se dérobe à toute autre peine", () => {
    expect(repondreALaGarde(LOI, affaire({ peine: "banishment" }), "partir", { bourseCp: 0, heure: 101 }).affaire?.statut).toBe("bannie");
    expect(repondreALaGarde(LOI, affaire(), "partir", { bourseCp: 0, heure: 101 }).affaire?.statut).toBe("recherchee");
  });

  it("se dérober : la ville recherche le personnage", () => {
    expect(repondreALaGarde(LOI, affaire(), "refuser", { bourseCp: 0, heure: 101 }).affaire?.statut).toBe("recherchee");
  });
});

describe("l'affaire avec le temps", () => {
  const p = { loi: LOI, heure: 101, lieuId: "taverne", seed: 7 };

  it("la garde attendue se présente, puis attend une réponse ; partir sans répondre, c'est se dérober", () => {
    const posee = avancerLAffaire(affaire({ statut: "attendue" }), p);
    expect(posee?.affaire?.statut).toBe("posee");
    expect(posee?.fait).toBe(phraseDeLExigence(affaire()));
    expect(avancerLAffaire(affaire(), p)).toBeNull();
    expect(avancerLAffaire(affaire(), { ...p, lieuId: "rue" })?.affaire?.statut).toBe("recherchee");
  });

  it("une peine purgée s'éteint à son terme, pas avant", () => {
    const a = affaire({ statut: "purgee", fin: 200 });
    expect(avancerLAffaire(a, { ...p, heure: 199 })).toBeNull();
    expect(avancerLAffaire(a, { ...p, heure: 200 })).toMatchObject({ affaire: null });
  });

  it("une personne recherchée finit par être reconnue, au plus une fois par jour, et le même jour donne la même réponse", () => {
    const a = affaire({ statut: "recherchee" });
    expect(avancerLAffaire(a, { ...p, heure: 101 })).toBeNull();
    const jours = Array.from({ length: 60 }, (_, j) => avancerLAffaire(a, { ...p, heure: 124 + j * 24 }) !== null);
    expect(jours.some(Boolean)).toBe(true);
    expect(jours.every(Boolean)).toBe(false);
    expect(jours).toEqual(Array.from({ length: 60 }, (_, j) => avancerLAffaire(a, { ...p, heure: 130 + j * 24 }) !== null));
  });

  it("une personne bannie a un jour pour partir ; reconnue après, c'est le cachot", () => {
    const a = affaire({ statut: "bannie", peine: "banishment", depuis: 119 });
    expect(avancerLAffaire(a, { ...p, heure: 121 })).toBeNull();
    const reprise = Array.from({ length: 60 }, (_, j) => avancerLAffaire(a, { ...p, heure: 150 + j * 24 })).find((x) => x !== null);
    expect(reprise?.affaire).toMatchObject({ statut: "posee", peine: "jail" });
  });

  it("quitter la ville : le banni obéit, la garde qui attendait recherche, le cachot devient une évasion", () => {
    expect(quitterLaVille(affaire({ peine: "banishment" }), 110).statut).toBe("bannie");
    expect(quitterLaVille(affaire(), 110).statut).toBe("recherchee");
    expect(quitterLaVille(affaire({ statut: "purgee", fin: 200 }), 110).statut).toBe("recherchee");
  });

  it("une ville garde l'affaire la plus grave", () => {
    const j = retenirLAffaire(undefined, "v", affaire());
    expect(retenirLAffaire(j, "v", affaire({ peine: "fine" }))).toBe(j);
    expect(retenirLAffaire(j, "v", affaire({ peine: "death" })).v.peine).toBe("death");
    expect(sansLAffaire(j, "v")).toBeUndefined();
  });

  it("chaque statut se garde et se dit", () => {
    for (const statut of ["posee", "purgee", "bannie", "recherchee"] as const) {
      expect(zAffaire.parse(affaire({ statut }))).toEqual(affaire({ statut }));
      expect(phraseDeLAffaire(affaire({ statut }))).toBeTruthy();
    }
    expect(phraseDeLAffaire(affaire({ statut: "attendue" }))).toBeNull();
  });
});

describe("la contrebande — V4-88", () => {
  const pris = { gravite: "notable", heure: 100, lieuId: "porte" } as const;

  it("la peine est celle de la loi du lieu ; à la porte, la garde attend tout de suite", () => {
    expect(affaireDeContrebande(LOI, { ...pris, surPlace: false })).toMatchObject({ delit: "smuggling", peine: "fine", statut: "attendue" });
    expect(affaireDeContrebande({ ...LOI, peines: { ...LOI.peines, smuggling: "jail" } }, { ...pris, surPlace: true })).toMatchObject({ peine: "jail", statut: "posee", lieuId: "porte" });
    expect(affaireDeContrebande({ ...LOI, peines: { ...LOI.peines, smuggling: "tolerated" } }, { ...pris, surPlace: true })).toBeNull();
  });

  it("la garde saisit la marchandise de qui paie ou se rend, pas de qui l'achète ou s'enfuit", () => {
    const a = affaire({ delit: "smuggling", peine: "fine" });
    const suite = (r: "payer" | "se_rendre" | "soudoyer" | "refuser") => saisitLaContrebande(a, r, repondreALaGarde({ ...LOI, corruption: 0.9 }, a, r, { bourseCp: 10_000, heure: 101 }).affaire);
    expect([suite("payer"), suite("se_rendre"), suite("soudoyer"), suite("refuser")]).toEqual([true, true, false, false]);
    expect(saisitLaContrebande(affaire({ peine: "fine" }), "payer", null)).toBe(false);
  });
});

describe("les fugitifs qu'on se rend entre États (V4-279)", () => {
  const ici = { cityId: "la", loi: { ...LOI, zele: 1 }, heure: 24 * 40, lieuId: "place", rend: (etat: string) => (etat === "s-a" ? "Remise des fugitifs entre A et B" : null) };
  const jours = (justice: Record<string, Affaire>) => Array.from({ length: 30 }, (_, k) => fugitifReconnu(justice, { ...ici, heure: 24 * (40 + k), seed: 5 }));

  it("banni là-bas, on y répond ici un jour ou l'autre : l'affaire change de ville", () => {
    const suites = jours({ autre: affaire({ statut: "bannie", peine: "banishment", etat: "s-a" }) });
    const pris = suites.find((x) => x !== null)!;
    expect(suites.some((x) => x === null)).toBe(true);
    expect(pris.justice).toMatchObject({ la: { statut: "posee", peine: "jail", lieuId: "place" } });
    expect(pris.justice.autre).toBeUndefined();
    expect(pris.fait).toContain("Remise des fugitifs entre A et B");
  });

  it("à l'abri chez qui n'a rien signé, sans affaire en fuite, ou sans État connu", () => {
    for (const a of [affaire({ statut: "recherchee", etat: "s-b" }), affaire({ statut: "purgee", etat: "s-a" }), affaire({ statut: "recherchee" })]) expect(jours({ autre: a }).every((x) => x === null)).toBe(true);
    expect(jours({ autre: affaire({ statut: "recherchee", etat: "s-a" }), la: affaire() }).every((x) => x === null)).toBe(true);
  });
});

describe("demandeLaLoi", () => {
  it("reconnaît la question, pas le mot", () => {
    for (const oui of ["Quelles sont les lois ici ?", "Je demande au garde ce qui est interdit", "Je me renseigne sur les lois de la ville", "Qu’est-ce qu'on risque pour un vol ?"]) expect(demandeLaLoi(oui), oui).toBe(true);
    for (const non of ["Je n'ai pas la loi pour moi", "Je me bats"]) expect(demandeLaLoi(non), non).toBe(false);
  });
});
