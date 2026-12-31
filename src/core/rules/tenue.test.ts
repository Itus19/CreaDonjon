import { describe, expect, it } from "vitest";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { PHRASE_DU_GESTE } from "../../i18n/coutumesFr";
import { changerDeTenue, GESTES_DE_TENUE, gesteDeTenue, tenueDuPersonnage } from "./tenue";

const objet = (id: string, key: string, plus: Partial<InventoryItem> = {}) => ({ id, ref: { kind: "rule", key }, qty: 1, ...plus }) as InventoryItem;
const EPEE = objet("e", "longsword", { equipped: true });
const HABITS = objet("h", "clothes-travelers", { equipped: true });
const COTTE = objet("c", "chain-mail", { equipped: true });

describe("la tenue du personnage se lit sur son équipement (V4-271)", () => {
  it("par défaut il est en habits, même quand son sac n'en dit rien ; une arme cachée ne se voit pas", () => {
    expect(tenueDuPersonnage([])).toEqual({ corps: "covered", tete: "bare", armee: false });
    expect(tenueDuPersonnage([objet("h", "clothes-travelers")]).corps).toBe("covered");
    expect(tenueDuPersonnage([EPEE]).armee).toBe(true);
    expect(tenueDuPersonnage([{ ...EPEE, concealed: true }]).armee).toBe(false);
    expect(tenueDuPersonnage([objet("b", "quarterstaff", { equipped: true })]).armee).toBe(false);
    expect(tenueDuPersonnage([{ id: "x", label: "Hache de Bram", qty: 1, equipped: true } as InventoryItem]).armee).toBe(true);
  });

  it("chaque phrase de la carte se relit comme son geste ; une négation, jamais", () => {
    for (const g of GESTES_DE_TENUE) expect(gesteDeTenue(PHRASE_DU_GESTE[g])).toBe(g);
    expect(gesteDeTenue("Je ne retire pas mes vêtements.")).toBeNull();
    expect(gesteDeTenue("Je retire ma main.")).toBeNull();
    expect(gesteDeTenue("Je me découvre la tête en entrant.")).toBe("bare_head");
  });

  it("se dévêtir ôte tout ce qui couvre, se rhabiller le remet, sans perdre une ligne du sac", () => {
    const nu = changerDeTenue([EPEE, HABITS, COTTE], "undress")!;
    expect(nu.ajout).toBeUndefined();
    expect(tenueDuPersonnage(nu.items)).toEqual({ corps: "nude", tete: "bare", armee: true });
    expect(changerDeTenue(nu.items, "undress")).toBeNull();
    const remis = changerDeTenue(nu.items, "dress")!;
    expect(remis.items).toEqual([EPEE, HABITS, COTTE]);
    expect(tenueDuPersonnage(changerDeTenue([HABITS], "lighten")!.items).corps).toBe("barely");
    // Rien de noté : une ligne « Vêtements » naît, ôtée.
    const sans = changerDeTenue([], "undress")!;
    expect(sans.ajout).toMatchObject({ label: "Vêtements", equipped: false });
    expect(tenueDuPersonnage([{ id: "n", qty: 1, ...sans.ajout! } as InventoryItem]).corps).toBe("nude");
  });

  it("la tête et les armes, dans les deux sens", () => {
    const voile = changerDeTenue([EPEE], "veil")!;
    expect(voile.ajout).toEqual({ label: "Voile", equipped: true });
    const avec = [EPEE, { id: "v", qty: 1, ...voile.ajout! } as InventoryItem];
    expect(tenueDuPersonnage(avec).tete).toBe("veiled");
    expect(tenueDuPersonnage(changerDeTenue(avec, "bare_head")!.items).tete).toBe("bare");
    const range = changerDeTenue(avec, "sheathe")!;
    expect(tenueDuPersonnage(range.items).armee).toBe(false);
    expect(tenueDuPersonnage(changerDeTenue(range.items, "arm")!.items).armee).toBe(true);
    expect(changerDeTenue([], "arm")).toBeNull();
  });
});
