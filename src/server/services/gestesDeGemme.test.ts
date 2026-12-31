import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { ligneDeGemme } from "@/src/core/butin/gemmes";

const de = { valeur: 0 };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de.valeur } }));
vi.mock("@/src/server/services/characterActions", () => ({ itemLabel: () => "Épée longue d'acier" }));
const { gemmesDeLAtelier, gesteDeLaPhrase, jouerUnGesteDeGemme } = await import("./gestesDeGemme");

const epee: InventoryItem = { id: "e", qty: 1, ref: { kind: "rule", key: "longsword" }, made: { material: "steel", craft: "fine", traits: ["socketed"], seed: 1 } };
const sac = (...items: InventoryItem[]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
const joaillier = { outilsPossedes: ["jewelers-tools"], niveauDeMetier: () => 8 };
const sansOutil = { outilsPossedes: [], niveauDeMetier: () => 8 };
const jouer = (inventaire: InventoryBlockData, phrase: string, perso = joaillier as typeof joaillier | typeof sansOutil, chezUnJoaillier = false) => {
  const geste = gesteDeLaPhrase(phrase, inventaire, {});
  if (!geste) return null;
  return jouerUnGesteDeGemme({ inventaire, geste, perso, joaillier: chezUnJoaillier, noms: {} });
};
beforeEach(() => { de.valeur = 0; });

describe("les gestes de gemme", () => {
  const brute = sac(epee, ligneDeGemme("g", { kind: "pearl", cut: "rough" }));
  it("une journée de taille : le dé et le métier disent la pierre, et un mauvais dé la fêle", () => {
    de.valeur = 14;
    const belle = jouer(brute, "Je taille la perle");
    expect(belle).toMatchObject({ minutes: 480, fait: expect.stringContaining("perle de taille fine") });
    de.valeur = 0;
    const ratee = jouer(brute, "Je taille la perle");
    expect(ratee).toMatchObject({ fait: expect.stringContaining("se fêle"), inventaire: { items: [{ id: "e" }, { label: "Perle fêlée" }] } });
  });
  it("sans outils : pas de taille ; un joaillier prête son établi pour sertir", () => {
    expect(jouer(brute, "Je taille la perle", sansOutil, true)).toMatchObject({ refus: expect.stringContaining("outils de joaillier") });
    const taillee = sac(epee, ligneDeGemme("g", { kind: "pearl", cut: "cut" }));
    expect(jouer(taillee, "Je sertis la perle dans l'épée longue", sansOutil)).toMatchObject({ refus: expect.stringContaining("joaillier") });
    const serti = jouer(taillee, "Je sertis la perle dans l'épée longue", sansOutil, true);
    expect(serti).toMatchObject({ minutes: 60, inventaire: { items: [{ id: "e", made: { gem: { kind: "pearl" } } }] } });
    if (!serti || "refus" in serti) return;
    expect(jouer(serti.inventaire, "Je retire la gemme de l'épée longue")).toMatchObject({ inventaire: { items: [{ id: "e", made: epee.made }, { label: "Perle taillée" }] } });
  });
  it("un sac sans gemme ne lit rien, et l'Atelier ne montre que ce qu'il y a", () => {
    expect(gesteDeLaPhrase("Je taille la perle", sac(epee), {})).toBeNull();
    expect(gemmesDeLAtelier({ inventaire: sac(epee), perso: joaillier, joaillier: false, noms: {} })).toBeNull();
    const vue = gemmesDeLAtelier({ inventaire: sac(epee, ligneDeGemme("r", { kind: "ruby", cut: "rough" }), ligneDeGemme("p", { kind: "pearl", cut: "cut", prop: { key: "bulwark" } })), perso: joaillier, joaillier: false, noms: {} })!;
    expect(vue.pierres[0]!.taille!.refus).toMatch(/métier/);
    expect(vue.pierres[1]!.chatons).toEqual([expect.objectContaining({ itemId: "e", refus: expect.stringContaining("n'agit pas") })]);
    // Chaque phrase de bouton se relit comme son geste.
    expect(gesteDeLaPhrase(vue.pierres[1]!.chatons[0]!.phrase, sac(epee, ligneDeGemme("p", { kind: "pearl", cut: "cut" })), {})).toEqual({ kind: "sertir", gemId: "p", itemId: "e" });
  });
});
