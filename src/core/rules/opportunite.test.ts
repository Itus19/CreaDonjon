import { describe, expect, it } from "vitest";
import {
  sortDeLAllongeSurLeTrajet,
  sortDeLAllongeEnChemin,
  offresOuvertes,
  poserOffre,
  retirerOffre,
  allongeDuPnj,
  attaquantsDOpportunite,
  estRetraite,
  paradeRetourneLeCoup,
  placeDeRecul,
  reactionDeCa,
  reactionLibreCeRound,
  sortDeLAllonge,
  sortDuContact,
} from "./opportunite";
import { EMPTY_TURN_USAGE } from "./rollWindow";
import { RETREAT_VERBS_FR } from "../../i18n/fr";

describe("V4-65 — qui quitte l'allonge", () => {
  it("sur le plan : dedans avant, dehors après", () => {
    expect(sortDeLAllonge({ avant: 1.5, apres: 4, allonge: 1.5 })).toBe(true);
    expect(sortDeLAllonge({ avant: 1.5, apres: 1.5, allonge: 1.5 })).toBe(false);
    expect(sortDeLAllonge({ avant: 4, apres: 8, allonge: 1.5 })).toBe(false);
  });

  it("une allonge de 3 m retient celui qui recule d'une case", () => {
    expect(sortDeLAllonge({ avant: 1.5, apres: 3, allonge: 3 })).toBe(false);
    expect(sortDeLAllonge({ avant: 1.5, apres: 4.5, allonge: 3 })).toBe(true);
  });

  it("une créature posée pile au bord de l'allonge est dedans (arrondi des diagonales)", () => {
    expect(sortDeLAllonge({ avant: 1.5000001, apres: 4, allonge: 1.5 })).toBe(true);
  });

  it("sans plan : passer d'« au contact » à « proche » ou « loin »", () => {
    expect(sortDuContact("engaged", "near")).toBe(true);
    expect(sortDuContact("engaged", "far")).toBe(true);
    expect(sortDuContact("engaged", "engaged")).toBe(false);
    expect(sortDuContact("near", "far")).toBe(false);
  });
});

describe("V4-65 — l'allonge d'un PNJ", () => {
  it("1,5 m par défaut, la plus longue de ses attaques au contact sinon", () => {
    expect(allongeDuPnj([{ name: "Cimeterre", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." }])).toBe(1.5);
    expect(
      allongeDuPnj([
        { name: "Morsure", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage." },
        { name: "Queue", text: "Melee Attack Roll: +6, reach 10 ft. Hit: 7 (1d8 + 3) Bludgeoning damage." },
      ])
    ).toBe(3);
    expect(allongeDuPnj([{ name: "Coutille", text: "Jet d'attaque au corps à corps : +4, allonge 3 m. Touché : 5 (1d10) dégâts tranchants." }])).toBe(3);
    expect(allongeDuPnj([{ name: "Arc", text: "Ranged Attack Roll: +4, range 80/320 ft." }])).toBe(1.5);
  });
});

describe("V4-65 — la réaction d'un participant, une par round", () => {
  it("libre sans usage, prise après un usage ce round, revenue au round suivant", () => {
    expect(reactionLibreCeRound(EMPTY_TURN_USAGE, 2)).toBe(true);
    const prise = { ...EMPTY_TURN_USAGE, reaction_at: "2:0" };
    expect(reactionLibreCeRound(prise, 2)).toBe(false);
    expect(reactionLibreCeRound(prise, 3)).toBe(true);
  });
});

describe("V4-65 — qui porte une attaque d'opportunité", () => {
  const menace = { id: "g", sortDeSonAllonge: true, reactionLibre: true, peutAgir: true, aUneAttaqueAuContact: true };

  it("celui dont on quitte l'allonge, s'il a sa réaction et une arme au contact", () => {
    expect(attaquantsDOpportunite({ menaces: [menace], desengage: false })).toEqual(["g"]);
  });

  it("personne contre qui s'est désengagé (V4-66), ni contre un déplacement forcé", () => {
    expect(attaquantsDOpportunite({ menaces: [menace], desengage: true })).toEqual([]);
    expect(attaquantsDOpportunite({ menaces: [menace], desengage: false, deplaceDeForce: true })).toEqual([]);
  });

  it("ni celui qui a déjà réagi ce round, ni celui qui ne peut pas agir, ni celui qu'on ne quitte pas", () => {
    expect(attaquantsDOpportunite({ menaces: [{ ...menace, reactionLibre: false }], desengage: false })).toEqual([]);
    expect(attaquantsDOpportunite({ menaces: [{ ...menace, peutAgir: false }], desengage: false })).toEqual([]);
    expect(attaquantsDOpportunite({ menaces: [{ ...menace, sortDeSonAllonge: false }], desengage: false })).toEqual([]);
    expect(attaquantsDOpportunite({ menaces: [{ ...menace, aUneAttaqueAuContact: false }], desengage: false })).toEqual([]);
  });

  it("ni celui qui ne voit pas la créature qui part", () => {
    expect(attaquantsDOpportunite({ menaces: [{ ...menace, voit: false }], desengage: false })).toEqual([]);
  });
});

describe("V4-65 — les réactions de bloc de stats qui ajoutent à la CA", () => {
  it("Parade du SRD anglais : +2 contre une attaque au corps à corps, arme en main", () => {
    const r = reactionDeCa([
      { name: "Parry", text: "Trigger: The bandit is hit by a melee attack roll while holding a weapon. Response: The bandit adds 2 to its AC against that attack, possibly causing it to miss." },
    ]);
    expect(r).toEqual({ nom: "Parry", bonus: 2, corpsACorpsSeulement: true, armeEnMain: true });
  });

  it("Parade du SRD français", () => {
    const r = reactionDeCa([
      { name: "Parade", text: "Déclencheur : le bandit est touché par un jet d’attaque de corps à corps alors qu’il tient une arme. Conséquences : le bandit ajoute 2 à sa CA contre cette attaque, ce qui peut la faire rater." },
    ]);
    expect(r).toEqual({ nom: "Parade", bonus: 2, corpsACorpsSeulement: true, armeEnMain: true });
  });

  it("une réaction sans bonus de CA n'est pas une parade", () => {
    expect(reactionDeCa([{ name: "Split", text: "Trigger: The pudding is subjected to Lightning or Slashing damage. Response: It splits into two new puddings." }])).toBeNull();
    expect(reactionDeCa([])).toBeNull();
  });

  it("le bonus retourne un coup qui touchait de peu, jamais un critique", () => {
    expect(paradeRetourneLeCoup({ total: 15, naturel: 12, critRange: 20, ca: 14, bonus: 2 })).toBe(true);
    expect(paradeRetourneLeCoup({ total: 16, naturel: 12, critRange: 20, ca: 14, bonus: 2 })).toBe(false);
    expect(paradeRetourneLeCoup({ total: 13, naturel: 10, critRange: 20, ca: 14, bonus: 2 })).toBe(false);
    expect(paradeRetourneLeCoup({ total: 25, naturel: 20, critRange: 20, ca: 30, bonus: 5 })).toBe(false);
  });
});

describe("V4-65 — la phrase qui fait reculer le personnage", () => {
  it("reconnaît le recul, sans prendre une approche", () => {
    expect(estRetraite("Je recule de quelques pas", RETREAT_VERBS_FR)).toBe(true);
    expect(estRetraite("je m'éloigne du brigand", RETREAT_VERBS_FR)).toBe(true);
    expect(estRetraite("Je bats en retraite vers la porte", RETREAT_VERBS_FR)).toBe(true);
    expect(estRetraite("je romps le contact", RETREAT_VERBS_FR)).toBe(true);
    expect(estRetraite("je m'approche du brigand", RETREAT_VERBS_FR)).toBe(false);
    expect(estRetraite("j'attaque le brigand", RETREAT_VERBS_FR)).toBe(false);
  });

  it("une hypothèse n'est pas un geste", () => {
    expect(estRetraite("si je recule, il me suit ?", RETREAT_VERBS_FR)).toBe(false);
  });
});

describe("V4-65 — où reculer sur le plan", () => {
  const places = [
    { x: 2, y: 0 },
    { x: 4, y: 0 },
    { x: 9, y: 0 },
    { x: 0, y: 1 },
  ];
  it("la place à portée qui l'éloigne le plus de l'ennemi", () => {
    expect(placeDeRecul({ places, depuis: { x: 1, y: 0 }, ennemis: [{ x: 0, y: 0 }], portee: 4.5 })).toEqual({ x: 4, y: 0 });
  });
  it("aucune place qui éloigne : nulle part", () => {
    expect(placeDeRecul({ places: [{ x: 0, y: 1 }], depuis: { x: 1, y: 0 }, ennemis: [{ x: 0, y: 0 }], portee: 4.5 })).toBeNull();
    expect(placeDeRecul({ places, depuis: { x: 1, y: 0 }, ennemis: [], portee: 4.5 })).toBeNull();
  });
});

describe("V4-65 (table, esquisse A) — l'offre d'attaque d'opportunité sur la ligne de qui peut frapper", () => {
  const usage = { ...EMPTY_TURN_USAGE, once: { "regle:chance": "2:0" } };

  it("se pose, datée du tour, sans toucher aux autres usages", () => {
    const apres = poserOffre(usage, "mover-1", "2:3");
    expect(apres.once).toEqual({ "regle:chance": "2:0", "opportunite:mover-1": "2:3" });
    expect(apres.reaction_at).toBeNull();
  });

  it("ne vaut que pour le tour où le pas a eu lieu", () => {
    const u = poserOffre(usage, "a", "2:3");
    expect(offresOuvertes(u.once, "2:3")).toEqual(["a"]);
    expect(offresOuvertes(u.once, "3:0")).toEqual([]);
  });

  it("se retire à la réponse, et la réaction se date quand il frappe", () => {
    const u = poserOffre(usage, "a", "2:3");
    expect(retirerOffre(u, "a").once).toEqual({ "regle:chance": "2:0" });
    expect(retirerOffre(u, "a", "2:3")).toMatchObject({ reaction_at: "2:3", once: { "regle:chance": "2:0" } });
  });

  it("une offre neuve efface celles des tours passés", () => {
    const u = poserOffre(poserOffre(usage, "b", "1:0"), "a", "2:3");
    expect(offresOuvertes(u.once, "2:3")).toEqual(["a"]);
    expect(Object.keys(u.once).filter((k) => k.startsWith("opportunite:"))).toHaveLength(1);
  });
});

describe("V4-65 — le trajet du pas, pas seulement son arrivée", () => {
  const ennemi = { x: 5, y: 5 };
  it("partir de l'allonge vers le dehors : oui", () => {
    expect(sortDeLAllongeEnChemin({ depuis: { x: 6, y: 5 }, vers: { x: 12, y: 5 }, ennemi, allonge: 1.5 })).toBe(true);
  });
  it("traverser l'allonge sans s'y arrêter : oui, on la quitte en sortant de l'autre côté", () => {
    expect(sortDeLAllongeEnChemin({ depuis: { x: 0, y: 5.5 }, vers: { x: 10, y: 5.5 }, ennemi, allonge: 1.5 })).toBe(true);
  });
  it("entrer dans l'allonge et s'y arrêter, ou tourner autour sans en sortir : non", () => {
    expect(sortDeLAllongeEnChemin({ depuis: { x: 0, y: 5 }, vers: { x: 4, y: 5 }, ennemi, allonge: 1.5 })).toBe(false);
    expect(sortDeLAllongeEnChemin({ depuis: { x: 4, y: 5 }, vers: { x: 5, y: 6 }, ennemi, allonge: 1.5 })).toBe(false);
  });
  it("passer loin : non", () => {
    expect(sortDeLAllongeEnChemin({ depuis: { x: 0, y: 0 }, vers: { x: 10, y: 0 }, ennemi, allonge: 1.5 })).toBe(false);
  });
});

describe("V4-65 — le trajet qui contourne le mobilier", () => {
  const ennemi = { x: 5, y: 5 };
  it("un détour qui passe dans l'allonge puis en ressort : oui, même si départ et arrivée sont loin", () => {
    expect(sortDeLAllongeSurLeTrajet({ trajet: [{ x: 0, y: 8 }, { x: 5, y: 6 }, { x: 10, y: 8 }], ennemi, allonge: 1.5 })).toBe(true);
  });
  it("le même départ et la même arrivée, par un détour loin de lui : non", () => {
    expect(sortDeLAllongeSurLeTrajet({ trajet: [{ x: 0, y: 8 }, { x: 5, y: 10 }, { x: 10, y: 8 }], ennemi, allonge: 1.5 })).toBe(false);
  });
});
