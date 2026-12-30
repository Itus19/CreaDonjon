import { describe, expect, it } from "vitest";
import { PIEGES_SRD, lirePiegesSrd, piegeSrd, type PiegeSrd } from "./piegesSrd";
import {
  apresLeDeclenchement,
  connuDuPiege,
  ddDuPiegeCache,
  declenche,
  effetsDuPiege,
  facetteDuPiege,
  gesteDePiege,
  neutralisationsPossibles,
  palierDuPiege,
  piegeDeLInstance,
  piegesConnus,
  remarquer,
  reussitParSaTaille,
  roulEncore,
  tenterDeNeutraliser,
} from "./pieges";
import { ref } from "../plume/fait";
import { runEffectList } from "./effectList";
import { isFacetKey } from "./facets";
import type { TrapInstance, TrapsBlockData } from "../schemas/blocks/traps";
import { zTrapsBlockData } from "../schemas/blocks/traps";
import { evaluate } from "../formula/evaluate";
import { imposedVisibility } from "../schemas/blocks/registry";
import { canSee } from "../visibility/canSee";
import { asSoloPlayer } from "../visibility/soloPlayer";
import type { Rng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";

const fiche = (cle: string): PiegeSrd => {
  const p = piegeSrd(cle);
  if (!p) throw new Error(cle);
  return p;
};
const moyenne = (f: FormulaNode) => evaluate(f, {}, { nextInt: () => 0 }, "average").value;
const instance = (cle: string, over: Partial<TrapInstance> = {}): TrapInstance => ({ id: "p1", cle, palier: 1, piece: null, objet: null, etat: "arme", declenchements: 0, ...over });

describe("les huit pièges du SRD, lus depuis les données", () => {
  it("les huit fiches sont là, et le Glyphe de garde (V4-195)", () => {
    expect(PIEGES_SRD.map((p) => p.cle).sort()).toEqual(
      ["collapsing-roof", "falling-net", "fire-casting-statue", "glyph-of-warding", "hidden-pit", "poisoned-darts", "poisoned-needle", "rolling-stone", "spiked-pit"],
    );
  });

  it("niveaux 1 à 4 : les chiffres des fiches", () => {
    const at = (cle: string) => palierDuPiege(fiche(cle), 3)!;
    expect(at("collapsing-roof")).toMatchObject({ gravite: "meurtrier", sauvegarde: { carac: "dex", dd: 13 }, degats: [{ formule: "2d10", type: "bludgeoning" }], moitieSurReussite: true });
    expect(at("falling-net")).toMatchObject({ gravite: "problematique", sauvegarde: { carac: "dex", dd: 10 }, liberation: { competence: "athletics", dd: 10 } });
    expect(at("fire-casting-statue")).toMatchObject({ sauvegarde: { dd: 15 }, degats: [{ formule: "2d10", type: "fire" }], zone: { forme: "cone", metres: 4.5 } });
    expect(at("hidden-pit")).toMatchObject({ gravite: "problematique", sauvegarde: null, degats: [{ formule: "1d6", type: "bludgeoning" }], profondeurMetres: 3 });
    expect(at("poisoned-darts")).toMatchObject({ sauvegarde: { dd: 13 }, degats: [{ formule: "1d6", fois: "1d3", type: "poison" }] });
    expect(at("poisoned-needle")).toMatchObject({ sauvegarde: { carac: "con", dd: 11 }, degats: [{ formule: "1d10", type: "poison" }], etats: [{ cle: "poisoned", duree: { unit: "hour", amount: 1 } }] });
    expect(at("spiked-pit")).toMatchObject({ gravite: "meurtrier", degats: [{ formule: "1d6", type: "bludgeoning" }, { formule: "2d8", type: "piercing" }] });
    // La pierre qui roule n'est prévue qu'à partir du niveau 11.
    expect(palierDuPiege(fiche("rolling-stone"), 3)).toBeNull();
  });

  it("niveaux 11 à 16 : les tables « À plus haut niveau »", () => {
    const at = (cle: string) => palierDuPiege(fiche(cle), 12)!;
    expect(at("collapsing-roof")).toMatchObject({ sauvegarde: { dd: 17 }, degats: [{ formule: "10d10" }] });
    expect(at("falling-net")).toMatchObject({ sauvegarde: { dd: 14 }, liberation: { dd: 14 } });
    expect(at("fire-casting-statue")).toMatchObject({ sauvegarde: { dd: 15 }, degats: [{ formule: "10d10" }], zone: { metres: 18 } });
    expect(at("hidden-pit")).toMatchObject({ degats: [{ formule: "6d6" }], profondeurMetres: 18 });
    expect(at("poisoned-darts")).toMatchObject({ degats: [{ formule: "4d6", fois: "1d3" }] });
    expect(at("poisoned-needle")).toMatchObject({ sauvegarde: { dd: 15 }, degats: [{ formule: "4d10" }] });
    expect(at("rolling-stone")).toMatchObject({ gravite: "meurtrier", sauvegarde: { carac: "dex", dd: 15 }, degats: [{ formule: "10d10" }], etats: [{ cle: "prone" }] });
    expect(at("spiked-pit")).toMatchObject({ degats: [{ formule: "6d6" }, { formule: "8d8", type: "piercing" }] });
    expect(palierDuPiege(fiche("rolling-stone"), 18)).toMatchObject({ gravite: "problematique" });
  });

  it("une donnée fautive est refusée au chargement", () => {
    const brut = { pieges: [{ ...fiche("hidden-pit"), neutralisation: [{ id: "x", facon: "auto", requiert: "inconnue", texte: "x" }] }] };
    expect(() => lirePiegesSrd(brut)).toThrow(/détection inconnue/);
    const formule = { pieges: [{ ...fiche("hidden-pit"), paliers: [{ ...fiche("hidden-pit").paliers[0], degats: [{ formule: "1d6 +", type: "bludgeoning" }] }] }] };
    expect(() => lirePiegesSrd(formule)).toThrow(/formule/);
  });
});

describe("l'effet, dans le vocabulaire commun", () => {
  const rng = (valeur: number): Rng => ({ nextInt: (n: number) => Math.min(valeur, n - 1) });
  const jouer = (cle: string, niveau: number, saveBonus: number, de: number) => {
    const piege = fiche(cle);
    const { effects, durableEffects } = effetsDuPiege(piege, palierDuPiege(piege, niveau)!);
    return runEffectList({
      effects,
      durableEffects,
      actorId: "piege",
      targetIds: ["pj"],
      ctx: { actors: { piege: { conditions: [], features: [], numbers: {} }, pj: { conditions: [], features: [], numbers: { "save.con": saveBonus, "save.dex": saveBonus } } } },
      originId: "piege:p1",
      currentTurn: null,
      round: null,
      rng: rng(de),
      sharedDice: true,
    });
  };

  it("l'aiguille : JS de Con raté, 1d10 de poison et Empoisonné 1 heure", () => {
    const r = jouer("poisoned-needle", 1, 0, 0); // d20 = 1
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.find((e) => e.action === "saving_throw")).toMatchObject({ passed: false, dc: 11 });
    expect(r.effects.find((e) => e.action === "deal_damage")).toMatchObject({ who: "pj", amount: 1, damage_type: "poison" });
    expect(r.applied).toHaveLength(1);
    expect(r.applied[0]).toMatchObject({ bearer: "pj", conditions: ["poisoned"] });
  });

  it("l'aiguille : JS réussi, la moitié des mêmes dés, pas d'état", () => {
    const r = jouer("poisoned-needle", 1, 0, 19); // d20 = 20, 1d10 = 10
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.find((e) => e.action === "saving_throw")).toMatchObject({ passed: true });
    expect(r.effects.find((e) => e.action === "deal_damage")).toMatchObject({ amount: 5 });
    expect(r.applied).toHaveLength(0);
  });

  it("la fosse cachée : pas de sauvegarde, 1d6 contondants de la chute", () => {
    const piege = fiche("hidden-pit");
    const { effects } = effetsDuPiege(piege, palierDuPiege(piege, 1)!);
    expect(effects).toHaveLength(1);
    expect(effects[0]).toMatchObject({ action: "deal_damage", who: "target", damage_type: "bludgeoning" });
    expect(effects[0]!.action === "deal_damage" && moyenne(effects[0]!.amount)).toBe(3.5);
  });

  it("les fléchettes : 1d3 fléchettes de 1d6, lancées par le moteur", () => {
    const r = jouer("poisoned-darts", 1, 0, 0);
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.find((e) => e.action === "deal_damage")).toMatchObject({ amount: 1, damage_type: "poison" });
    const max = jouer("poisoned-darts", 1, -30, 99);
    if (!max.ok) throw new Error(max.detail);
    expect(max.effects.find((e) => e.action === "deal_damage")).toMatchObject({ amount: 18 });
  });

  it("le filet : Entravé jusqu'à libération, et rien pour une créature Très grande", () => {
    const piege = fiche("falling-net");
    const palier = palierDuPiege(piege, 1)!;
    const { durableEffects } = effetsDuPiege(piege, palier);
    expect(durableEffects[0]).toMatchObject({ conditions: ["restrained"], duration: { unit: "permanent" } });
    expect(reussitParSaTaille(palier, "huge")).toBe(true);
    expect(reussitParSaTaille(palier, "large")).toBe(false);
  });

  it("la pierre qui roule : À terre posé tel quel", () => {
    const r = jouer("rolling-stone", 11, 0, 0);
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.some((e) => e.action === "apply_condition" && e.key === "prone")).toBe(true);
  });
});

describe("remarquer et neutraliser", () => {
  it("la fosse cachée se remarque par un test d'Investigation DD 15", () => {
    const fosse = fiche("hidden-pit");
    expect(remarquer(fosse, { competence: "investigation", total: 15 })).toEqual(["fosse"]);
    expect(remarquer(fosse, { competence: "investigation", total: 14 })).toEqual([]);
    expect(remarquer(fosse, { competence: "perception", total: 25 })).toEqual([]);
    // Une fouille des lieux en solo vaut pour les deux compétences, au même DD.
    expect(remarquer(fosse, { competence: "perception", total: 15, fouille: true })).toEqual(["fosse"]);
    expect(remarquer(fosse, { competence: "arcana", total: 30, fouille: true })).toEqual([]);
    expect(ddDuPiegeCache(fosse, new Set(), null)).toBe(15);
    expect(ddDuPiegeCache(fosse, new Set(["fosse"]), null)).toBeNull();
  });

  it("la fosse cachée se neutralise comme sa fiche le dit : une pointe de fer calée, une fois remarquée", () => {
    const fosse = fiche("hidden-pit");
    const caler = fosse.neutralisation.find((n) => n.id === "caler")!;
    expect(neutralisationsPossibles(fosse, new Set())).toEqual([]);
    expect(tenterDeNeutraliser(fosse, caler, { qui: ref("brann", "Brann"), connu: new Set(), objets: ["spikes-iron"] }).kind).toBe("impossible");
    expect(tenterDeNeutraliser(fosse, caler, { qui: ref("brann", "Brann"), connu: new Set(["fosse"]), objets: [] }).kind).toBe("impossible");
    expect(tenterDeNeutraliser(fosse, caler, { qui: ref("brann", "Brann"), connu: new Set(["fosse"]), objets: ["spikes-iron"] }).kind).toBe("neutralise");
  });

  it("un désarmement raté déclenche le piège quand sa fiche le dit (l'aiguille), pas sinon", () => {
    const aiguille = fiche("poisoned-needle");
    const desarmer = aiguille.neutralisation[0]!;
    const connu = new Set(["aiguille"]);
    expect(tenterDeNeutraliser(aiguille, desarmer, { qui: ref("mabelle", "Mabelle"), connu, total: 15 }).kind).toBe("neutralise");
    expect(tenterDeNeutraliser(aiguille, desarmer, { qui: ref("mabelle", "Mabelle"), connu, total: 14 }).kind).toBe("declenche");
    const sansDeclencher = { ...desarmer, echecDeclenche: false } as typeof desarmer;
    expect(tenterDeNeutraliser(aiguille, sansDeclencher, { qui: ref("mabelle", "Mabelle"), connu, total: 3 }).kind).toBe("rate");
  });
});

describe("ce qui le déclenche, et après", () => {
  it("au sol : on passe dessus sans l'avoir remarqué ; remarqué, on l'évite", () => {
    const fosse = fiche("hidden-pit");
    expect(declenche(fosse, instance("hidden-pit"), { kind: "passer", connu: new Set() })).toBe(true);
    expect(declenche(fosse, instance("hidden-pit"), { kind: "passer", connu: new Set(["fosse"]) })).toBe(false);
    expect(declenche(fosse, instance("hidden-pit", { etat: "neutralise" }), { kind: "passer", connu: new Set() })).toBe(false);
    expect(declenche(fosse, instance("hidden-pit"), { kind: "ouvrir", proprement: false })).toBe(false);
  });

  it("la serrure : ouvrir sans la clef déclenche, remarqué ou non ; avec la clef, non", () => {
    const aiguille = fiche("poisoned-needle");
    expect(declenche(aiguille, instance("poisoned-needle"), { kind: "ouvrir", proprement: false })).toBe(true);
    expect(declenche(aiguille, instance("poisoned-needle"), { kind: "ouvrir", proprement: true })).toBe(false);
    expect(declenche(aiguille, instance("poisoned-needle"), { kind: "passer", connu: new Set() })).toBe(false);
  });

  it("inerte après avoir joué, sauf s'il se réarme (les fléchettes, trois fois)", () => {
    expect(apresLeDeclenchement(fiche("hidden-pit"), instance("hidden-pit")).etat).toBe("inerte");
    const fl = fiche("poisoned-darts");
    let t = instance("poisoned-darts");
    t = apresLeDeclenchement(fl, t);
    t = apresLeDeclenchement(fl, t);
    expect(t).toMatchObject({ etat: "arme", declenchements: 2 });
    expect(apresLeDeclenchement(fl, t)).toMatchObject({ etat: "inerte", declenchements: 3 });
    expect(apresLeDeclenchement(fiche("fire-casting-statue"), { ...t, cle: "fire-casting-statue" }).etat).toBe("arme");
  });
});

describe("ce que sait la personne qui joue", () => {
  const bloc: TrapsBlockData = zTrapsBlockData.parse({
    __v: 1,
    traps: [
      { id: "fosse-couloir", cle: "hidden-pit", palier: 1, piece: "couloir", objet: null, etat: "arme", declenchements: 0 },
      { id: "aiguille-coffre", cle: "poisoned-needle", palier: 1, piece: "tresor", objet: "coffre", etat: "arme", declenchements: 0 },
    ],
  });

  it("les facettes sont valides", () => {
    expect(isFacetKey(facetteDuPiege("fosse-couloir", "fosse"))).toBe(true);
    expect(connuDuPiege("fosse-couloir", new Set([facetteDuPiege("fosse-couloir", "fosse"), "ac"]))).toEqual(new Set(["fosse"]));
  });

  it("le bloc « Pièges » est toujours réservé au MJ : ni la joueuse d'une table, ni la personne qui joue en solo ne le reçoivent", () => {
    const v = imposedVisibility("traps", { visibilityLevel: "public", visibilityScopeId: null });
    expect(v).toEqual({ visibilityLevel: "gm", visibilityScopeId: null });
    const moi = "11111111-1111-1111-1111-111111111111";
    const partie = "22222222-2222-2222-2222-222222222222";
    const bloc = { level: v.visibilityLevel as "gm", scopeId: null, createdBy: moi };
    expect(canSee(bloc, asSoloPlayer({ kind: "user", userId: moi, worldRole: "owner", campaignRoles: {} }, partie), { campaignId: partie })).toBe(false);
    expect(canSee(bloc, { kind: "user", userId: moi, worldRole: "viewer", campaignRoles: { [partie]: "player" } }, { campaignId: partie })).toBe(false);
  });

  it("un piège non remarqué n'apparaît nulle part dans sa vue", () => {
    const vue = piegesConnus(bloc, new Set([facetteDuPiege("aiguille-coffre", "aiguille")]));
    expect(vue).toHaveLength(1);
    expect(vue[0]).toMatchObject({ id: "aiguille-coffre", nom: "Aiguille empoisonnée", objet: "coffre", neutraliser: [expect.stringContaining("désarmer")] });
    const texte = JSON.stringify(vue);
    expect(texte).not.toContain("fosse");
    expect(texte).not.toContain("couloir");
    expect(texte).not.toContain("hidden-pit");
    // Aucun chiffre de règle (DD, dés) ne part.
    expect(texte).not.toMatch(/\bDD\b|1d10|\b15\b/);
    expect(piegesConnus(bloc, new Set())).toEqual([]);
  });
});

describe("V4-96 — la pierre qui roule continue", () => {
  it("déclenchée, elle roule encore jusqu'à ce qu'on l'arrête ; les autres pièges non", () => {
    const pierre = piegeSrd("rolling-stone")!;
    expect(pierre.course).toEqual({ metresParTour: 18, ralentir: { competence: "athletics", dd: 20, metres: 4.5 } });
    const posee = { id: "p", cle: "rolling-stone", palier: 11, piece: null, objet: null, etat: "arme" as const, declenchements: 0 };
    expect(roulEncore(pierre, posee)).toBe(false);
    const partie = apresLeDeclenchement(pierre, posee);
    expect(roulEncore(pierre, partie)).toBe(true);
    expect(roulEncore(pierre, { ...partie, arrete: true })).toBe(false);
    expect(roulEncore(piegeSrd("hidden-pit")!, { ...partie, cle: "hidden-pit" })).toBe(false);
  });
});

describe("V4-195 — le Glyphe de garde posé par un sort", () => {
  const glyphe: TrapInstance = { id: "g1", cle: "glyph-of-warding", palier: 1, piece: null, objet: "coffre", etat: "arme", declenchements: 0, sort: { dd: 15, type: "cold", des: 6 } };

  it("le DD des sorts du lanceur, le type choisi et les dés de l'emplacement remplacent ceux de la fiche", () => {
    const fiche = piegeDeLInstance(glyphe)!;
    expect(fiche.detection[0]!.dd).toBe(15);
    expect(fiche.paliers.every((p) => p.sauvegarde?.dd === 15)).toBe(true);
    expect(fiche.paliers[0]!.degats).toEqual([{ formule: "6d8", type: "cold" }]);
  });

  it("un piège posé par le MJ garde sa fiche", () => {
    expect(piegeDeLInstance({ ...glyphe, sort: undefined })).toEqual(piegeSrd("glyph-of-warding"));
  });

  it("une clé inconnue : rien", () => {
    expect(piegeDeLInstance({ ...glyphe, cle: "inconnu" })).toBeNull();
  });
});

describe("gesteDePiege (V4-242)", () => {
  it("reconnaît ce que le moteur des pièges joue seul, et laisse le reste à la lecture ordinaire", () => {
    for (const p of ["je désarme le piège", "J'essaie de désamorcer l'aiguille", "je coupe le fil", "j'efface le glyphe", "je me dégage du filet"]) expect(gesteDePiege(p), p).toBe(true);
    for (const p of ["je me dégage de son étreinte", "je coince la porte", "je crochète le coffre", "je fouille la pièce", "si je désarme le piège"]) expect(gesteDePiege(p), p).toBe(false);
  });
});
