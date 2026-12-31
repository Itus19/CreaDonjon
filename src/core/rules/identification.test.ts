import { describe, expect, it } from "vitest";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import {
  aReconnaitre,
  recetteConnue,
  gesteDIdentificationDansLaPhrase,
  ligneNommeeDansLaPhrase,
  apparence,
  identifier,
  inventaireVuParLeJoueur,
  ligneVueParLeJoueur,
  recuInconnu,
  remettreLesSecrets,
  objetsAEtudier,
  gardeLesInconnus,
  lireSecret,
  reunirLeSecret,
  separerLeSecret,
  type NatureDeLObjet,
} from "./identification";

const epee: InventoryItem = { id: "i1", qty: 1, ref: { kind: "rule", key: "longsword" }, magic: { kind: "rule", key: "weapon-1" }, identified: false };
const potion: InventoryItem = { id: "i2", qty: 1, ref: { kind: "rule", key: "potion-of-healing" }, identified: false };
const corde: InventoryItem = { id: "i3", qty: 1, ref: { kind: "rule", key: "rope-hempen" } };
const parchemin: InventoryItem = { id: "i4", qty: 1, ref: { kind: "rule", key: "spell-scroll" }, spell: { kind: "rule", key: "fireball" }, identified: false };

const natures = new Map<string, NatureDeLObjet>([
  ["weapon-1", { cle: "weapon-1", nom: "Arme +1", categorie: "Weapons" }],
  ["potion-of-healing", { cle: "potion-of-healing", nom: "Potion de soins", categorie: "Potions" }],
  ["spell-scroll", { cle: "spell-scroll", nom: "Parchemin de sort", categorie: "Wondrous Items" }],
  ["armor-of-vulnerability", { cle: "armor-of-vulnerability", nom: "Armure de vulnérabilité", categorie: "Armor" }],
]);

const sac = (items: InventoryItem[]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

describe("ce que voit la personne qui joue", () => {
  it("une arme magique non identifiée garde le nom de son arme de base, sans la fiche magique", () => {
    const vue = ligneVueParLeJoueur(epee, natures);
    expect(vue).toEqual({ id: "i1", qty: 1, ref: { kind: "rule", key: "longsword" }, identified: false });
    expect(JSON.stringify(vue)).not.toContain("weapon-1");
  });

  it("une potion non identifiée devient « Fiole au contenu inconnu », sans sa clé", () => {
    const vue = ligneVueParLeJoueur(potion, natures);
    expect(vue).toEqual({ id: "i2", qty: 1, label: "Fiole au contenu inconnu", identified: false });
    expect(JSON.stringify(vue)).not.toContain("potion-of-healing");
  });

  it("un parchemin non identifié ne dit pas son sort", () => {
    expect(JSON.stringify(ligneVueParLeJoueur(parchemin, natures))).not.toContain("fireball");
  });

  it("un objet connu passe tel quel ; le sac entier aussi", () => {
    expect(ligneVueParLeJoueur(corde, natures)).toBe(corde);
    const vu = inventaireVuParLeJoueur(sac([epee, potion, corde]), natures);
    expect(JSON.stringify(vu)).not.toMatch(/weapon-1|potion-of-healing/);
    expect(vu.items[2]).toBe(corde);
  });

  it("une catégorie inconnue prend l'apparence par défaut", () => {
    expect(apparence(undefined)).toBe("Objet étrange");
    expect(apparence("Rings")).toBe("Anneau");
  });
});

describe("une écriture du sac par le navigateur ne perd pas le secret", () => {
  it("la ligne déguisée renvoyée reprend sa fiche magique, et reste non identifiée", () => {
    const avant = sac([epee, potion]);
    const vu = inventaireVuParLeJoueur(avant, natures);
    const renvoye = { ...vu, items: vu.items.map((i) => (i.id === "i1" ? { ...i, equipped: true, identified: true } : i)) };
    const ecrit = remettreLesSecrets(avant, renvoye);
    expect(ecrit.items[0]).toEqual({ ...epee, equipped: true });
    expect(ecrit.items[1]).toEqual(potion);
  });

  it("le moteur, qui écrit la vraie ligne, peut l'identifier", () => {
    const avant = sac([epee]);
    const { identified, ...connue } = epee;
    void identified;
    expect(remettreLesSecrets(avant, sac([connue])).items[0]).toEqual(connue);
  });

  it("une ligne retirée par la joueuse reste retirée ; une ligne neuve passe", () => {
    const avant = sac([epee, potion]);
    const ecrit = remettreLesSecrets(avant, sac([corde]));
    expect(ecrit.items).toEqual([corde]);
  });
});

describe("identifier", () => {
  it("un Repos court au contact apprend les propriétés", () => {
    const r = identifier(epee, "short_rest", natures);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.item.identified).toBeUndefined();
    expect(r.item.magic).toEqual({ kind: "rule", key: "weapon-1" });
    expect(r.fait).toContain("Arme +1");
  });

  it("goûter ne vaut que pour une potion", () => {
    expect(identifier(epee, "taste", natures)).toEqual({ ok: false, raison: "pas_une_potion" });
    const r = identifier(potion, "taste", natures);
    expect(r.ok && r.fait).toContain("Potion de soins");
  });

  it("un objet déjà connu ne s'identifie pas deux fois", () => {
    expect(identifier(corde, "identify", natures)).toEqual({ ok: false, raison: "deja_connu" });
  });

  it("identifier un objet maudit ne montre pas la malédiction", () => {
    const bouclier: InventoryItem = { id: "i9", qty: 1, ref: { kind: "rule", key: "shield-of-missile-attraction" }, identified: false };
    const avecBouclier = new Map(natures).set("shield-of-missile-attraction", { cle: "shield-of-missile-attraction", nom: "Bouclier d'attraction des projectiles", categorie: "Armor" });
    for (const moyen of ["short_rest", "identify"] as const) {
      const r = identifier(bouclier, moyen, avecBouclier);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.malediction).toBe(false);
      expect(r.item.curse_known).toBeUndefined();
      expect(r.fait).not.toMatch(/malédiction/i);
    }
  });

  it("le sort Identification révèle la malédiction de l'Armure de vulnérabilité, pas le repos court", () => {
    const armure: InventoryItem = { id: "i8", qty: 1, ref: { kind: "rule", key: "armor-of-vulnerability" }, identified: false };
    const sort = identifier(armure, "identify", natures);
    expect(sort.ok && sort.malediction).toBe(true);
    expect(sort.ok && sort.item.curse_known).toBe(true);
    const repos = identifier(armure, "short_rest", natures);
    expect(repos.ok && repos.malediction).toBe(false);
  });

  it("les objets à étudier sont les non identifiés", () => {
    expect(objetsAEtudier(sac([epee, corde, potion]))).toEqual(["i1", "i2"]);
  });
});

describe("un objet magique reçu d'un autre arrive inconnu", () => {
  it("magique : non identifié ; ordinaire : inchangé", () => {
    const recue: InventoryItem = { id: "x", qty: 1, ref: { kind: "rule", key: "potion-of-healing" } };
    expect(recuInconnu(recue, natures).identified).toBe(false);
    expect(recuInconnu(corde, natures)).toBe(corde);
  });
});

describe("la phrase du tour solo", () => {
  it("dit étudier ou goûter", () => {
    expect(gesteDIdentificationDansLaPhrase("Je goûte une gorgée de la fiole")).toBe("taste");
    expect(gesteDIdentificationDansLaPhrase("Pendant le repos, j'étudie l'épée")).toBe("short_rest");
    expect(gesteDIdentificationDansLaPhrase("Je me repose une heure")).toBeNull();
  });

  it("nomme une ligne par son nom visible", () => {
    const lignes = [{ id: "i1", nom: "Épée longue" }, { id: "i2", nom: "Fiole au contenu inconnu" }];
    expect(ligneNommeeDansLaPhrase("je goûte la fiole", lignes)).toBe("i2");
    expect(ligneNommeeDansLaPhrase("j'étudie l'epee longue", lignes)).toBe("i1");
    expect(ligneNommeeDansLaPhrase("j'étudie", lignes)).toBeNull();
  });
});

describe("le secret rangé à part (réservé au MJ)", () => {
  it("le MJ coche « inconnu » : la ligne écrite n'a que l'apparence, le secret garde l'identité", () => {
    const { ligne, secret } = separerLeSecret(potion, natures);
    expect(ligne).toEqual({ id: "i2", qty: 1, label: "Fiole au contenu inconnu", identified: false });
    expect(JSON.stringify(ligne)).not.toContain("potion-of-healing");
    expect(secret).toEqual({ ref: { kind: "rule", key: "potion-of-healing" } });
  });

  it("une arme magique : la base reste, la fiche magique part dans le secret", () => {
    const { ligne, secret } = separerLeSecret(epee, natures);
    expect(ligne).toEqual({ id: "i1", qty: 1, ref: { kind: "rule", key: "longsword" }, identified: false });
    expect(secret).toEqual({ ref: { kind: "rule", key: "longsword" }, magic: { kind: "rule", key: "weapon-1" } });
  });

  it("une ligne déjà déguisée ou connue n'a rien à ranger", () => {
    expect(separerLeSecret(ligneVueParLeJoueur(potion, natures), natures).secret).toBeNull();
    expect(separerLeSecret(corde, natures).secret).toBeNull();
  });

  it("le MJ voit la ligne réunie, toujours inconnue ; le secret se relit", () => {
    const { ligne, secret } = separerLeSecret(parchemin, natures);
    const relu = lireSecret(JSON.parse(JSON.stringify(secret)));
    expect(relu).not.toBeNull();
    expect(reunirLeSecret(ligne, relu!)).toEqual(parchemin);
    expect(lireSecret({ ref: 1, autre: true })).toBeNull();
  });
});

describe("une joueuse ne se lie pas à un objet inconnu par l'écriture du sac", () => {
  it("la case « harmonisé » ou « équipé » d'une ligne inconnue reste comme avant ; la quantité suit", () => {
    const vue = ligneVueParLeJoueur(epee, natures);
    const apres = gardeLesInconnus(sac([vue]), sac([{ ...vue, qty: 2, equipped: true, attuned: true }]));
    expect(apres.items[0]).toEqual({ ...vue, qty: 2 });
  });
});

describe("un objet assemblé inconnu (V4-404)", () => {
  const made = { material: "steel", craft: "fine" as const, props: [{ key: "strike_fire", set: { tier: 2 } }, { key: "precision", set: { tier: 1 }, known: true as const }], flaws: [{ key: "noisy" }], origin: "town:7@800", seed: 42, name: "Marn" };
  const ligne: InventoryItem = { id: "a", qty: 1, ref: { kind: "rule", key: "longsword" }, made, identified: false };

  it("ne dit que sa matière, sa facture et ce qu'on y a reconnu", () => {
    const vue = ligneVueParLeJoueur(ligne, new Map());
    expect(vue.made).toEqual({ material: "steel", craft: "fine", props: [{ key: "precision", set: { tier: 1 }, known: true }], read: false, seed: 0 });
    expect(JSON.stringify(vue)).not.toMatch(/fire|noisy|Marn|town|42/);
  });

  it("range sa recette à part, et la retrouve reconnue une fois révélé", () => {
    const { ligne: vue, secret } = separerLeSecret(ligne, new Map());
    expect(aReconnaitre(vue.made)).toBe(false);
    expect(lireSecret(JSON.parse(JSON.stringify(secret)))).toEqual(secret);
    expect(secret!.made!.props!.every((p) => p.known)).toBe(true);
    expect(separerLeSecret(vue, new Map()).secret).toBeNull();
    // Le navigateur renvoie la ligne qu'il a vue : la vraie recette revient.
    const sac = (i: InventoryItem) => ({ __v: 1 as const, items: [i], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
    expect(remettreLesSecrets(sac(ligne), sac({ ...vue, equipped: true })).items[0]).toEqual({ ...ligne, equipped: true });
    // V4-407 : on le porte sans le connaître ; et le moteur, qui en connaît la graine, écrit ce qu'on vient d'y reconnaître.
    expect(gardeLesInconnus(sac(ligne), sac({ ...ligne, equipped: true })).items[0]!.equipped).toBe(true);
    const appris = { ...ligne, made: { ...made, flaws: [{ key: "noisy", known: true as const }] } };
    expect(remettreLesSecrets(sac(ligne), sac(appris)).items[0]).toEqual(appris);
  });

  it("identifié mais pas lu, il garde son inscription quand le navigateur renvoie le sac", () => {
    const lu = { id: "a", qty: 1, ref: { kind: "rule" as const, key: "longsword" }, made: { ...recetteConnue(made), read: undefined } } as InventoryItem;
    const sac = (i: InventoryItem) => ({ __v: 1 as const, items: [i], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
    const vue = ligneVueParLeJoueur(lu, new Map());
    expect(JSON.stringify(vue)).not.toMatch(/Marn|town|42/);
    expect(remettreLesSecrets(sac(lu), sac({ ...vue, qty: 2 })).items[0]).toEqual({ ...lu, qty: 2 });
  });

  it("s'étudie, ne se goûte pas, et entre inconnu dans un sac", () => {
    const r = identifier(ligne, "short_rest", new Map());
    expect(r.ok && r.item.identified === undefined && !aReconnaitre(r.item.made)).toBe(true);
    expect(identifier(ligne, "taste", new Map())).toEqual({ ok: false, raison: "pas_une_potion" });
    const { identified, ...neuve } = ligne;
    void identified;
    expect(recuInconnu(neuve as InventoryItem, new Map()).identified).toBe(false);
    expect(recuInconnu({ ...neuve, made: recetteConnue(made) } as InventoryItem, new Map()).identified).toBeUndefined();
  });
});
