import { describe, expect, it } from "vitest";
import { gestesDeLaPhrase, nommesDansLOrdre } from "./gestesDEnigme";
import type { Choix, EtatDeMecanisme } from "./mecanismes";

const l = (cle: string, libelle: string) => ({ cle, libelle });
const jouer = (texte: string, etat: EtatDeMecanisme, choix: Choix, rangees: { cle: string; libelle: string }[][], sac: string[] = []) => gestesDeLaPhrase({ texte, etat, choix, rangees, sac });

describe("une phrase, un essai (V4-359)", () => {
  it("lit les noms dans l'ordre de la phrase, sans compter deux fois un nom dans un autre", () => {
    const choses = [l("a", "La crue"), l("b", "La grande crue"), l("c", "L'épidémie")];
    expect(nommesDansLOrdre("Je tire l'épidémie, puis la grande crue, puis la crue", choses)).toEqual(["c", "b", "a"]);
  });
  it("tire les leviers dans l'ordre dit, à la suite de ceux déjà tirés", () => {
    const rangees = [[l("flood", "La crue"), l("epidemic", "L'épidémie"), l("fire", "L'incendie")]];
    const choix: Choix = { of: "lever_order", levers: ["flood", "epidemic", "fire"] };
    expect(jouer("Je tire l'incendie, puis la crue", { of: "lever_order", pulled: [] }, choix, rangees)).toEqual({ of: "lever_order", pulled: ["fire", "flood"] });
    expect(jouer("Je tire l'épidémie", { of: "lever_order", pulled: ["fire", "flood"] }, choix, rangees)).toEqual({ of: "lever_order", pulled: ["fire", "flood", "epidemic"] });
    expect(jouer("Je regarde les leviers", { of: "lever_order", pulled: [] }, choix, rangees)).toBeNull();
  });
  it("ne tourne qu'une clé, et une clé du sac", () => {
    const choix: Choix = { of: "key_lock", keys: ["s-1", "s-2"] };
    expect(jouer("Je tourne la clé au nom d'Orvane", { of: "key_lock", key: null }, choix, [[l("s-1", "Orvane")]])).toEqual({ of: "key_lock", key: "s-1" });
    expect(jouer("Je tourne la clé au nom de Tarn", { of: "key_lock", key: null }, choix, [[l("s-1", "Orvane")]])).toBeNull();
  });
  it("compte les pains, en chiffres ou en lettres, pas plus qu'il n'y en a", () => {
    const choix: Choix = { of: "weight_plate", unit: 10, pieces: 12 };
    expect(jouer("Je pose quatre pains de plomb", { of: "weight_plate", weight: 0 }, choix, [])).toEqual({ of: "weight_plate", weight: 40 });
    expect(jouer("Je pose 13 pains", { of: "weight_plate", weight: 0 }, choix, [])).toBeNull();
  });
  it("tourne les roues dans l'ordre", () => {
    const rangees = [[l("sun", "Le soleil"), l("wolf", "Le loup")], [l("wolf", "Le loup"), l("sun", "Le soleil")]];
    const choix: Choix = { of: "symbol_match", wheels: [["sun", "wolf"], ["wolf", "sun"]] };
    expect(jouer("Je tourne les roues sur le loup, puis le soleil", { of: "symbol_match", wheels: [null, null] }, choix, rangees)).toEqual({ of: "symbol_match", wheels: ["wolf", "sun"] });
    expect(jouer("Je mets le loup", { of: "symbol_match", wheels: ["sun", null] }, choix, rangees)).toEqual({ of: "symbol_match", wheels: ["sun", "wolf"] });
  });
  it("allume des feux et tourne le miroir", () => {
    const rangees = [[l("harvest", "Le feu de la moisson"), l("sowing", "Le feu des semailles")], [l("wolf", "Le loup"), l("sun", "Le soleil")]];
    const choix: Choix = { of: "light_beam", sources: ["harvest", "sowing"], targets: ["wolf", "sun"] };
    expect(jouer("J'allume le feu de la moisson, puis je tourne le miroir vers le loup", { of: "light_beam", lit: [], mirror: null }, choix, rangees)).toEqual({ of: "light_beam", lit: ["harvest"], mirror: "wolf" });
  });
  it("ouvre les vannes dites, et ferme les autres", () => {
    const rangees = [[l("1", "La petite vanne"), l("2", "La moyenne vanne"), l("3", "La grande vanne")]];
    expect(jouer("J'ouvre la grande vanne et la petite vanne", { of: "water_level", open: [2] }, { of: "water_level", marks: [1, 2, 3, 4, 5, 6] }, rangees)).toEqual({ of: "water_level", open: [1, 3] });
  });
  it("entend un mot entre guillemets ou après « je dis »", () => {
    const avant: EtatDeMecanisme = { of: "password", word: null };
    expect(jouer("Je dis « Ysolde de Brac » à la porte", avant, { of: "password" }, [])).toEqual({ of: "password", word: "Ysolde de Brac" });
    expect(jouer("Je dis Ysolde.", avant, { of: "password" }, [])).toEqual({ of: "password", word: "Ysolde" });
    expect(jouer("Je pousse la porte", avant, { of: "password" }, [])).toBeNull();
  });
  it("n'offre qu'une chose du sac", () => {
    const avant: EtatDeMecanisme = { of: "offering", family: null };
    expect(jouer("Je dépose une torche", avant, { of: "offering" }, [], ["Torche", "Épée longue"])).toEqual({ of: "offering", family: "flame" });
    expect(jouer("Je dépose du pain", avant, { of: "offering" }, [], ["Torche"])).toBeNull();
  });
});
