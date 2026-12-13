import { describe, expect, it } from "vitest";
import { desDeLaTable, nombreDeChamps, saisieDeLaTable, valeurDeChamp } from "@/lib/ui/deDeLaTable";

describe("saisieDeLaTable", () => {
  it("une touche prend un d20, d'attaque ou de sort", () => {
    expect(saisieDeLaTable({ touche: true, kind: "attack", formule: "1d8 + 3" })).toEqual({ faces: 20, nombre: 1, d20: true });
    expect(saisieDeLaTable({ touche: true, kind: "spell_attack", formule: null })?.d20).toBe(true);
  });
  it("les dégâts prennent les dés de la formule, doublés au critique", () => {
    expect(saisieDeLaTable({ touche: false, kind: "damage", formule: "2d6 + 4" })).toEqual({ faces: 6, nombre: 2, d20: false });
    expect(saisieDeLaTable({ touche: false, kind: "damage", formule: "2d6 + 4", critique: true })?.nombre).toBe(4);
    expect(saisieDeLaTable({ touche: false, kind: "heal", formule: "1d4+2" })?.faces).toBe(4);
  });
  it("rien à saisir pour un sort à sauvegarde, sans formule ou d'une forme inconnue", () => {
    expect(saisieDeLaTable({ touche: false, kind: "spell_save", formule: "8d6" })).toBeNull();
    expect(saisieDeLaTable({ touche: false, kind: "damage", formule: null })).toBeNull();
    expect(saisieDeLaTable({ touche: false, kind: "damage", formule: "1d7" })).toBeNull();
  });
});

describe("nombreDeChamps", () => {
  const d20 = { faces: 20, nombre: 1, d20: true };
  it("deux d20 avec l'avantage ou le désavantage", () => {
    expect(nombreDeChamps(d20, "normal")).toBe(1);
    expect(nombreDeChamps(d20, "advantage")).toBe(2);
    expect(nombreDeChamps(d20, "disadvantage")).toBe(2);
  });
  it("les dégâts gardent leur nombre de dés", () => {
    expect(nombreDeChamps({ faces: 8, nombre: 3, d20: false }, "advantage")).toBe(3);
  });
});

describe("valeurDeChamp", () => {
  it("vide, valide ou hors bornes", () => {
    expect(valeurDeChamp(" ", 20)).toBeNull();
    expect(valeurDeChamp("14", 20)).toBe(14);
    expect(valeurDeChamp("0", 20)).toBe("invalide");
    expect(valeurDeChamp("21", 20)).toBe("invalide");
    expect(valeurDeChamp("7", 6)).toBe("invalide");
    expect(valeurDeChamp("1,5", 20)).toBe("invalide");
  });
});

describe("desDeLaTable", () => {
  const d20 = { faces: 20, nombre: 1, d20: true };
  const degats = { faces: 6, nombre: 3, d20: false };
  it("un d20 d'attaque est exigé, deux avec l'avantage", () => {
    expect(desDeLaTable(d20, "normal", ["14"])).toEqual({ des: [{ faces: 20, value: 14 }], valide: true });
    expect(desDeLaTable(d20, "normal", [""]).valide).toBe(false);
    expect(desDeLaTable(d20, "advantage", ["14"]).valide).toBe(false);
    expect(desDeLaTable(d20, "advantage", ["14", "3"]).des).toHaveLength(2);
  });
  it("un dé de dégâts laissé vide est omis", () => {
    const r = desDeLaTable(degats, "normal", ["4", "", "6"]);
    expect(r.valide).toBe(true);
    expect(r.des).toEqual([{ faces: 6, value: 4 }, { faces: 6, value: 6 }]);
    expect(desDeLaTable(degats, "normal", ["", "", ""]).valide).toBe(false);
  });
  it("une valeur hors bornes invalide l'ensemble", () => {
    expect(desDeLaTable(degats, "normal", ["4", "9"]).valide).toBe(false);
    expect(desDeLaTable(d20, "normal", ["21"]).valide).toBe(false);
  });
});
