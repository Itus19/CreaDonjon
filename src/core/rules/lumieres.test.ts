import { describe, expect, it } from "vitest";
import { DIRECTIONS_DU_PLAN_FR, GESTES_DE_LUMIERE_FR, MOTS_DES_LUMIERES_FR, TOURNER_LA_LANTERNE_FR } from "../../i18n/fr";
import { allumer, haloDe, lumiereAAllumer, lumiereARallumer, lireMarqueDeLumiere, marqueDeLumiere, sansFlammeNue, sansMarquesDeLumiere, sourcesDesMarques, lireTournerLaLanterne, sourcesPortees, tournerLeFaisceau, flasqueDHuile, ligneConsumee, lireGesteDeLumiere, baisserLeCapuchon, CLE_BOITE_D_ALLUME_FEU, flammesNuesPortees, lumiereDeLObjet, lumiereAllumee, peutAllumer } from "./lumieres";

describe("V4-187 — les lumières qu'on allume (torche, bougie, lampe, lanternes)", () => {
  it("connaît les objets du SRD qui éclairent, et dit si leur flamme est nue", () => {
    expect(lumiereDeLObjet("torch")).toMatchObject({ vive: 6, faible: 6, minutes: 60, flammeNue: true });
    expect(lumiereDeLObjet("candle")).toMatchObject({ vive: 1.5, faible: 1.5, minutes: 60, flammeNue: true });
    expect(lumiereDeLObjet("lamp")).toMatchObject({ vive: 4.5, faible: 9, minutes: 360, flammeNue: true });
    expect(lumiereDeLObjet("lantern-hooded")).toMatchObject({ vive: 9, faible: 9, flammeNue: false, capuchon: true });
    expect(lumiereDeLObjet("rope")).toBeNull();
  });

  it("allumer pose un effet lié à la ligne du sac, qui éclaire et dure", () => {
    const e = allumer(lumiereDeLObjet("torch")!, { ligneId: "l1", porteur: "ilse", round: 2 });
    expect(e).toMatchObject({ effectId: "lumiere", activationId: "lumiere:l1", item: "item:l1", label: "Torche allumée", remainingRounds: 600, tags: ["open_flame"] });
    expect(e.modifiers).toEqual([
      { target: "light.bright", op: "max", value: 6 },
      { target: "light.dim", op: "max", value: 6 },
    ]);
    const lanterne = allumer(lumiereDeLObjet("lantern-hooded")!, { ligneId: "l2", porteur: "ilse", round: null });
    expect(lanterne.tags).toBeUndefined();
  });

  it("la lanterne au capuchon baissé ne donne plus que 1,50 m de lumière faible", () => {
    const l = allumer(lumiereDeLObjet("lantern-hooded")!, { ligneId: "l2", porteur: "ilse", round: null });
    const b = baisserLeCapuchon(l, true);
    expect(b.modifiers).toEqual([{ target: "light.dim", op: "max", value: 1.5 }]);
    expect(baisserLeCapuchon(b, false).modifiers).toEqual(l.modifiers);
  });

  it("retrouve la lumière allumée d'une ligne, et les flammes nues que porte quelqu'un", () => {
    const t = allumer(lumiereDeLObjet("torch")!, { ligneId: "l1", porteur: "ilse", round: null });
    const l = allumer(lumiereDeLObjet("lantern-hooded")!, { ligneId: "l2", porteur: "ilse", round: null });
    expect(lumiereAllumee([t, l], "l1")).toBe(t);
    expect(lumiereAllumee([t, l], "l3")).toBeUndefined();
    expect(flammesNuesPortees([t, l])).toEqual([t]);
  });

  it("allumer demande une boîte d'allume-feu dans le sac", () => {
    expect(peutAllumer([{ ref: "torch" }, { ref: CLE_BOITE_D_ALLUME_FEU }])).toBe(true);
    expect(peutAllumer([{ ref: "torch" }])).toBe(false);
  });
});

describe("V4-187 — « j'allume ma torche » en solo", () => {
  const lire = (t: string) => lireGesteDeLumiere(t, GESTES_DE_LUMIERE_FR, MOTS_DES_LUMIERES_FR);
  it("lit le geste et la lumière nommée", () => {
    expect(lire("J'allume ma torche avant d'entrer")).toEqual({ geste: "allumer", cle: "torch" });
    expect(lire("je souffle la bougie")).toEqual({ geste: "eteindre", cle: "candle" });
    expect(lire("j'éteins ma lanterne sourde")).toEqual({ geste: "eteindre", cle: "lantern-bullseye" });
    expect(lire("j'allume la lanterne")).toEqual({ geste: "allumer", cle: "lantern-hooded" });
    expect(lire("je baisse le capuchon")).toEqual({ geste: "capuchon", cle: "lantern-hooded" });
  });
  it("ne lit rien sans lumière nommée, ni dans une hypothèse", () => {
    expect(lire("j'allume un feu de camp")).toBeNull();
    expect(lire("si j'allume ma torche, ils me verront")).toBeNull();
  });

  it("la lampe et les lanternes prennent une flasque d'huile au sac ; la torche n'en veut pas", () => {
    const sac = [
      { id: "h0", ref: "oil", qty: 0 },
      { id: "h1", ref: "oil-flask", qty: 2 },
      { id: "t", ref: "torch", qty: 1 },
    ];
    expect(flasqueDHuile(lumiereDeLObjet("lamp")!, sac)?.id).toBe("h1");
    expect(flasqueDHuile(lumiereDeLObjet("lantern-bullseye")!, sac.slice(0, 1))).toBeUndefined();
    expect(flasqueDHuile(lumiereDeLObjet("torch")!, sac)).toBeNull();
  });

  it("une torche ou une bougie au bout de son temps quitte le sac ; une lampe, une flamme soufflée, non", () => {
    const t = allumer(lumiereDeLObjet("torch")!, { ligneId: "l1", porteur: "ilse", round: null });
    const b = allumer(lumiereDeLObjet("candle")!, { ligneId: "l3", porteur: "ilse", round: null });
    const l = allumer(lumiereDeLObjet("lamp")!, { ligneId: "l2", porteur: "ilse", round: null });
    expect(ligneConsumee(t, "duration")).toBe("l1");
    expect(ligneConsumee(b, "duration")).toBe("l3");
    expect(ligneConsumee(t, "ended")).toBeNull();
    expect(ligneConsumee(l, "duration")).toBeNull();
  });

  it("la lanterne sourde éclaire en cône : rien sur la fiche, un faisceau qu'on tourne", () => {
    const l = allumer(lumiereDeLObjet("lantern-bullseye")!, { ligneId: "l4", porteur: "ilse", round: null });
    expect(l.modifiers).toEqual([]);
    expect(l.faisceau).toEqual({ bright: 18, dim: 18 });
    const tournee = tournerLeFaisceau(l, 270);
    expect(tournee.faisceau).toEqual({ bright: 18, dim: 18, vers: -90 });
    expect(sourcesPortees({ x: 1, y: 2 }, { bright: 6, dim: 6 }, [tournee])).toEqual([
      { pos: { x: 1, y: 2 }, bright: 6, dim: 6 },
      { pos: { x: 1, y: 2 }, bright: 18, dim: 18, vers: -90 },
    ]);
  });

  it("lit « je tourne ma lanterne vers… » : une direction nommée, ou ce qui suit (une créature)", () => {
    const lire = (t: string) => lireTournerLaLanterne(t, TOURNER_LA_LANTERNE_FR, DIRECTIONS_DU_PLAN_FR);
    expect(lire("Je tourne ma lanterne vers le nord-est.")?.angle).toBe(-45);
    expect(lire("j'oriente la lanterne vers le sud")?.angle).toBe(90);
    expect(lire("Je braque ma lanterne vers l'ogre")).toMatchObject({ angle: null });
    expect(lire("Je braque ma lanterne vers l'ogre")?.reste).toContain("ogre");
    expect(Number.isNaN(lire("je tourne ma lanterne derrière moi")?.angle)).toBe(true);
    expect(lire("j'allume ma lanterne")).toBeNull();
    expect(lire("je tourne ma lanterne vers l'ogre qui est blessé")?.angle).toBeNull();
    expect(lire("je tourne ma lanterne vers l'est")?.angle).toBe(0);
  });

  it("une créature sans fiche porte sa lumière en marque : lue par la vue, soufflée si c'est une flamme nue", () => {
    expect(marqueDeLumiere("torch")).toBe("lumiere:torch");
    expect(lireMarqueDeLumiere("lumiere:lantern-bullseye:90")).toMatchObject({ vers: 90 });
    expect(lireMarqueDeLumiere("lumiere:rope")).toBeNull();
    expect(sourcesDesMarques({ x: 1, y: 1 }, ["prone", "lumiere:torch"])).toEqual([{ pos: { x: 1, y: 1 }, bright: 6, dim: 6 }]);
    expect(sourcesDesMarques({ x: 1, y: 1 }, ["lumiere:lantern-bullseye:90"])).toEqual([{ pos: { x: 1, y: 1 }, bright: 18, dim: 18, vers: 90 }]);
    expect(sansMarquesDeLumiere(["prone", "lumiere:torch"])).toEqual(["prone"]);
    expect(sansFlammeNue(["prone", "lumiere:torch"])).toEqual(["prone", "lumiere:soufflee:torch"]);
    expect(sansFlammeNue(["lumiere:lantern-hooded"])).toBeNull();
  });
});

describe("V4-187 (esquisse A) — le PNJ allume sa lumière dans le noir", () => {
  it("la première lumière de son sac, seulement dans la pénombre ou le noir", () => {
    expect(lumiereAAllumer("dark", ["rope", "candle", "torch"])).toBe("torch");
    expect(lumiereAAllumer("dim", ["lantern-hooded"])).toBe("lantern-hooded");
    expect(lumiereAAllumer("bright", ["torch"])).toBeNull();
    expect(lumiereAAllumer("sunlight", ["torch"])).toBeNull();
    expect(lumiereAAllumer("dark", ["rope"])).toBeNull();
  });
});

describe("V4-187 — le PNJ rallume sa torche soufflée", () => {
  it("la marque soufflée se lit, ne compte ni comme lumière ni comme état, et se rallume avec une boîte d'allume-feu", () => {
    expect(lireMarqueDeLumiere("lumiere:soufflee:torch")).toBeNull();
    expect(sourcesDesMarques({ x: 0, y: 0 }, ["lumiere:soufflee:torch"])).toEqual([]);
    expect(sansMarquesDeLumiere(["lumiere:soufflee:torch", "prone"])).toEqual(["prone"]);
    expect(lumiereARallumer(["prone", "lumiere:soufflee:torch"], ["tinderbox"])).toEqual({ cle: "torch", conditions: ["prone", "lumiere:torch"] });
    expect(lumiereARallumer(["lumiere:soufflee:torch"], [])).toBeNull();
    expect(lumiereARallumer(["prone"], ["tinderbox"])).toBeNull();
  });
});

describe("V4-187 (esquisse A du halo) — la lumière en rond d'une ligne, pour le plan", () => {
  it("lit la marque, les modificateurs light.* et la lanterne sourde pas encore tournée ; garde la plus grande portée", () => {
    const torche = allumer(lumiereDeLObjet("torch")!, { ligneId: "t1", porteur: "e1", round: 1 });
    const sourde = allumer(lumiereDeLObjet("lantern-bullseye")!, { ligneId: "l1", porteur: "e1", round: 1 });
    expect(haloDe(["lumiere:candle"], [])).toEqual({ vive: 1.5, faible: 1.5 });
    expect(haloDe([], [torche])).toEqual({ vive: 6, faible: 6 });
    expect(haloDe(["lumiere:candle"], [torche])).toEqual({ vive: 6, faible: 6 });
    expect(haloDe([], [sourde])).toEqual({ vive: 18, faible: 18 });
    expect(haloDe([], [tournerLeFaisceau(sourde, 90)])).toBeNull();
    expect(haloDe(["prone", "lumiere:soufflee:torch"], [])).toBeNull();
  });
});
