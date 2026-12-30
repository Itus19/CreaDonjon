import { describe, expect, it } from "vitest";
import {
  cleDeFait, COUT_DES_DEMANDES, demander, fraicheurDUneNouvelle, fraicheurDUnSecret, groupesDe, lApprend, noterLaDepense, noterLaVente, PLAFOND_PAR_PERSONNE, REGISTRE_VIDE, renomAupresDe, retenirLaRecette, vendre, zRegistreDuSavoir,
  type Acheteur, type FaitSu, type Groupe,
} from "./savoirVendu";

const garde: Groupe = { cle: "garde:v", genre: "garde", nom: "la garde" };
const bande: Groupe = { cle: "bande:v", genre: "bande", nom: "le milieu" };
const temple: Groupe = { cle: "temple:v", genre: "temple", nom: "le temple" };
const personne = (id: string, groupes: Groupe[] = [], plus: Partial<Acheteur> = {}): Acheteur => ({ id, groupes, siens: new Set(), rivaux: new Set(), ...plus });
const fait = (plus: Partial<FaitSu> = {}): FaitSu => ({ cle: "fact-secret-1", sorte: "secret", libelle: "Le secret d'Odon", sur: { id: "odon", nom: "Odon" }, victimes: [], fraicheur: 1, ...plus });

describe("vendre ce qu'on sait (V4-275)", () => {
  it("un secret percé se vend au groupe qui le cherche : la bourse monte, et le registre retient que le groupe le sait", () => {
    const vente = vendre(fait(), personne("bram", [bande]), REGISTRE_VIDE);
    expect(vente).toEqual({ issue: "achete", groupe: bande, cp: 1000, renom: 0 });
    const r = noterLaVente(REGISTRE_VIDE, { fait: "fact-secret-1", groupe: bande.cle, heure: 10, renom: 0 });
    // Le même groupe, par une autre personne : plus rien.
    expect(vendre(fait(), personne("lise", [bande]), r)).toEqual({ issue: "deja" });
  });

  it("la garde paie en renom, qui se recalcule depuis le registre", () => {
    const affaire = fait({ cle: "fact-affaire-7", sorte: "affaire" });
    const vente = vendre(affaire, personne("garde1", [garde]), REGISTRE_VIDE);
    expect(vente).toMatchObject({ issue: "achete", cp: 0, renom: 3 });
    const r = noterLaVente(REGISTRE_VIDE, { fait: affaire.cle, groupe: garde.cle, heure: 0, renom: 3 });
    expect(renomAupresDe(garde, { id: "garde2" }, r, [])).toBe(3);
    expect(renomAupresDe(temple, { id: "p" }, r, [])).toBe(0);
  });

  it("la victime et sa maison ne paient qu'une fois, et plus cher qu'une bande", () => {
    const f = fait({ victimes: ["mabelle"] });
    const mabelle = vendre(f, personne("mabelle"), REGISTRE_VIDE);
    expect(mabelle).toMatchObject({ issue: "achete", cp: 1500 });
    const r = noterLaVente(REGISTRE_VIDE, { fait: f.cle, groupe: "maison:mabelle", heure: 0, renom: 0 });
    expect(vendre(f, personne("frere", [], { siens: new Set(["mabelle"]) }), r)).toEqual({ issue: "deja" });
  });

  it("un rival achète, une personne sans raison n'achète pas, les siens la protègent", () => {
    expect(vendre(fait(), personne("x", [], { rivaux: new Set(["odon"]) }), REGISTRE_VIDE)).toMatchObject({ issue: "achete", cp: 1500 });
    expect(vendre(fait(), personne("x"), REGISTRE_VIDE)).toEqual({ issue: "indifferent" });
    expect(vendre(fait(), personne("x", [bande], { siens: new Set(["odon"]) }), REGISTRE_VIDE)).toEqual({ issue: "protege" });
    expect(vendre(fait(), personne("odon", [bande]), REGISTRE_VIDE)).toEqual({ issue: "protege" });
  });

  it("le prix baisse avec l'âge du fait et avec chaque groupe qui le sait déjà, jusqu'à ne plus rien valoir", () => {
    const r = noterLaVente(REGISTRE_VIDE, { fait: "fact-secret-1", groupe: "rival:z", heure: 0, renom: 0 });
    expect(vendre(fait(), personne("b", [bande]), r)).toMatchObject({ cp: 600 });
    expect(vendre(fait({ fraicheur: 0.5 }), personne("b", [bande]), REGISTRE_VIDE)).toMatchObject({ cp: 500 });
    expect(vendre(fait({ fraicheur: 0.1 }), personne("b", [bande]), REGISTRE_VIDE)).toEqual({ issue: "indifferent" });
    expect(fraicheurDUnSecret(24 * 91)).toBeCloseTo(0.5);
    expect([fraicheurDUneNouvelle(null), fraicheurDUneNouvelle(36), fraicheurDUneNouvelle(-3)]).toEqual([1, 0.5, 0]);
  });

  it("une alerte vaut plus à la garde, une école paie mieux un récit tranché", () => {
    const n = fait({ cle: "fact-nouvelle-2", sorte: "nouvelle", sur: null });
    expect(vendre(n, personne("g", [garde]), REGISTRE_VIDE)).toMatchObject({ renom: 1 });
    expect(vendre({ ...n, utile: true }, personne("g", [garde]), REGISTRE_VIDE)).toMatchObject({ renom: 2 });
    const ecole: Groupe = { cle: "institution:school:v", genre: "institution", nom: "École", institution: "school" };
    expect(vendre(fait({ sorte: "recit", sur: null }), personne("e", [ecole]), REGISTRE_VIDE)).toMatchObject({ renom: 3 });
  });

  it("la personne vendue l'apprend ou non, toujours pareil pour la même vente, et plus souvent par la garde que par le temple", () => {
    const parGroupe = (g: Groupe) => Array.from({ length: 400 }, (_, i) => lApprend({ graine: i, fait: "fact-secret-1", groupe: g })).filter(Boolean).length / 400;
    expect(lApprend({ graine: 5, fait: "fact-secret-1", groupe: garde })).toBe(lApprend({ graine: 5, fait: "fact-secret-1", groupe: garde }));
    expect(parGroupe(garde)).toBeGreaterThan(0.6);
    expect(parGroupe(garde)).toBeLessThan(0.8);
    expect(parGroupe(temple)).toBeLessThan(0.4);
  });

  it("la clé d'un fait tient dans ce que la scène garde", () => {
    expect(cleDeFait("secret", "0d000000-0000-4000-8000-000000000001")).toBe("fact-secret-0d000000-0000-4000-8000-000000000001");
    expect(cleDeFait("nouvelle", `ev-${"x".repeat(110)}`).length).toBeLessThan(40);
  });
});

describe("dépenser son renom (V4-275)", () => {
  const maitre = { id: "maitre" };
  const avec = (renom: number) => noterLaVente(REGISTRE_VIDE, { fait: "fact-recit-1", groupe: temple.cle, heure: 0, renom });
  const veut = (quoi: "recette" | "secret" | "adresse", registre: typeof REGISTRE_VIDE, qui = maitre, disponible = true) => demander({ quoi, groupe: temple, personne: qui, registre, actes: [], disponible });

  it("avec du renom, une recette ; sans renom, non", () => {
    expect(veut("recette", avec(2))).toEqual({ issue: "sans_renom" });
    expect(veut("recette", avec(3))).toEqual({ issue: "accorde", cout: 3 });
    expect(veut("recette", avec(3), maitre, false)).toEqual({ issue: "rien" });
  });

  it("le renom dépensé ne sert plus, et une même personne n'accorde pas tout", () => {
    const r = noterLaDepense(avec(10), { personne: "maitre", groupe: temple.cle, quoi: "recette", cout: COUT_DES_DEMANDES.recette, heure: 1 });
    expect(renomAupresDe(temple, maitre, r, [])).toBe(7);
    expect(veut("recette", r)).toEqual({ issue: "plafond" });
    expect(veut("secret", r)).toEqual({ issue: "accorde", cout: 2 });
    expect(PLAFOND_PAR_PERSONNE).toBe(5);
    expect(veut("recette", r, { id: "autre" })).toEqual({ issue: "accorde", cout: 3 });
  });

  it("les actes envers le groupe ou sous les yeux de la personne comptent, en bien comme en mal, jamais sous zéro", () => {
    const acte = { kind: "sauvetage" as const, victimId: "x", factionId: "f1", witnessIds: [] as string[], isTrue: true };
    const faction: Groupe = { cle: "faction:f1", genre: "faction", nom: "Les Lames" };
    expect(renomAupresDe(faction, maitre, REGISTRE_VIDE, [acte])).toBe(3);
    expect(renomAupresDe(faction, maitre, REGISTRE_VIDE, [{ ...acte, isTrue: false }])).toBe(0);
    expect(renomAupresDe(temple, maitre, REGISTRE_VIDE, [{ ...acte, witnessIds: ["maitre"] }])).toBe(3);
    expect(renomAupresDe(temple, maitre, REGISTRE_VIDE, [{ ...acte, kind: "meurtre", witnessIds: ["maitre"] }])).toBe(0);
  });

  it("le registre se relit, et une recette ne s'écrit qu'une fois", () => {
    const r = retenirLaRecette(retenirLaRecette(avec(3), "potion-of-climbing"), "potion-of-climbing");
    expect(r.recettes).toEqual(["potion-of-climbing"]);
    expect(zRegistreDuSavoir.parse(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(zRegistreDuSavoir.parse({})).toEqual(REGISTRE_VIDE);
  });
});

describe("les groupes d'une personne", () => {
  it("ses factions, son institution, puis son métier dans cette ville", () => {
    expect(groupesDe({ archetype: "garde", ville: "v", factions: [{ id: "f1", nom: "Les Lames" }], institution: { cle: "military_order", nom: "Ordre militaire" } }).map((g) => g.cle)).toEqual(["faction:f1", "institution:military_order:v", "garde:v"]);
    expect(groupesDe({ archetype: "enfant", ville: "v", factions: [], institution: null })).toEqual([]);
  });
});
