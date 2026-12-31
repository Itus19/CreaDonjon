import { describe, expect, it } from "vitest";
import { zActionsBlockData, zStatBlockBlockData, zTraitsBlockData } from "../schemas/rule-blocks";
import { actionDeFiche, actionJouee } from "./actionDeCreature";
import { npcSaveActionFromAction } from "./actionsDeSauvegarde";
import { lireLaCleDAssemblage } from "./assemblerCreature";
import { nombresDeLaCreature } from "./creatureSansClasse";
import { blocDeLUnique, cleDUnique, cranPourLeBudget, fleauxQuOnLuiPrete, lireLaCleDUnique, nombresDuCran, recetteAuCran, soucheDeLUnique } from "./creatureUnique";
import { regenerationDesTraits } from "./legendaires";
import { attaquesDeLaFiche } from "./multiattaque";
import { npcAttackFromAction } from "./npcRolls";

/** V5-45 — `specs/creatures-uniques.md` : les deux exemples du §10, puis mille graines. */
const FAUVE = "unique-fauve-givre-renverse-rien-vuln-fire-f02-k3f9a2c";
const SERPENT = "unique-serpent-cendre-souffle-touche-regen-acid-f09-k81c0de";
const texte = (cle: string, id: string) => blocDeLUnique(lireLaCleDUnique(cle)!).actions!.actions.find((a) => a.id === id)!.description;

describe("les deux exemples de la spec", () => {
  it("un fauve de givre, cran 2", () => {
    const { bloc, traits } = blocDeLUnique(lireLaCleDUnique(FAUVE)!);
    expect(bloc).toMatchObject({ size: "Grande", armor_class: 14, hit_points: 37, hit_dice: "5d10 + 10", xp: 450, abilities: { str: 16, dex: 12, con: 14 }, saving_throws: [{ ability: "con", bonus: 4 }], damage_immunities: ["cold"], damage_vulnerabilities: ["fire"] });
    expect(texte(FAUVE, "bite")).toBe("Corps à corps : +5, allonge 1,50 m. Touché : 16 (3d8 + 3) dégâts perforants. La cible fait une sauvegarde de Force (DD 13) ; en cas d'échec, elle est À terre.");
    expect(traits).toBeUndefined();
  });
  it("un serpent de cendre, cran 9", () => {
    const c = blocDeLUnique(lireLaCleDUnique(SERPENT)!);
    expect(c.bloc).toMatchObject({ size: "Très grande", armor_class: 15, hit_points: 126, hit_dice: "12d12 + 48", xp: 5000, abilities: { str: 20, con: 18 }, saving_throws: [{ ability: "con", bonus: 8 }] });
    expect(texte(SERPENT, "bite")).toContain("16 (2d10 + 5) dégâts perforants plus 3 (1d6) dégâts de feu");
    expect(texte(SERPENT, "tail")).toContain("18 (3d8 + 5) dégâts contondants");
    expect(texte(SERPENT, "breath")).toBe("JS Dextérité : DD 17, chaque créature dans un Cône de 9 m. Échec : 87 (25d6) dégâts de feu. Réussite : demi-dégâts.");
    expect(nombresDeLaCreature(c.bloc, c.actions).degatsParRound).toBe(60);
    expect(regenerationDesTraits(c.traits!.traits.map((t) => ({ name: t.name, text: t.description })))).toMatchObject({ auMoinsUnPv: true, brique: { amount: { value: 10 }, unless_damaged_by: ["acid"] } });
  });
});

describe("mille graines, seize crans", () => {
  it("tout se joue, le texte dit les mêmes nombres, et le danger reste celui du cran", () => {
    for (let graine = 0; graine < 1000; graine++) {
      const souche = soucheDeLUnique(graine);
      expect(soucheDeLUnique(graine)).toEqual(souche);
      expect(fleauxQuOnLuiPrete(souche)).not.toContain(souche.fleau);
      // Tous les crans pour soixante graines, un seul ensuite : le même code, en une seconde.
      for (const cran of graine < 60 ? Array.from({ length: 16 }, (_, i) => i + 1) : [1 + (graine % 16)]) {
        const r = recetteAuCran(souche, cran);
        const cle = cleDUnique(r);
        expect(cle.length).toBeLessThanOrEqual(80);
        expect(lireLaCleDUnique(cle)).toEqual(r);
        expect(lireLaCleDAssemblage(cle)).toBeNull();
        const c = blocDeLUnique(r);
        const n = nombresDuCran(cran);
        expect(zStatBlockBlockData.parse(c.bloc)).toEqual(c.bloc);
        expect(zActionsBlockData.parse(c.actions)).toEqual(c.actions);
        if (c.traits) expect(zTraitsBlockData.parse(c.traits)).toEqual(c.traits);
        for (const a of c.actions!.actions) {
          const lue = actionDeFiche(a);
          expect(actionJouee(a.play!), cle).toBe(true);
          const effet = a.play!.effects?.[0]?.action;
          const parLeTexte = { ...lue, play: undefined };
          if (effet === "attack") {
            const jouee = { ...npcAttackFromAction(lue)! };
            delete jouee.onHit;
            expect(npcAttackFromAction(parLeTexte), `${cle} ${a.id}`).toMatchObject(jouee);
          }
          if (effet === "saving_throw") {
            const s = npcSaveActionFromAction(lue)!;
            expect(s, `${cle} ${a.id}`).not.toBeNull();
            expect(a.description).toContain(`DD ${n.dd}`);
            if (a.id === "breath") expect(npcSaveActionFromAction(parLeTexte)).toEqual(s);
          }
        }
        expect(attaquesDeLaFiche(c.actions!.actions.map(actionDeFiche)).multiattaque !== null).toBe(n.coups > 1);
        expect(regenerationDesTraits((c.traits?.traits ?? []).map((t) => ({ name: t.name, text: t.description })))?.brique.unless_damaged_by ?? null).toEqual(r.faiblesse === "regen" ? [r.fleau] : null);
        const { degatsParRound, pv } = nombresDeLaCreature(c.bloc, c.actions);
        expect(Math.abs(degatsParRound - n.degats), `${cle} ${degatsParRound}/${n.degats}`).toBeLessThanOrEqual(Math.max(4, n.degats * 0.15));
        expect(pv / n.pv, cle).toBeGreaterThanOrEqual(0.7);
        expect(pv / n.pv, cle).toBeLessThanOrEqual(1.25);
      }
    }
  });
  it("les corps varient : toutes les pièces sortent", () => {
    const souches = Array.from({ length: 1000 }, (_, g) => soucheDeLUnique(g));
    expect(new Set(souches.map((s) => s.plan)).size).toBe(6);
    expect(new Set(souches.map((s) => s.matiere)).size).toBe(6);
    expect(new Set(souches.flatMap((s) => s.attaques)).size).toBe(6);
    expect(new Set(souches.map((s) => s.faiblesse)).size).toBe(4);
  });
});

describe("le danger tient dans les bornes du lieu", () => {
  it("le cran le plus haut qui tient dans le budget ; sous 200 PX, elle ne se montre pas", () => {
    expect(cranPourLeBudget(199)).toBeNull();
    expect(cranPourLeBudget(1e9)).toBe(16);
    for (let px = 200; px < 15000; px += 37) {
      const cran = cranPourLeBudget(px)!;
      expect(blocDeLUnique(recetteAuCran(soucheDeLUnique(px), cran)).bloc.xp).toBeLessThanOrEqual(px);
      expect(nombresDuCran(cran + 1).px).toBeGreaterThan(px);
    }
  });
  it("les nombres du cran sont ceux de la table de la spec", () => {
    expect([1, 4, 8, 13, 16].map((c) => { const n = nombresDuCran(c); return [n.px, n.maitrise, n.mod, n.ca, n.pv, n.attaque, n.dd, n.coups, n.degats]; })).toEqual([
      [200, 2, 3, 13, 30, 5, 13, 1, 10], [1100, 2, 4, 14, 75, 6, 14, 2, 28], [3900, 3, 5, 15, 135, 8, 16, 3, 52], [10000, 5, 6, 16, 210, 11, 19, 4, 82], [15000, 5, 7, 17, 255, 12, 20, 4, 100],
    ]);
  });
});

it("une clé inconnue ou exclue ne rend rien", () => {
  for (const cle of ["wolf", "unique", FAUVE.replace("givre", "or"), FAUVE.replace("f02", "f17"), FAUVE.replace("renverse-rien", "souffle-regard"), FAUVE.replace("vuln-fire", "vuln-acid"), FAUVE.replace("vuln-fire", "regen-thunder"), "unique-rapace-pierre-jet-rien-esprit-rien-f02-k3f9a2c", "unique-serpent-givre-bond-rien-esprit-rien-f02-k3f9a2c", FAUVE.replace("f02", "f09")]) expect(lireLaCleDUnique(cle), cle).toBeNull();
});
