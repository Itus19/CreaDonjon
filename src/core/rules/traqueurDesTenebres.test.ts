import { describe, expect, it } from "vitest";
import { canSee, type Perceiver } from "./perception";
import { autourDeLaCible, autresEnVueDeQuiReagit, autresPresDeLaCible, type LigneDuCoup } from "./autreCibleDuCoup";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { limitAllows, limiteDuJet, limitKey, recordUse, EMPTY_TURN_USAGE } from "./rollWindow";

/** V4-197 (Traqueur des ténèbres) — données inventées : une salle dans le noir, un rôdeur, deux gardes. */
const noir = { ambient: "dark" as const, sources: [], planned: true };
const rodeur = (seCache: boolean): Perceiver => ({ id: "rodeur", pos: { x: 10, y: 5 }, conditions: [], senses: { darkvision: 18 }, ...(seCache ? { hidesFromDarkvision: true } : {}) });
const garde = (senses: Perceiver["senses"]): Perceiver => ({ id: "garde", pos: { x: 4, y: 5 }, conditions: [], senses });

describe("V4-197 — Vision ombreuse : invisible pour qui compte sur sa vision dans le noir", () => {
  it("dans le noir, un garde à vision dans le noir ne voit pas le rôdeur", () => {
    expect(canSee(garde({ darkvision: 18 }), rodeur(true), noir)).toBe("unseen");
    // Sans l'aptitude, il le voit voilé.
    expect(canSee(garde({ darkvision: 18 }), rodeur(false), noir)).toBe("obscured");
  });
  it("la perception aveugle et la vision véritable ne comptent pas sur la vision dans le noir", () => {
    expect(canSee(garde({ darkvision: 18, blindsight: 9 }), rodeur(true), noir)).toBe("clear");
    expect(canSee(garde({ truesight: 36 }), rodeur(true), noir)).toBe("clear");
  });
  it("sous une lumière faible, l'aptitude ne fait rien", () => {
    expect(canSee(garde({ darkvision: 18 }), rodeur(true), { ...noir, ambient: "dim" })).toBe("clear");
  });
});

const ligne = (id: string, x: number, pv = 10): LigneDuCoup => ({ id, nom: id, ca: 12, pv, pvMax: 10, pos: { x, y: 5 }, allie: false });

describe("V4-197 — Terreur collective : la cible et chaque créature autour d'elle", () => {
  it("garde les créatures à 3 m de la cible, sans l'auteur ni les tombées", () => {
    const lignes = [ligne("cible", 5), ligne("voisin", 7), ligne("loin", 12), ligne("tombe", 6, 0), { ...ligne("rodeur", 4), allie: true }];
    expect(autourDeLaCible(lignes, { cible: "cible", auteur: "rodeur", rayonM: 3 })).toEqual(["voisin"]);
  });
  it("sans plan, personne d'autre (le MJ tranche)", () => {
    const lignes = [{ ...ligne("cible", 5), pos: null }, { ...ligne("voisin", 7), pos: null }];
    expect(autourDeLaCible(lignes, { cible: "cible", auteur: null, rayonM: 3 })).toEqual([]);
  });
});

describe("V4-197 — une suite autour de la cible se valide sur les dégâts", () => {
  it("`follow_up_other.around_m` sur un jet de dégâts, avec sa suite", () => {
    const a = {
      id: "terreur",
      label: { fr: "Terreur", en: "Mass Fear" },
      cost: { action: "none", resources: [] },
      targets: { kind: "self" },
      effects: [],
      variants: null,
      trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", weapon_only: true },
      follow_up: "terreur-js",
      follow_up_other: { around_m: 3 },
    };
    const suite = { id: "terreur-js", label: { fr: "Terreur : JS", en: "Mass Fear: save" }, cost: { action: "none", resources: [] }, targets: { kind: "creature" }, effects: [], variants: null };
    const r = zActivationBlockData.safeParse({ activations: [a, suite] });
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
});

describe("V4-197 — Frappes effroyables : une fois par tour pour une même cible", () => {
  it("la clé suit la cible : une autre cible reste permise ce tour", () => {
    const cle = limitKey("vagabond-feerique-frappes-effroyables", "frappes-effroyables");
    const a = limiteDuJet(cle, { per_target: true }, "gobelin");
    const usage = recordUse(EMPTY_TURN_USAGE, { key: a, reaction: false, stamp: "1:0" });
    expect(limitAllows(usage, a, "turn", "1:0")).toBe(false);
    expect(limitAllows(usage, limiteDuJet(cle, { per_target: true }, "orque"), "turn", "1:0")).toBe(true);
    expect(limiteDuJet(cle, {}, "orque")).toBe(cle);
  });
});

describe("V4-197 — Fascination détournée : une autre créature à 36 m de qui réagit", () => {
  it("ni qui réagit, ni qui a réussi ; les adversaires d'abord, les plus proches d'abord", () => {
    const lignes = [{ ...ligne("rodeur", 0), allie: true }, { ...ligne("ami", 2), allie: true }, ligne("loin", 30), ligne("pres", 10), ligne("hors", 40), ligne("charme", 5)];
    expect(autresEnVueDeQuiReagit(lignes, { qui: "rodeur", exclus: ["charme"], rayonM: 36 }).map((l) => l.id)).toEqual(["pres", "loin", "ami"]);
  });
  it("valide sur une sauvegarde réussie", () => {
    const a = {
      id: "fascination",
      label: { fr: "Fascination", en: "Beguiling Twist" },
      cost: { action: "reaction", resources: [] },
      targets: { kind: "self" },
      effects: [],
      variants: null,
      trigger: { on: "roll", roll: "save", subject: "any", when: "succeeded", against_conditions: ["charmed", "frightened"], range: { value: 36, unit: "m" } },
      follow_up: "fascination-js",
      follow_up_other: { seen_within_m: 36 },
    };
    const suite = { id: "fascination-js", label: { fr: "JS", en: "Save" }, cost: { action: "none", resources: [] }, targets: { kind: "creature" }, effects: [], variants: null };
    const r = zActivationBlockData.safeParse({ activations: [a, suite] });
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
});

describe("V4-197 — Frappe soudaine : une autre créature à 1,50 m de la cible", () => {
  it("les voisines de la cible, sans l'auteur, celles de son camp d'abord", () => {
    const lignes = [ligne("cible", 5), { ...ligne("ami", 6), allie: true }, ligne("voisin", 6), ligne("loin", 9), { ...ligne("rodeur", 4), allie: true }];
    expect(autresPresDeLaCible(lignes, { cible: "cible", auteur: "rodeur", rayonM: 1.5 }).map((l) => l.id)).toEqual(["voisin", "ami"]);
  });
  it("une attaque en suite n'a pas besoin d'activation de suite", () => {
    const a = { id: "soudaine", label: { fr: "Frappe soudaine", en: "Sudden Strike" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", weapon_only: true }, follow_up_other: { attack_within_m: 1.5 } };
    const r = zActivationBlockData.safeParse({ activations: [a] });
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
});
