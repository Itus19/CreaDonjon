import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { etatDObjet, jouerSurLaMagieDuLieu, SORTS_D_ILLUSION, SORTS_SUR_OBJET, type GesteDeMagieDuLieu } from "./magieDuLieu";
import { cleDObjet } from "./objetDuMonde";
import { DEFAULT_WORLD_MAGIC_BLOCK_DATA, zWorldMagicBlockData, type WorldMagicBlockData } from "../schemas/blocks/worldMagic";

const LIEU = "crypte";
const jouer = (d: WorldMagicBlockData, g: GesteDeMagieDuLieu) => {
  const r = jouerSurLaMagieDuLieu(d, LIEU, g);
  if ("erreur" in r) throw new Error(r.erreur);
  return r;
};

describe("V4-196 — le bloc « Magie du lieu » à la table", () => {
  it("les sorts sur un objet reprennent les charges du SRD saisies", () => {
    const sorts = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload: { effects: Record<string, unknown>[] } }>;
    for (const [cle, s] of Object.entries(SORTS_SUR_OBJET)) {
      const { action: _a, who: _w, ...effet } = sorts[cle]!.payload.effects[0]!;
      expect(effet, cle).toEqual(s.effet);
    }
    for (const [cle, s] of Object.entries(SORTS_D_ILLUSION)) {
      const e = sorts[cle]!.payload.effects[0]!;
      expect([e.sense, e.size_m, e.see_through === true], cle).toEqual([s.sens, s.tailleM, s.transparente]);
    }
  });

  it("Verrou magique sur la porte du caveau : on ne l'ouvre pas sans magie ; Déblocage le réprime jusqu'au « Rétablir » du MJ", () => {
    let d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "objet_poser", nom: "Porte du caveau", piece: "Caveau", fermetures: [] }).data;
    const cle = cleDObjet(d.objets[0]!);
    const v = jouer(d, { kind: "objet_sort", cle, sort: "arcane-lock", lanceurId: "mabelle", lanceurNom: "Mabelle" });
    expect(v.fait).toContain("verrouillé par magie");
    d = v.data;
    expect(etatDObjet(d.objets[0]!).texte).toBe("Verrou magique");
    expect(jouerSurLaMagieDuLieu(d, LIEU, { kind: "objet_etat", cle, etat: "ouvrir" })).toHaveProperty("erreur");
    d = jouer(d, { kind: "objet_sort", cle, sort: "knock", lanceurId: "brann", lanceurNom: "Brann" }).data;
    expect(etatDObjet(d.objets[0]!).texte).toBe("Verrou magique réprimé");
    d = jouer(d, { kind: "objet_etat", cle, etat: "ouvrir" }).data;
    d = jouer(d, { kind: "objet_etat", cle, etat: "retablir" }).data;
    expect(etatDObjet(d.objets[0]!).texte).toBe("Verrou magique");
    expect(zWorldMagicBlockData.safeParse(d).success).toBe(true);
  });

  it("une grille fermée s'ouvre par Déblocage ; brisée, Réparation la répare", () => {
    let d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "objet_poser", nom: "grille", piece: null, fermetures: ["lock"] }).data;
    const cle = cleDObjet(d.objets[0]!);
    const r = jouer(d, { kind: "objet_sort", cle, sort: "knock", lanceurId: "brann", lanceurNom: "Brann" });
    expect(r.fait).toContain("90 m");
    expect(etatDObjet(r.data.objets[0]!).texte).toBe("ouvert");
    d = jouer(r.data, { kind: "objet_etat", cle, etat: "briser" }).data;
    expect(etatDObjet(d.objets[0]!).texte).toBe("brisé");
    d = jouer(d, { kind: "objet_sort", cle, sort: "mending", lanceurId: "ysolde", lanceurNom: "Ysolde" }).data;
    expect(d.objets[0]!.degrade).toBeUndefined();
  });

  it("Image silencieuse d'Ysolde : Brann la perce par l'Étude, le garde y croit ; la toucher la perce aussi", () => {
    let d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "illusion_poser", sort: "silent-image", lanceurId: "ysolde", apparence: "un éboulis", piece: "Couloir", son: false, dd: 14, id: "i1" }).data;
    const brann = jouer(d, { kind: "illusion_etude", illusionId: "i1", parId: "brann", parNom: "Brann", total: 15 });
    expect(brann.fait).toBe("Étude de Brann (Investigation 15 contre DD 14) : l'illusion est percée.");
    d = jouer(brann.data, { kind: "illusion_etude", illusionId: "i1", parId: "garde", parNom: "Le garde", total: 9 }).data;
    expect(d.illusions[0]!.percee).toEqual(["brann"]);
    d = jouer(d, { kind: "illusion_touchee", illusionId: "i1", parId: "garde", parNom: "Le garde" }).data;
    expect(d.illusions[0]!.percee).toEqual(["brann", "garde"]);
    d = jouer(d, { kind: "illusion_percee", illusionId: "i1", parId: "brann", percee: false }).data;
    expect(d.illusions[0]!.percee).toEqual(["garde"]);
    expect(jouer(d, { kind: "illusion_retirer", illusionId: "i1" }).data.illusions).toEqual([]);
  });

  it("Illusion mineure : un son ou une image, au choix du MJ ; relancée par le même lanceur, elle remplace la précédente", () => {
    let d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "illusion_poser", sort: "minor-illusion", lanceurId: "ysolde", apparence: "des pas", piece: null, son: true, dd: 13, id: "a" }).data;
    expect(d.illusions[0]!.sens).toBe("sound");
    d = jouer(d, { kind: "illusion_poser", sort: "minor-illusion", lanceurId: "ysolde", apparence: "un coffre", piece: null, son: false, dd: 13, id: "b" }).data;
    expect(d.illusions.map((i) => [i.id, i.sens])).toEqual([["b", "image"]]);
  });
});
