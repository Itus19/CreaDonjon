import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { etatDObjet, jouerSurLaMagieDuLieu, lesRoundsDuCombat, LIEUX_A_MIMIQUE, magieDuBlocDansLaScene, mimiqueTiree, resteEnMots, SORTS_D_ILLUSION, SORTS_SUR_OBJET, type GesteDeMagieDuLieu } from "./magieDuLieu";
import { LAMES_DU_TAROT, lameDuTarot } from "./objetsDIllusion";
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

  it("le temps passe : l'Image silencieuse finit au bout de 10 minutes, le Verrou magique réprimé tient de nouveau", () => {
    let d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "objet_poser", nom: "porte", piece: null, fermetures: [] }).data;
    const cle = cleDObjet(d.objets[0]!);
    d = jouer(d, { kind: "objet_sort", cle, sort: "arcane-lock", lanceurId: "m", lanceurNom: "Mabelle" }).data;
    d = jouer(d, { kind: "temps", minutes: 5 }).data;
    d = jouer(d, { kind: "objet_sort", cle, sort: "knock", lanceurId: "b", lanceurNom: "Brann" }).data;
    expect(d.objets[0]!.verrouMagique?.leveJusquA).toBe(15);
    d = jouer(d, { kind: "illusion_poser", sort: "silent-image", lanceurId: "y", apparence: "un éboulis", piece: null, son: false, dd: 14, id: "i" }).data;
    expect(resteEnMots(d.illusions[0]!.jusquA, d.minutes ?? 0)).toBe("encore 10 min");
    const r = jouer(d, { kind: "temps", minutes: 10 });
    expect(r.fait).toBe("+10 min : Image silencieuse se dissipe : un éboulis disparaît ; le Verrou magique de « porte » tient de nouveau.");
    expect(r.data.illusions).toEqual([]);
    expect(etatDObjet(r.data.objets[0]!).texte).toBe("Verrou magique");
    expect(r.data.minutes).toBe(15);
    expect(jouer(r.data, { kind: "temps", minutes: 60 }).fait).toBe("+1 h : rien ne prend fin.");
    expect(jouerSurLaMagieDuLieu(r.data, LIEU, { kind: "temps", minutes: 0 })).toHaveProperty("erreur");
  });

  it("Tarot fantasmagorique : la lame du d100, DD 15, jusqu'à dissipation ; elle reprend la table saisie dans objets-2024.json", () => {
    expect(LAMES_DU_TAROT).toHaveLength(33);
    expect([lameDuTarot(1), lameDuTarot(3), lameDuTarot(89), lameDuTarot(96), lameDuTarot(100)]).toEqual(["un archimage", "un archimage", "un troll", "une vouivre", "le double de la personne qui a tiré la lame"]);
    const r = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "illusion_tarot", lanceurId: "brann", lanceurNom: "Brann", d100: 98, piece: null, id: "t" });
    expect(r.fait).toBe("Brann pioche une lame du Tarot fantasmagorique (d100 = 98) : apparaît le double de Brann (DD 15 pour la percer, jusqu'à dissipation).");
    expect(resteEnMots(r.data.illusions[0]!.jusquA, 0)).toBeNull();
    expect(jouer(r.data, { kind: "temps", minutes: 480 }).data.illusions).toHaveLength(1);
    const objets = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, { activation: { activations: { effects: { entries: { from: number; to: number; effects: { appearance: string; dc: { value: number } }[] }[] }[] }[] } }>;
    const entrees = objets["deck-of-illusions"]!.activation.activations[0]!.effects[0]!.entries;
    expect(entrees.map((e) => [e.from, e.to, e.effects[0]!.appearance, e.effects[0]!.dc.value])).toEqual(LAMES_DU_TAROT.map((l) => [l.de, l.a, l.apparence, 15]));
  });

  it("Mimique : DD 15 pour la reconnaître ; la toucher la révèle et englue (Agrippé, évasion DD 13)", () => {
    const d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "mimique_poser", apparence: "un coffre cerclé de fer", piece: "Crypte", id: "m" }).data;
    expect(d.illusions[0]).toMatchObject({ dd: 15, engluage: 13, sortNom: "Mimique (Changement d'aspect)" });
    const r = jouer(d, { kind: "illusion_touchee", illusionId: "m", parId: "lise", parNom: "Lise" });
    expect(r.agrippe).toEqual({ id: "lise", evasionDd: 13 });
    expect(r.data.illusions).toEqual([]);
    expect(r.fait).toContain("Agrippé·e (évasion DD 13");
    expect(zWorldMagicBlockData.safeParse(d).success).toBe(true);
  });
  it("en solo, la scène reprend la magie du bloc à son heure : ce qui reste se décale, ce qui a fini tombe, la scène l'emporte", () => {
    let d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "mimique_poser", apparence: "un coffre", piece: null, id: "m" }).data;
    d = jouer(d, { kind: "illusion_poser", sort: "silent-image", lanceurId: "x", apparence: "un éboulis", piece: null, son: false, dd: 13, id: "pas" }).data;
    d = jouer(d, { kind: "objet_poser", nom: "porte", piece: null, fermetures: ["lock"] }).data;
    d = jouer(d, { kind: "temps", minutes: 4 }).data;
    const r = magieDuBlocDansLaScene({ illusions: [], objetsDuMonde: {} }, d, 1000);
    expect(r.illusions.find((i) => i.id === "m")!.jusquA).toBe(Number.MAX_SAFE_INTEGER);
    expect(r.illusions.find((i) => i.id === "m")!.engluage).toBe(13);
    expect(r.illusions.find((i) => i.id === "pas")!.jusquA).toBe(1000 + 6);
    expect(Object.keys(r.objetsDuMonde)).toEqual([cleDObjet({ locationId: LIEU, piece: null, nom: "porte" })]);
    const plusTard = jouer(d, { kind: "temps", minutes: 10 }).data;
    expect(magieDuBlocDansLaScene({ illusions: [], objetsDuMonde: {} }, plusTard, 1000).illusions.map((i) => i.id)).toEqual(["m"]);
    const dejaLa = { ...r.illusions.find((i) => i.id === "m")!, percee: ["pj"] };
    expect(magieDuBlocDansLaScene({ illusions: [dejaLa], objetsDuMonde: {} }, d, 2000).illusions.filter((i) => i.id === "m")).toEqual([dejaLa]);
  });
  it("les rounds du combat font passer le temps du lieu, dix par minute, le reste attend", () => {
    const d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "illusion_poser", sort: "minor-illusion", lanceurId: "x", apparence: "des pas", piece: null, son: true, dd: 13, id: "pas" }).data;
    expect(lesRoundsDuCombat(d, LIEU, null)).toEqual({ data: d, minutes: 0, fait: null });
    const neuf = lesRoundsDuCombat(d, LIEU, { id: "k", round: 4 }, { neuf: true });
    expect(neuf).toMatchObject({ minutes: 0, data: { combat: { id: "k", round: 4 } } });
    const ancien = lesRoundsDuCombat(d, LIEU, { id: "k", round: 14 });
    expect(ancien.minutes).toBe(1);
    expect(ancien.data.combat).toEqual({ id: "k", round: 11 });
    expect(ancien.data.illusions).toEqual([]);
    expect(ancien.fait).toContain("Illusion mineure se dissipe");
    expect(lesRoundsDuCombat(ancien.data, LIEU, { id: "k", round: 20 }).minutes).toBe(0);
    expect(lesRoundsDuCombat(ancien.data, LIEU, { id: "k", round: 21 }).data).toMatchObject({ minutes: 2, combat: { round: 21 } });
    expect(zWorldMagicBlockData.safeParse(ancien.data).success).toBe(true);
  });
  it("le moteur cache une mimique dans un lieu sombre, à graine fixe : une fois sur six, jamais dans une auberge", () => {
    expect(LIEUX_A_MIMIQUE.test("la crypte des rois")).toBe(true);
    expect(mimiqueTiree({ locationId: "auberge", lieuNom: "L'auberge du Pont", piece: "Grande salle" })).toEqual({ cle: expect.any(String), apparence: null });
    const tirages = Array.from({ length: 600 }, (_, k) => mimiqueTiree({ locationId: `l${k}`, lieuNom: "Ruines de Vael", piece: null }));
    const cachees = tirages.filter((t) => t.apparence !== null);
    expect(cachees.length).toBeGreaterThan(70);
    expect(cachees.length).toBeLessThan(130);
    // La même pièce redonne le même tirage ; une autre pièce, sa propre clé.
    expect(mimiqueTiree({ locationId: "l1", lieuNom: "Ruines de Vael", piece: null })).toEqual(tirages[1]);
    expect(mimiqueTiree({ locationId: "l1", lieuNom: "Ruines de Vael", piece: "Caveau" }).cle).not.toBe(tirages[1]!.cle);
    // Une pièce sombre suffit, dans un lieu ordinaire.
    expect(Array.from({ length: 60 }, (_, k) => mimiqueTiree({ locationId: `t${k}`, lieuNom: "La Taverne", piece: "La cave" })).some((t) => t.apparence)).toBe(true);
    const une = cachees[0]!;
    const d = jouer(DEFAULT_WORLD_MAGIC_BLOCK_DATA, { kind: "mimique_poser", apparence: une.apparence!, piece: null, id: une.cle }).data;
    expect(d.illusions[0]!.engluage).toBe(13);
  });
});
