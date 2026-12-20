import { describe, expect, it } from "vitest";
import { npcSaveActionFromText } from "./actionsDeSauvegarde";
import { effetDEtatsDuSort } from "./npcSpells";
import { reveilleParUneAction } from "./durableEffects";
import { rollBonus } from "./sheet";
import { objetDeMetal } from "./armesEtArmures";
import { vitesseDeVol } from "./npcPlanMoves";
import { resolveEffectList, type EffectNode } from "./triggers";
import {
  metamorphoseDe,
  vitessesDeLaForme,
  formeDEnvol,
  formeTenue,
  hantiseDe,
  issueDeLaHantise,
  MARQUE_ENTRAVE_PAR_PRISE,
  actionADeclencheur,
  amulettesPortees,
  arbresDuPlan,
  miroirsDuPlan,
  chantEnvoutantDe,
  auraDeTenebresDe,
  zoneDAuraDeTenebres,
  rugissementsDe,
  animationDesArbresDe,
  arbresAAnimer,
  estUnArbreAnime,
  marqueDArbreAnime,
  typeDOrigineDraconique,
  avecOrigineDraconique,
  vueDuCoeurDe,
  cauchemarDe,
  dominationDeLEspritDe,
  effetDeDomination,
  finissentALaMortDe,
  destructionDeMetalDe,
  metauxDuPlan,
  metalARonger,
  issueDuCauchemar,
  elanDIngeniositeDe,
  elanSauveLeJet,
  marqueDeCoeurLu,
  estAttirePar,
  marqueDAttirance,
  criDe,
  hurleEncore,
  marcheDesArbresDe,
  marcheVersLaCible,
  marqueDeCri,
  marquesDeCri,
  consumerLaVieDe,
  disparitionDe,
  fouleeEthereeDe,
  MARQUE_ETHEREE,
  piqueDe,
  sautEthere,
  sautEthereDe,
  antennesDe,
  antennesReflexesDe,
  corrosionApres,
  marqueDAmulette,
  marqueDeProtection,
  objetVisParLesAntennes,
  porteurDeLAmulette,
  protectionDe,
  protectionTenue,
  protectionsDuGardien,
  abriTotalDEngloutissement,
  ddDEvasion,
  evasionAuDesavantage,
  diviser,
  divisionDe,
  divisionDeclenchee,
  doitRegurgiter,
  engloutiPar,
  engloutissementDe,
  projectionDe,
  etatsDeLEngloutie,
  etatsLevesParLaRegurgitation,
  lancerLesDegats,
  priseALaTouche,
  tailleDeLaLigne,
  moulinetDe,
  moulinetDeclenche,
  detournementDe,
  nuageDEncreDe,
  criDeGuerreDe,
  marqueDeCriDeGuerre,
  avantageDuCri,
  cibleDuCri,
  regardDeDebutDeTourDe,
  ramenerDe,
  capaciteJusquAuProchainTourJouee,
  actionsUtiliseesParLaMultiattaque,
  nuageDEncreDeclenche,
  poursuiteDe,
  souffleRepulsifDe,
  souffleEnDeuxTempsDe,
  souffleQuiGeneDe,
  effetDeSouffleDuTexte,
  estRalentiParSouffle,
  issueEnForceAffaiblie,
  deviationDe,
  deviationDeclenchee,
  poursuiteDeclenchee,
  zoneDEncre,
  allieDuDetournement,
} from "./declencheursDeMonstre";

const MORSURE_VER =
  "Melee Attack Roll: +14, reach 10 ft. Hit: 22 (3d8 + 9) Piercing damage. If the target is a Large or smaller creature, it has the Grappled condition (escape DC 19), and it has the Restrained condition until the grapple ends.";
const MORSURE_VER_FR =
  "Corps à corps : +14, allonge 3 m. Touché : 22 (3d8 + 9) dégâts perforants. Si la cible est une créature de taille G ou inférieure, elle subit l’état Agrippé (évasion DD 19), ainsi que l’état Entravé tant qu’elle est Agrippée.";
const ENGLOUTIR_VER =
  "Strength Saving Throw: DC 19, one Large or smaller creature Grappled by the worm (it can have up to three creatures swallowed at a time). Failure: The target is swallowed by the worm, and the Grappled condition ends. A swallowed creature has the Blinded and Restrained conditions, has Total Cover against attacks and other effects outside the worm, and takes 17 (5d6) Acid damage at the start of each of the worm's turns. If the worm takes 30 damage or more on a single turn from a creature inside it, the worm must succeed on a DC 21 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, each of which falls in a space within 5 feet of the worm and has the Prone condition. If the worm dies, any swallowed creature no longer has the Restrained condition and can escape from the corpse using 20 feet of movement, exiting Prone.";
const ENGLOUTIR_BEHIR_FR =
  "JS Dextérité : DD 18, une créature de taille G ou inférieure Agrippée par le béhir (celui-ci ne peut contenir qu’une seule créature engloutie). Échec : le béhir engloutit la cible, qui n’est plus Agrippée. La créature engloutie subit les états Aveuglé et Entravé, bénéficie d’un Abri total contre les attaques et effets émanant de l’extérieur du béhir et subit 21 (6d6) dégâts d’acide au début de chacun des tours du monstre. Si le béhir subit 30 dégâts ou plus lors d’un même tour de la part de la créature engloutie, il doit réussir un jet de sauvegarde de Constitution DD 14 à la fin du tour concerné sous peine de régurgiter la créature, qui se retrouve avec l’état À terre dans un espace situé dans un rayon de 3 m du monstre.";
const ENGLOUTIR_REMORHAZ =
  "Strength Saving Throw: DC 19, one Large or smaller creature Grappled by the remorhaz (it can have up to two creatures swallowed at a time). Failure: The target is swallowed by the remorhaz, and the Grappled condition ends. A swallowed creature has the Blinded and Restrained conditions, it has Total Cover against attacks and other effects outside the remorhaz, and it takes 10 (3d6) Acid damage plus 10 (3d6) Fire damage at the start of each of the remorhaz's turns. If the remorhaz takes 30 damage or more on a single turn from a creature inside it, the remorhaz must succeed on a DC 15 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures.";
const DIVISION =
  "Trigger: While the pudding is Large or Medium and has 10+ Hit Points, it becomes Bloodied or is subjected to Lightning or Slashing damage. Response: The pudding splits into two new Black Puddings. Each new pudding is one size smaller than the original pudding and acts on its Initiative. The original pudding's Hit Points are divided evenly between the new puddings (round down).";
const DIVISION_FR =
  "Déclencheur : alors que le pouding est de taille G ou M et dispose d’au moins 10 points de vie, il se retrouve En péril ou subit des dégâts de foudre ou tranchants. Conséquences : le pouding se scinde en deux nouveaux poudings noirs. Chaque nouveau pouding présente une catégorie de taille de moins que le pouding dont il est issu et agit au même rang d’Initiative.";

const bonus = (name: string, text: string, id?: string) => ({ name, text, ...(id ? { id } : {}), play: { cost: "bonus" as const } });

describe("V4-142 — l'empoignade à la touche, sous condition de taille", () => {
  it("lit la taille, le DD d'évasion et l'entrave tant que dure la prise (anglais, français)", () => {
    expect(priseALaTouche(MORSURE_VER)).toEqual({ tailleMax: "large", dd: 19, entrave: true });
    expect(priseALaTouche(MORSURE_VER_FR)).toEqual({ tailleMax: "large", dd: 19, entrave: true });
  });
  it("sans entrave, ou entravé par la phrase suivante (crocodile)", () => {
    expect(priseALaTouche("Melee Attack Roll: +5, reach 5 ft. Hit: 10 (2d6 + 3) Slashing damage. If the target is a Large or smaller creature, it has the Grappled condition (escape DC 13).")).toEqual({ tailleMax: "large", dd: 13, entrave: false });
    expect(
      priseALaTouche("Melee Attack Roll: +4, reach 5 ft. Hit: 6 (1d8 + 2) Piercing damage. If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 12). While Grappled, the target has the Restrained condition.")
    ).toEqual({ tailleMax: "medium", dd: 12, entrave: true });
  });
  it("sans condition de taille (« The target has the Grappled condition … from one of ten tentacles »)", () => {
    expect(priseALaTouche("Melee Attack Roll: +17, reach 30 ft. Hit: 24 (4d6 + 10) Bludgeoning damage. The target has the Grappled condition (escape DC 20) from one of ten tentacles, and it has the Restrained condition until the grapple ends.")).toEqual({
      tailleMax: null,
      dd: 20,
      entrave: true,
    });
  });
  it("rien quand la touche n'empoigne pas", () => {
    expect(priseALaTouche("Melee Attack Roll: +14, reach 10 ft. Hit: 16 (2d6 + 9) Piercing damage plus 35 (10d6) Poison damage.")).toBeNull();
  });
  it("le DD d'évasion d'une fiche : le plus haut de ses actions", () => {
    expect(ddDEvasion([{ name: "Bite", text: MORSURE_VER }, { name: "Tail", text: "Hit: 3 (1d6) Bludgeoning damage." }])).toBe(19);
    expect(ddDEvasion([{ name: "Morsure", text: MORSURE_VER_FR }])).toBe(19);
    // V4-196 : l'Engluage de la mimique se défait au désavantage.
    expect(evasionAuDesavantage([{ text: "A Huge or smaller creature adhered to the mimic has the Grappled condition (escape DC 13). Ability checks made to escape this grapple have Disadvantage." }])).toBe(true);
    expect(evasionAuDesavantage([{ text: "Une créature à laquelle la mimique adhère subit l’état Agrippé (évasion DD 13). Les tests de caractéristique visant à s’extraire de cette prise subissent le Désavantage." }])).toBe(true);
    expect(evasionAuDesavantage([{ name: "Morsure", text: MORSURE_VER }])).toBe(false);
    expect(ddDEvasion([{ name: "Tail", text: "Hit: 3 (1d6) Bludgeoning damage." }])).toBeNull();
  });
});

describe("V4-142 — engloutir (ver pourpre, béhir, remorhaz, tarasque)", () => {
  it("lit l'action bonus du ver pourpre", () => {
    expect(engloutissementDe([bonus("Swallow", ENGLOUTIR_VER, "swallow")])).toEqual({
      nom: "Swallow",
      ability: "str",
      dd: 19,
      tailleMax: "large",
      max: 3,
      degats: [{ count: 5, faces: 6, bonus: 0, type: "acid" }],
      seuil: 30,
      ddRegurgiter: 21,
    });
  });
  it("lit la traduction française du béhir (une seule créature, Dextérité)", () => {
    expect(engloutissementDe([bonus("Engloutissement", ENGLOUTIR_BEHIR_FR, "swallow")])).toMatchObject({ ability: "dex", dd: 18, tailleMax: "large", max: 1, degats: [{ count: 6, faces: 6, bonus: 0, type: "acid" }], seuil: 30, ddRegurgiter: 14 });
  });
  it("deux types de dégâts (remorhaz)", () => {
    expect(engloutissementDe([bonus("Swallow", ENGLOUTIR_REMORHAZ)])?.degats).toEqual([
      { count: 3, faces: 6, bonus: 0, type: "acid" },
      { count: 3, faces: 6, bonus: 0, type: "fire" },
    ]);
  });
  it("seulement en action bonus : l'action de la grenouille géante n'en est pas une", () => {
    expect(engloutissementDe([{ name: "Swallow", text: ENGLOUTIR_VER, play: { cost: "action" } }])).toBeNull();
    expect(engloutissementDe([{ name: "Bite", text: MORSURE_VER, play: { cost: "bonus" } }])).toBeNull();
  });
  it("les états de l'engloutie, sa marque, et ce que la régurgitation lève", () => {
    const etats = etatsDeLEngloutie("ligne-ver");
    expect(etats).toEqual(["blinded", "restrained", "englouti_par:ligne-ver"]);
    expect(engloutiPar(["prone", ...etats])).toBe("ligne-ver");
    expect(engloutiPar(["prone"])).toBeNull();
    expect(etatsLevesParLaRegurgitation(["poisoned", ...etats, MARQUE_ENTRAVE_PAR_PRISE])).toEqual(["blinded", "restrained", "englouti_par:ligne-ver", MARQUE_ENTRAVE_PAR_PRISE]);
  });
  it("l'abri total : l'engloutie ne vise que le ver, et seul le ver l'atteint", () => {
    const dedans = { id: "pj", conditions: etatsDeLEngloutie("ver") };
    const ver = { id: "ver", conditions: [] };
    const dehors = { id: "gobelin", conditions: [] };
    expect(abriTotalDEngloutissement(dedans, ver)).toBe(false);
    expect(abriTotalDEngloutissement(ver, dedans)).toBe(false);
    expect(abriTotalDEngloutissement(dedans, dehors)).toBe(true);
    expect(abriTotalDEngloutissement(dehors, dedans)).toBe(true);
    expect(abriTotalDEngloutissement(dehors, ver)).toBe(false);
  });
  it("régurgiter : 30 dégâts ou plus depuis l'intérieur dans le tour", () => {
    expect(doitRegurgiter({ pvAvant: 200, pvApres: 170, seuil: 30 })).toBe(true);
    expect(doitRegurgiter({ pvAvant: 200, pvApres: 171, seuil: 30 })).toBe(false);
  });
  it("les dés de l'acide, lancés par le générateur donné", () => {
    const rng = { nextInt: () => 2 }; // chaque dé fait 3
    expect(lancerLesDegats([{ count: 5, faces: 6, bonus: 0, type: "acid" }, { count: 1, faces: 6, bonus: 1, type: "fire" }], rng)).toEqual([
      { type: "acid", montant: 15 },
      { type: "fire", montant: 4 },
    ]);
  });
});

describe("V4-142 — se fractionner (pouding noir, gelée ocre)", () => {
  const reaction = (text: string) => ({ name: "Split", text, id: "split", play: { cost: "reaction" as const } });
  it("lit le déclencheur, anglais et français", () => {
    expect(divisionDe([reaction(DIVISION)])).toEqual({ nom: "Split", pvMin: 10, tailles: ["large", "medium"], types: ["lightning", "slashing"], enPeril: true });
    expect(divisionDe([{ ...reaction(DIVISION_FR), name: "Division" }])).toEqual({ nom: "Division", pvMin: 10, tailles: ["large", "medium"], types: ["lightning", "slashing"], enPeril: true });
    expect(divisionDe([{ name: "Parry", text: "Trigger: hit. Response: +2 AC." }])).toBeNull();
  });
  const profil = divisionDe([reaction(DIVISION)])!;
  it("se déclenche en péril, ou sous la foudre ou le tranchant, assez grand et assez vif", () => {
    expect(divisionDeclenchee(profil, { taille: "large", pv: 34, pvMax: 68, subis: [] })).toBe(true);
    expect(divisionDeclenchee(profil, { taille: "large", pv: 60, pvMax: 68, subis: ["slashing"] })).toBe(true);
    expect(divisionDeclenchee(profil, { taille: "large", pv: 60, pvMax: 68, subis: ["fire"] })).toBe(false);
    expect(divisionDeclenchee(profil, { taille: "small", pv: 30, pvMax: 68, subis: ["slashing"] })).toBe(false);
    expect(divisionDeclenchee(profil, { taille: "medium", pv: 9, pvMax: 30, subis: ["slashing"] })).toBe(false);
  });
  it("deux nouvelles créatures, chacune la moitié des PV (arrondie en dessous), d'une taille de moins", () => {
    expect(diviser({ pv: 41, taille: "large" })).toEqual({ pv: 20, taille: "medium" });
    expect(diviser({ pv: 20, taille: "medium" })).toEqual({ pv: 10, taille: "small" });
  });
  it("la taille d'une ligne : sa marque, sinon celle de sa fiche", () => {
    expect(tailleDeLaLigne(["taille:medium"], "Large")).toBe("medium");
    expect(tailleDeLaLigne([], "Large")).toBe("large");
  });
});

describe("V4-142 — le relevé de couverture", () => {
  it("engloutir et se fractionner sont jouées", () => {
    expect(actionADeclencheur({ name: "Swallow", text: ENGLOUTIR_VER, play: { cost: "bonus" } })).toBe(true);
    expect(actionADeclencheur({ name: "Split", text: DIVISION, play: { cost: "reaction" } })).toBe(true);
    // V4-184 : la multiattaque par tête de l'hydre, celle de l'esprit draconique, la forme hybride des lycanthropes.
    expect(actionADeclencheur({ name: "Multiattack", text: "The hydra makes as many Bite attacks as it has heads." })).toBe(true);
    expect(actionADeclencheur({ name: "Multiattack", text: "The spirit makes a number of Rend attacks equal to half the spell's level (round down), and it uses Breath Weapon." })).toBe(true);
    expect(actionADeclencheur({ name: "Shape-Shift", text: "The wererat shape-shifts into a Medium rat-humanoid hybrid or a Small rat, or it returns to its true humanoid form." })).toBe(true);
    expect(actionADeclencheur({ name: "Shape-Shift", text: "The imp shape-shifts.", play: { cost: "action" } })).toBe(false);
  });
});

const MOULINET_GNOLL = "Immediately after dealing damage to a creature that is already Bloodied, the gnoll moves up to half its Speed, and it makes one Rend attack.";
const MOULINET_HYENE = "Immediately after dealing damage to a creature that was already Bloodied, the hyena can move up to half its Speed, and it makes one Bite attack.";
const MOULINET_FR = "Juste après avoir infligé des dégâts à une créature déjà En péril, le gnoll se déplace d’une distance maximale égale à la moitié de sa Vitesse et effectue une attaque de Déchirure.";
const DETOURNER =
  "Trigger: A creature the goblin can see makes an attack roll against it. Response: The goblin chooses a Small or Medium ally within 5 feet of itself. The goblin and that ally swap places, and the ally becomes the target of the attack instead.";
const DETOURNER_FR =
  "Déclencheur : une créature que le gobelin peut voir effectue un jet d’attaque contre lui. Conséquences : le gobelin choisit un allié de taille P ou M situé dans un rayon de 1,50 m de lui. Le gobelin et cet allié échangent leur place, et l’allié devient la cible de l’attaque.";

describe("V4-176 — le Moulinet (gnoll, hyène géante)", () => {
  it("lit l'attaque nommée, la moitié de la Vitesse et l'usage (anglais, français)", () => {
    expect(moulinetDe([bonus("Rampage (1/Day)", MOULINET_GNOLL)])).toEqual({ nom: "Rampage (1/Day)", usage: "rampage", attaque: "Rend", fractionDeVitesse: 0.5 });
    expect(moulinetDe([bonus("Rampage (1/Day)", MOULINET_HYENE)])).toMatchObject({ attaque: "Bite" });
    expect(moulinetDe([bonus("Déchaînement (1/jour)", MOULINET_FR)])).toMatchObject({ attaque: "Déchirure", usage: "dechainement" });
    expect(moulinetDe([{ name: "Rampage", text: MOULINET_GNOLL, play: { cost: "action" } }])).toBeNull();
  });
  it("se déclenche sur des dégâts portés à une créature déjà En péril avant le coup", () => {
    expect(moulinetDeclenche({ pvAvant: 10, pvMax: 20, degats: 3 })).toBe(true);
    expect(moulinetDeclenche({ pvAvant: 11, pvMax: 20, degats: 8 })).toBe(false);
    expect(moulinetDeclenche({ pvAvant: 5, pvMax: 20, degats: 0 })).toBe(false);
    expect(moulinetDeclenche({ pvAvant: 0, pvMax: 20, degats: 4 })).toBe(false);
  });
});

describe("V4-176 — Détourner l'attaque (chef gobelin)", () => {
  it("lit les tailles de l'allié et la portée (anglais, français)", () => {
    expect(detournementDe([{ name: "Redirect Attack", text: DETOURNER, play: { cost: "reaction" } }])).toEqual({ nom: "Redirect Attack", tailles: ["small", "medium"], metres: 1.5 });
    expect(detournementDe([{ name: "Détourner l'attaque", text: DETOURNER_FR }])).toEqual({ nom: "Détourner l'attaque", tailles: ["small", "medium"], metres: 1.5 });
    expect(detournementDe([{ name: "Parry", text: "Trigger: hit. Response: +2 AC." }])).toBeNull();
  });
  const profil = detournementDe([{ name: "Redirect Attack", text: DETOURNER }])!;
  it("choisit un allié debout, assez petit, à portée : le plus d'PV d'abord", () => {
    const allies = [
      { id: "a", taille: "small" as const, pv: 5, distance: 1.5 },
      { id: "b", taille: "medium" as const, pv: 9, distance: 1.5 },
      { id: "c", taille: "large" as const, pv: 30, distance: 1.5 },
      { id: "d", taille: "small" as const, pv: 20, distance: 6 },
      { id: "e", taille: "small" as const, pv: 0, distance: 1 },
      { id: "f", taille: null, pv: 15, distance: null },
    ];
    expect(allieDuDetournement(profil, allies)?.id).toBe("f");
    expect(allieDuDetournement(profil, allies.slice(0, 5))?.id).toBe("b");
    expect(allieDuDetournement(profil, allies.slice(2, 5))).toBeNull();
  });
  it("le relevé de couverture les compte jouées", () => {
    expect(actionADeclencheur({ name: "Redirect Attack", text: DETOURNER, play: { cost: "reaction" } })).toBe(true);
    expect(actionADeclencheur(bonus("Rampage (1/Day)", MOULINET_GNOLL))).toBe(true);
    const effroi = "Wisdom Saving Throw: DC 10, one creature within 20 feet. Failure: The target has the Frightened condition. At the end of each of its turns, the target repeats the save, ending the effect on itself on a success. After 1 minute, it succeeds automatically.";
    expect(actionADeclencheur({ name: "Scare (1/Day)", text: effroi })).toBe(true);
    // Sans usage borné, le tour solo ne la choisit pas encore.
    expect(actionADeclencheur({ name: "Scare", text: effroi })).toBe(false);
  });
});

describe("V4-184 — Nuage d'encre", () => {
  const geante = {
    name: "Ink Cloud (1/Day)",
    text: "Trigger: The octopus takes damage while underwater. Response: The octopus releases ink that fills a 10-foot Cube centered on itself, and the octopus moves up to its Swim Speed. The Cube is Heavily Obscured for 1 minute or until a strong current or similar effect disperses the ink.",
  };
  const petite = {
    name: "Ink Cloud (1/Day)",
    text: "Trigger: A creature ends its turn within 5 feet of the octopus while underwater. Response: The octopus releases ink that fills a 5-foot Cube centered on itself, and the octopus moves up to its Swim Speed. The Cube is Heavily Obscured for 1 minute or until a strong current or similar effect disperses the ink.",
  };
  const fr = {
    name: "Nuage d’encre (1/jour)",
    text: "Déclencheur : la pieuvre subit des dégâts alors qu’elle est sous l’eau. Conséquences : la pieuvre libère de l’encre qui remplit un Cube de 3 m centré sur elle, et elle se déplace dans les limites de sa Vitesse de nage. Le Cube constitue une zone à Visibilité nulle pendant 1 minute.",
  };

  it("lit le déclencheur, le côté du Cube et l'usage, en anglais comme en français", () => {
    expect(nuageDEncreDe([geante])).toEqual({ nom: geante.name, declencheur: "degats", cote: 3, usage: "ink-cloud" });
    expect(nuageDEncreDe([petite])).toMatchObject({ declencheur: "fin_de_tour_au_contact", cote: 1.5 });
    expect(nuageDEncreDe([fr])).toMatchObject({ declencheur: "degats", cote: 3 });
    expect(nuageDEncreDe([{ name: "Parry", text: "Trigger: hit. Response: +2 AC." }])).toBeNull();
    expect(actionADeclencheur(geante)).toBe(true);
  });

  it("part sous l'eau seulement, sur son déclencheur", () => {
    const g = nuageDEncreDe([geante])!;
    const p = nuageDEncreDe([petite])!;
    expect(nuageDEncreDeclenche(g, { sousLEau: true, blessee: true, pjAuContact: false })).toBe(true);
    expect(nuageDEncreDeclenche(g, { sousLEau: false, blessee: true, pjAuContact: true })).toBe(false);
    expect(nuageDEncreDeclenche(g, { sousLEau: true, blessee: false, pjAuContact: true })).toBe(false);
    expect(nuageDEncreDeclenche(p, { sousLEau: true, blessee: false, pjAuContact: true })).toBe(true);
  });

  it("la zone : un Cube à Visibilité nulle posé par son objet", () => {
    expect(zoneDEncre(3)).toEqual({ area: { shape: "cube", size: 3, origin: "point" }, anchor: "spell_object", affects: "all", scene: { obscured: "heavy" } });
  });
});

describe("V4-184 — ce que la multiattaque utilise en plus", () => {
  const noms = ["Multiattack", "Rotting Fist", "Dreadful Glare", "Channel Negative Energy"];
  it("« and uses Dreadful Glare », pas une alternative", () => {
    expect(actionsUtiliseesParLaMultiattaque("The mummy makes two Rotting Fist attacks and uses Dreadful Glare.", noms)).toEqual(["Dreadful Glare"]);
    expect(actionsUtiliseesParLaMultiattaque("The mummy makes one Rotting Fist or Channel Negative Energy attack, and it uses Dreadful Glare.", noms)).toEqual(["Dreadful Glare"]);
    // V4-184 : « uses either … or … if available ».
    expect(actionsUtiliseesParLaMultiattaque("The aboleth makes two Tentacle attacks and uses either Consume Memories or Dominate Mind if available.", ["Tentacle", "Consume Memories", "Dominate Mind (2/Day)"])).toEqual(["Consume Memories", "Dominate Mind (2/Day)"]);
    expect(npcSaveActionFromText({ name: "Consume Memories", text: "Intelligence Saving Throw: DC 16, one creature within 30 feet that is Charmed or Grappled by the aboleth. Failure: 10 (3d6) Psychic damage." }, { repetee: true, tours: true })?.proies).toEqual({ etats: ["charmed", "grappled"], portee: 9 });
    expect(actionsUtiliseesParLaMultiattaque("The devil makes two Chain attacks.", noms)).toEqual([]);
  });
});

describe("V4-184 — le relevé compte les capacités « jusqu'au prochain tour » que le solo joue", () => {
  const regard = { name: "Dreadful Glare", text: "Wisdom Saving Throw: DC 11, one creature the mummy can see within 60 feet. Failure: The target has the Frightened condition until the end of the mummy's next turn. Success: The target is immune to this mummy's Dreadful Glare for 24 hours." };
  it("citée par la multiattaque, oui ; seule, choisie comme action sans borne, non", () => {
    const multi = { name: "Multiattack", text: "The mummy makes two Rotting Fist attacks and uses Dreadful Glare." };
    expect(capaciteJusquAuProchainTourJouee(regard, [multi, regard])).toBe(true);
    expect(capaciteJusquAuProchainTourJouee(regard, [regard])).toBe(false);
    expect(capaciteJusquAuProchainTourJouee({ ...regard, play: { cost: "bonus" } }, [regard])).toBe(true);
  });
});

describe("V4-184 — Regard troublant et Ramener", () => {
  it("le Regard troublant : sa portée et sa sauvegarde, l'état jusqu'à la fin du tour, l'immunité", () => {
    const r = regardDeDebutDeTourDe([
      {
        name: "Unnerving Gaze",
        text: "Trigger: A creature the devil can see starts its turn within 30 feet of the devil and can see the devil. Response--Wisdom Saving Throw: DC 15, the triggering creature. Failure: The target has the Frightened condition until the end of its turn. Success: The target is immune to this devil's Unnerving Gaze for 24 hours.",
      },
    ]);
    expect(r).toEqual({ nom: "Unnerving Gaze", metres: 9, sauvegarde: { name: "Unnerving Gaze", ability: "wis", dc: 15, zone: null, failDamage: null, failCondition: "frightened", halfOnSuccess: false, jusquAuProchainTour: true, immunite: true } });
  });

  it("Ramener : l'ettercap tire une créature entravée par sa toile, l'enlaceur toutes celles qu'il empoigne", () => {
    expect(ramenerDe([{ name: "Reel", text: "The ettercap pulls one creature within 30 feet of itself that is Restrained by its Web Strand up to 25 feet straight toward itself.", play: { cost: "bonus" } }])).toEqual({
      nom: "Reel", metres: 7.5, etat: "restrained", toutes: false, portee: 9, cout: "bonus",
    });
    expect(ramenerDe([{ name: "Reel", text: "The roper pulls each creature Grappled by it up to 30 feet straight toward it." }])).toMatchObject({ metres: 9, etat: "grappled", toutes: true, portee: null, cout: "multiattaque" });
    expect(actionADeclencheur({ name: "Reel", text: "The roper pulls each creature Grappled by it up to 30 feet straight toward it." })).toBe(true);
  });
});

describe("V4-184 — Cri de guerre du géant du givre", () => {
  const cri = { name: "War Cry (Recharge 5-6)", text: "The giant or one creature of its choice that can see or hear it gains 16 (2d10 + 5) Temporary Hit Points and has Advantage on attack rolls until the start of the giant's next turn." };
  it("lit ses PV temporaires et sa recharge", () => {
    expect(criDeGuerreDe([cri])).toEqual({ nom: cri.name, usage: "war-cry", pvTemporaires: { count: 2, faces: 10, bonus: 5 } });
    expect(actionADeclencheur(cri)).toBe(true);
  });
  it("la marque, et à qui crier", () => {
    expect(avantageDuCri([marqueDeCriDeGuerre("g")])).toBe(true);
    expect(avantageDuCri(["prone"])).toBe(false);
    const lui = { id: "g", pv: 100, pvTemporaires: 0, auContact: true };
    expect(cibleDuCri(lui, [])?.id).toBe("g");
    const allies = [
      { id: "a", pv: 10, pvTemporaires: 0, auContact: true },
      { id: "b", pv: 30, pvTemporaires: 0, auContact: false },
      { id: "c", pv: 20, pvTemporaires: 0, auContact: true },
    ];
    expect(cibleDuCri({ ...lui, pvTemporaires: 5 }, allies)?.id).toBe("c");
  });
});

describe("V4-184 — Poursuite du nalfeshnie", () => {
  const POURSUITE = {
    name: "Pursuit",
    text: "Trigger: Another creature the nalfeshnee can see ends its move within 120 feet of the nalfeshnee. Response: The nalfeshnee uses Teleport, but its destination space must be within 10 feet of the triggering creature.",
  };
  const TELEPORT = { name: "Teleport", text: "The nalfeshnee teleports up to 120 feet to an unoccupied space it can see." };

  it("lit la portée du déclencheur, celle du Téléport et la distance d'arrivée", () => {
    expect(poursuiteDe([POURSUITE], [TELEPORT])).toEqual({ nom: "Pursuit", portee: 36, saut: 36, pres: 3 });
    expect(poursuiteDe([POURSUITE], [{ ...TELEPORT, text: "The demon teleports up to 60 feet." }])?.saut).toBe(18);
    expect(poursuiteDe([TELEPORT], [])).toBeNull();
    expect(actionADeclencheur(POURSUITE)).toBe(true);
  });

  it("se déclenche à portée, vu, réaction libre, s'il n'est pas déjà à 3 m", () => {
    const p = poursuiteDe([POURSUITE], [TELEPORT])!;
    expect(poursuiteDeclenchee(p, { distance: 20, voit: true, reactionLibre: true })).toBe(true);
    expect(poursuiteDeclenchee(p, { distance: 2, voit: true, reactionLibre: true })).toBe(false);
    expect(poursuiteDeclenchee(p, { distance: 37, voit: true, reactionLibre: true })).toBe(false);
    expect(poursuiteDeclenchee(p, { distance: 20, voit: false, reactionLibre: true })).toBe(false);
    expect(poursuiteDeclenchee(p, { distance: 20, voit: true, reactionLibre: false })).toBe(false);
  });
});

describe("V4-184 — Dévier le projectile du géant de pierre", () => {
  const DEVIER = {
    name: "Deflect Missile (Recharge 5-6)",
    text: "Trigger: The giant is hit by a ranged attack roll and takes Bludgeoning, Piercing, or Slashing damage from it. Response: The giant reduces the damage it takes from the attack by 11 (1d10 + 6), and if that damage is reduced to 0, the giant can redirect some of the attack's force. Dexterity Saving Throw: DC 17, one creature the giant can see within 60 feet. Failure: 11 (1d10 + 6) Force damage.",
  };

  it("lit la recharge, les types déviés, la réduction et le renvoi", () => {
    expect(deviationDe([DEVIER])).toEqual({
      nom: "Deflect Missile (Recharge 5-6)",
      usage: "deflect-missile",
      types: ["bludgeoning", "piercing", "slashing"],
      reduction: { count: 1, faces: 10, bonus: 6, type: "" },
      renvoi: { ability: "dex", dd: 17, metres: 18, degats: { count: 1, faces: 10, bonus: 6, type: "force" } },
    });
    expect(actionADeclencheur(DEVIER)).toBe(true);
    expect(deviationDe([{ name: "Parry", text: "Trigger: hit by a melee attack. Response: +2 AC." }])).toBeNull();
  });

  it("seulement un tir qui touche, dans un type dévié", () => {
    const p = deviationDe([DEVIER])!;
    expect(deviationDeclenchee(p, { aDistance: true, type: "piercing", degats: 8 })).toBe(true);
    expect(deviationDeclenchee(p, { aDistance: false, type: "piercing", degats: 8 })).toBe(false);
    expect(deviationDeclenchee(p, { aDistance: true, type: "fire", degats: 8 })).toBe(false);
    expect(deviationDeclenchee(p, { aDistance: true, type: null, degats: 8 })).toBe(false);
  });
});

describe("V4-184 — le Souffle répulsif des dragons de bronze", () => {
  const MULTI = { name: "Multiattack", text: "The dragon makes three Rend attacks. It can replace one attack with a use of Repulsion Breath." };
  const SOUFFLE = { name: "Repulsion Breath", text: "Strength Saving Throw: DC 19, each creature in a 30-foot Cone. Failure: The target is pushed up to 60 feet straight away from the dragon and has the Prone condition." };

  it("lit la poussée et l'état À terre ; dans la multiattaque, ou en action entière (dragonnet)", () => {
    expect(souffleRepulsifDe([MULTI, SOUFFLE])).toEqual({
      cap: { name: "Repulsion Breath", ability: "str", dc: 19, zone: { shape: "cone", size: 9, origin: "self" }, failDamage: null, failCondition: "prone", halfOnSuccess: false, pousse: 18 },
      dansLaMultiattaque: true,
    });
    expect(souffleRepulsifDe([{ ...MULTI, text: "The dragon makes two Rend attacks." }, SOUFFLE])?.dansLaMultiattaque).toBe(false);
    expect(actionADeclencheur(SOUFFLE)).toBe(true);
  });

  it("sans l'option, la sauvegarde ne se lit pas à moitié (la table n'a pas la poussée)", () => {
    expect(npcSaveActionFromText(SOUFFLE)).toBeNull();
  });
});

describe("V4-184 — les souffles en deux temps des dragons métalliques", () => {
  const SOMMEIL = { name: "Sleep Breath", text: "Constitution Saving Throw: DC 11, each creature in a 15-foot Cone. Failure: The target has the Incapacitated condition until the end of its next turn, at which point it repeats the save. Second Failure: The target has the Unconscious condition for 1 minute. This effect ends for the target if it takes damage or a creature within 5 feet of it takes an action to wake it." };
  const PARALYSIE = { name: "Paralyzing Breath", text: "Constitution Saving Throw: DC 13, each creature in a 15-foot Cone. First Failure: The target has the Incapacitated condition until the end of its next turn, when it repeats the save. Second Failure: The target has the Paralyzed condition, and it repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically." };

  it("Sommeil : Neutralisé, puis Inconscient 1 minute, réveillé par des dégâts", () => {
    expect(souffleEnDeuxTempsDe([SOMMEIL])).toEqual({
      cap: { name: "Sleep Breath", ability: "con", dc: 11, zone: { shape: "cone", size: 4.5, origin: "self" }, failDamage: null, failCondition: "incapacitated", halfOnSuccess: false, repetee: true, aggrave: { conditions: ["unconscious"], repeat: false, rounds: 10, endsOnDamage: true } },
      dansLaMultiattaque: false,
    });
  });

  it("Paralysie : Neutralisé, puis Paralysé, sauvegarde refaite chaque tour, 1 minute au plus ; dans la multiattaque", () => {
    const lu = souffleEnDeuxTempsDe([{ name: "Multiattack", text: "The dragon makes three Rend attacks. It can replace one attack with a use of Paralyzing Breath." }, PARALYSIE]);
    expect(lu?.cap.aggrave).toEqual({ conditions: ["paralyzed"], repeat: true, rounds: 10, endsOnDamage: false });
    expect(lu?.dansLaMultiattaque).toBe(true);
    expect(actionADeclencheur(PARALYSIE)).toBe(true);
  });
});

describe("V4-184 — les souffles qui gênent (Lenteur du cuivre, Affaiblissement de l'or)", () => {
  const LENTEUR = { name: "Slowing Breath", text: "Constitution Saving Throw: DC 18, each creature in a 60-foot Cone. Failure: The target can't take Reactions; its Speed is halved; and it can take either an action or a Bonus Action on its turn, not both. This effect lasts until the end of its next turn." };
  const AFFAIBLISSEMENT = { name: "Weakening Breath", text: "Strength Saving Throw: DC 21, each creature that isn't currently affected by this breath in a 60-foot Cone. Failure: The target has Disadvantage on Strength-based D20 Tests and subtracts 3 (1d6) from its damage rolls. It repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically." };

  it("Lenteur : vitesse moitié, ni réaction ni action et action bonus, jusqu'à la fin de son prochain tour", () => {
    const lu = souffleQuiGeneDe([{ name: "Multiattack", text: "The dragon makes three Rend attacks. It can replace one attack with a use of Slowing Breath." }, LENTEUR]);
    expect(lu?.cap).toEqual({ name: "Slowing Breath", ability: "con", dc: 18, zone: { shape: "cone", size: 18, origin: "self" }, failDamage: null, failCondition: "ralenti_par_souffle", halfOnSuccess: false });
    expect(lu?.dansLaMultiattaque).toBe(true);
    expect(lu?.effet).toEqual({ marque: "ralenti_par_souffle", modifiers: [{ target: "speed_halved", op: "set", value: 1 }], restrictions: ["no_reaction", "one_thing_per_turn"], finDeSonProchainTour: true, repete: false, rounds: null });
    expect(actionADeclencheur(LENTEUR)).toBe(true);
  });

  it("Affaiblissement : désavantage aux tests de Force, -3 aux dégâts, sauvegarde refaite, 1 minute au plus", () => {
    const lu = souffleQuiGeneDe([AFFAIBLISSEMENT]);
    expect(lu?.cap.ability).toBe("str");
    expect(lu?.dansLaMultiattaque).toBe(false);
    expect(lu?.effet.modifiers).toEqual([
      { target: "save.str", op: "disadvantage" },
      { target: "check.str", op: "disadvantage" },
      { target: "attack.weapon.str", op: "disadvantage" },
      { target: "damage", op: "add", value: -3 },
    ]);
    expect(lu?.effet.repete).toBe(true);
    expect(lu?.effet.rounds).toBe(10);
  });

  it("un autre souffle n'en est pas un", () => {
    expect(effetDeSouffleDuTexte("Dexterity Saving Throw: DC 18, each creature in a 60-foot Line. Failure: 54 (12d8) Acid damage. Success: Half damage.")).toBeNull();
    expect(souffleQuiGeneDe([{ name: "Acid Breath (Recharge 5–6)", text: "Dexterity Saving Throw: DC 18, each creature in a 60-foot Line. Failure: 54 (12d8) Acid damage." }])).toBeNull();
  });

  it("l'effet tenu : la marque, les briques, et sa durée sur qui le porte", () => {
    const lent = effetDEtatsDuSort({ sortKey: "slowing-breath", nom: "Slowing Breath", etats: ["ralenti_par_souffle"], concentration: false, repete: null, lanceurId: "d", porteur: "pj", round: 1, modifiers: [{ target: "speed_halved", op: "set", value: 1 }], restrictions: ["no_reaction"], finDuProchainTourDuPorteur: true });
    expect(lent.modifiers).toEqual([{ target: "speed_halved", op: "set", value: 1 }]);
    expect(lent.restrictions).toEqual(["no_reaction"]);
    expect(lent.untilTurnEnd).toEqual({ actor: "pj", left: 2 });
    const faible = effetDEtatsDuSort({ sortKey: "weakening-breath", nom: "Weakening Breath", etats: ["affaibli_par_souffle"], concentration: false, repete: { ability: "str", dc: 21 }, lanceurId: "d", porteur: "participant:x", round: 1, rounds: 10 });
    expect(faible.remainingRounds).toBe(10);
    expect(faible.untilTurnEnd).toBeNull();
  });
});

describe("V4-184 — ce que les PNJ lisent des souffles qui gênent", () => {
  it("la marque de lenteur se lit sur la ligne", () => {
    expect(estRalentiParSouffle(["ralenti_par_souffle"])).toBe(true);
    expect(estRalentiParSouffle(["prone"])).toBe(false);
  });
  it("un sommeil que des dégâts font tomber se secoue par une action ; une inconscience d'autre sorte, non", () => {
    expect(reveilleParUneAction({ conditions: ["unconscious"], endsOn: [{ event: "damage_taken", subject: "bearer" }] })).toBe(true);
    expect(reveilleParUneAction({ conditions: ["unconscious"], endsOn: [] })).toBe(false);
    expect(reveilleParUneAction({ conditions: ["incapacitated"], endsOn: [{ event: "damage_taken", subject: "bearer" }] })).toBe(false);
  });
});

describe("V4-184 — le désavantage en Force de l'Affaiblissement", () => {
  it("un test ou une sauvegarde de Force d'un PNJ affaibli : désavantage, annulé par un avantage, l'échec d'office reste", () => {
    const etats = ["affaibli_par_souffle"];
    expect(issueEnForceAffaiblie(null, "str", etats)).toBe("disadvantage");
    expect(issueEnForceAffaiblie("normal", "str", etats)).toBe("disadvantage");
    expect(issueEnForceAffaiblie("advantage", "str", etats)).toBe("normal");
    expect(issueEnForceAffaiblie("fail", "str", etats)).toBe("fail");
    expect(issueEnForceAffaiblie(null, "dex", etats)).toBeNull();
    expect(issueEnForceAffaiblie(null, "str", [])).toBeNull();
  });
  it("le personnage affaibli : ses attaques d'arme en Force au désavantage, pas celles en Dextérité", () => {
    const modificateurs = effetDeSouffleDuTexte("Strength Saving Throw: DC 21, each creature in a 60-foot Cone. Failure: The target has Disadvantage on Strength-based D20 Tests and subtracts 3 (1d6) from its damage rolls. It repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically.")!.modifiers;
    const fiche = { rollModifiers: modificateurs.filter((m) => m.target.startsWith("attack")).map((m) => ({ ...m, layer: 6, source: "weakening-breath", label: "Affaibli" })) };
    expect(rollBonus(fiche as never, { roll: "attack", kind: "weapon", ability: "str" }).rollState).toBe("disadvantage");
    expect(rollBonus(fiche as never, { roll: "attack", kind: "weapon", ability: "dex" }).rollState).toBe("normal");
  });
});

describe("V4-184 — engloutir en action, sans sauvegarde (grenouille et crapaud géants)", () => {
  const GRENOUILLE = { name: "Swallow", text: "The frog swallows a Small or smaller target it is grappling. While swallowed, the target isn't Grappled but has the Blinded and Restrained conditions, and it has Total Cover against attacks and other effects outside the frog. While swallowing the target, the frog can't use Bite, and if the frog dies, the swallowed target is no longer Restrained and can escape from the corpse using 5 feet of movement, exiting with the Prone condition. At the end of the frog's next turn, the swallowed target takes 5 (2d4) Acid damage. If that damage doesn't kill it, the frog disgorges it, causing it to exit Prone." };
  const CRAPAUD = { name: "Swallow", text: "The toad swallows a Medium or smaller target it is grappling. While swallowed, the target isn't Grappled but has the Blinded and Restrained conditions, and it has Total Cover against attacks and other effects outside the toad. In addition, the target takes 10 (3d6) Acid damage at the end of each of the toad's turns. The toad can have only one target swallowed at a time, and it can't use Bite while it has a swallowed target. If the toad dies, a swallowed creature is no longer Restrained and can escape from the corpse using 5 feet of movement, exiting with the Prone condition." };

  it("la grenouille : une créature P, 2d4 d'acide à la fin de son tour d'après, puis recrachée ; pas de Morsure entre-temps", () => {
    expect(engloutissementDe([GRENOUILLE])).toMatchObject({ tailleMax: "small", max: 1, degats: [{ count: 2, faces: 4, bonus: 0, type: "acid" }], parAction: { degatsEnFinDeTour: true, recrache: true, sansAttaque: "Bite" } });
  });
  it("le crapaud : une créature M, 3d6 d'acide à la fin de chacun de ses tours, gardée", () => {
    expect(engloutissementDe([CRAPAUD])).toMatchObject({ tailleMax: "medium", degats: [{ count: 3, faces: 6, bonus: 0, type: "acid" }], parAction: { degatsEnFinDeTour: true, recrache: false, sansAttaque: "Bite" } });
  });
  it("une action bonus à sauvegarde reste lue comme avant", () => {
    expect(engloutissementDe([bonus("Swallow", ENGLOUTIR_VER, "swallow")])?.parAction).toBeUndefined();
  });
});

describe("V4-184 — l'engloutissement du kraken, dans sa multiattaque", () => {
  const MULTI = { name: "Multiattack", text: "The kraken makes two Tentacle attacks and uses Fling, Lightning Strike, or Swallow." };
  const AVALER = { name: "Swallow", text: "Dexterity Saving Throw: DC 25, one creature Grappled by the kraken (it can have up to four creatures swallowed at a time). Failure: 23 (3d8 + 10) Piercing damage. If the target is Large or smaller, it is swallowed and no longer Grappled. A swallowed creature has the Restrained condition, has Total Cover against attacks and other effects outside the kraken, and takes 24 (7d6) Acid damage at the start of each of its turns. If the kraken takes 50 damage or more on a single turn from a creature inside it, the kraken must succeed on a DC 25 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, each of which falls in a space within 10 feet of the kraken with the Prone condition. If the kraken dies, any swallowed creature no longer has the Restrained condition and can escape from the corpse using 15 feet of movement, exiting Prone." };

  it("la sauvegarde, les dégâts d'abord, la taille, quatre à la fois, les sucs et la régurgitation", () => {
    expect(engloutissementDe([MULTI, AVALER])).toEqual({
      nom: "Swallow", ability: "dex", dd: 25, tailleMax: "large", max: 4,
      degats: [{ count: 7, faces: 6, bonus: 0, type: "acid" }], seuil: 50, ddRegurgiter: 25,
      parLaMultiattaque: { degatsALEchec: [{ count: 3, faces: 8, bonus: 10, type: "piercing" }], aveugle: false },
    });
  });
  it("sans multiattaque qui l'utilise : rien", () => {
    expect(engloutissementDe([AVALER])).toBeNull();
  });
  it("l'engloutie du kraken n'est pas aveuglée", () => {
    expect(etatsDeLEngloutie("k", false)).toEqual(["restrained", "englouti_par:k"]);
  });
});

describe("V4-184 — la Projection du kraken", () => {
  it("une créature G ou moins qu'il empoigne, lancée à 18 m ; DEX DD 25, 4d8 et À terre, moitié sur une réussite", () => {
    expect(projectionDe([{ name: "Fling", text: "The kraken throws a Large or smaller creature Grappled by it to a space it can see within 60 feet of itself that isn't in the air. Dexterity Saving Throw: DC 25, the creature thrown and each creature in the destination space. Failure: 18 (4d8) Bludgeoning damage, and the target has the Prone condition. Success: Half damage only." }])).toEqual({
      nom: "Fling", tailleMax: "large", metres: 18, ability: "dex", dd: 25, degats: [{ count: 4, faces: 8, bonus: 0, type: "bludgeoning" }], etat: "prone", moitieSiReussie: true,
    });
  });
});

describe("V4-184 — les Antennes de l'oxydeur", () => {
  const MULTI = { name: "Multiattack", text: "The rust monster makes one Bite attack and uses Antennae twice." };
  const ANTENNES = { name: "Antennae", text: "The rust monster targets one nonmagical metal object--armor or a weapon--worn or carried by a creature within 5 feet of itself. Dexterity Saving Throw: DC 11, the creature with the object. Failure: The object takes a -1 penalty to the AC it offers (armor) or to its attack rolls (weapon). Armor is destroyed if the penalty reduces its AC to 10, and a weapon is destroyed if its penalty reaches -5. The penalty can be removed by casting the Mending spell on the armor or weapon." };
  const REFLEXE = { name: "Reflexive Antennae", text: "Trigger: An attack roll hits the rust monster. Response: The rust monster uses Antennae." };

  it("une sauvegarde de Dextérité DD 11, deux fois dans la multiattaque", () => {
    expect(antennesDe([MULTI, ANTENNES])).toEqual({ nom: "Antennae", ability: "dex", dd: 11, parLaMultiattaque: 2 });
    expect(antennesDe([ANTENNES])?.parLaMultiattaque).toBe(0);
  });
  it("la réaction qui les utilise quand une attaque le touche", () => {
    expect(antennesReflexesDe([REFLEXE], [MULTI, ANTENNES])).toMatchObject({ nom: "Reflexive Antennae", antennes: { dd: 11 } });
    expect(antennesReflexesDe([REFLEXE], [MULTI])).toBeNull();
  });
  it("visent l'arme qui a frappé, sinon l'armure, sinon une arme", () => {
    const epee = { id: "e", label: "Épée longue", genre: "arme" as const, corrosion: 0 };
    const maille = { id: "m", label: "Cotte de mailles", genre: "armure" as const, base: 16, corrosion: 0 };
    expect(objetVisParLesAntennes([epee, maille], "e")).toBe(epee);
    expect(objetVisParLesAntennes([epee, maille])).toBe(maille);
    expect(objetVisParLesAntennes([epee])).toBe(epee);
    expect(objetVisParLesAntennes([])).toBeNull();
  });
  it("l'armure tombe quand sa CA atteint 10, l'arme à −5", () => {
    expect(corrosionApres({ genre: "armure", base: 13, corrosion: 1 })).toEqual({ corrosion: 2, detruit: false });
    expect(corrosionApres({ genre: "armure", base: 13, corrosion: 2 })).toEqual({ corrosion: 3, detruit: true });
    expect(corrosionApres({ genre: "arme", corrosion: 3 })).toEqual({ corrosion: 4, detruit: false });
    expect(corrosionApres({ genre: "arme", corrosion: 4 })).toEqual({ corrosion: 5, detruit: true });
  });
  it("le relevé les compte jouées, réaction comprise", () => {
    expect(actionADeclencheur(ANTENNES)).toBe(true);
    expect(actionADeclencheur(REFLEXE)).toBe(true);
  });
  it("le métal : la cotte de mailles et l'épée longue, pas le cuir ni le bâton", () => {
    expect(objetDeMetal("chain-mail")).toEqual({ genre: "armure", base: 16 });
    expect(objetDeMetal("longsword")).toEqual({ genre: "arme" });
    expect(objetDeMetal("leather-armor")).toBeNull();
    expect(objetDeMetal("quarterstaff")).toBeNull();
  });
});

describe("V4-184 — la Protection du gardien protecteur", () => {
  const PROTECTION = { name: "Protection", text: "Trigger: An attack roll hits the wearer of the guardian's amulet while the wearer is within 5 feet of the guardian. Response: The wearer gains a +5 bonus to AC, including against the triggering attack and possibly causing it to miss, until the start of the guardian's next turn." };

  it("+5 à la CA du porteur à 1,5 m", () => {
    expect(protectionDe([PROTECTION])).toEqual({ nom: "Protection", bonus: 5, metres: 1.5 });
    expect(actionADeclencheur(PROTECTION)).toBe(true);
  });
  it("le porteur : l'allié que le wiki lie au gardien, sinon le plus fort qui n'est pas artificiel", () => {
    const mage = { id: "mage", possedeLeGardien: false, fp: 6, artificiel: false };
    const golem = { id: "golem", possedeLeGardien: false, fp: 9, artificiel: true };
    const apprenti = { id: "apprenti", possedeLeGardien: true, fp: 1, artificiel: false };
    expect(porteurDeLAmulette([mage, golem, apprenti])).toBe(apprenti);
    expect(porteurDeLAmulette([mage, golem])).toBe(mage);
    expect(porteurDeLAmulette([golem])).toBeNull();
  });
  it("les marques : l'amulette, la Protection tenue, et celles qui tombent au début du tour du gardien", () => {
    const etats = ["prone", marqueDAmulette("g1"), marqueDeProtection("g1", 5), marqueDeProtection("g2", 3)];
    expect(amulettesPortees(etats)).toEqual(["g1"]);
    expect(protectionTenue(etats)).toEqual({ gardienId: "g1", bonus: 5 });
    expect(protectionsDuGardien(etats, "g2")).toEqual(["protege_par:g2:3"]);
    expect(protectionTenue(["prone"])).toBeNull();
  });
});

describe("V4-184 — le Piqué du rukh", () => {
  const PIQUE = { name: "Swoop (Recharge 5-6)", text: "If the roc has a creature Grappled, the roc flies up to half its Fly Speed without provoking Opportunity Attacks and drops that creature.", play: { cost: "bonus" as const } };
  it("la moitié de son vol (36 m) : la proie tombe de 18 m ; la recharge est sa borne", () => {
    expect(piqueDe([PIQUE], 36)).toEqual({ nom: "Swoop (Recharge 5-6)", usage: "swoop", metres: 18 });
    expect(piqueDe([PIQUE], null)).toBeNull();
    expect(actionADeclencheur(PIQUE)).toBe(true);
  });
  it("le vol d'une fiche allégée", () => {
    expect(vitesseDeVol("6 m, vol 36 m")).toBe(36);
    expect(vitesseDeVol("20 ft., Fly 120 ft.")).toBe(36);
    expect(vitesseDeVol("9 m")).toBeNull();
  });
});

describe("V4-184 — le Saut éthéré de l'araignée de phase", () => {
  const SAUT = { name: "Ethereal Jaunt", text: "The spider teleports from the Material Plane to the Ethereal Plane or vice versa." };
  it("lu, et compté joué", () => {
    expect(sautEthereDe([SAUT])).toEqual({ nom: "Ethereal Jaunt" });
    expect(actionADeclencheur(SAUT)).toBe(true);
  });
  it("elle revient au début de son tour pour mordre, et repart après si son action bonus est libre", () => {
    expect(sautEthere("debut", { etheree: true, bonusLibre: true, ennemiDebout: true })).toBe("revenir");
    expect(sautEthere("debut", { etheree: false, bonusLibre: true, ennemiDebout: true })).toBeNull();
    expect(sautEthere("apres", { etheree: false, bonusLibre: true, ennemiDebout: true })).toBe("partir");
    expect(sautEthere("apres", { etheree: false, bonusLibre: false, ennemiDebout: true })).toBeNull();
  });
  it("sur le plan éthéré, ni elle ni ceux du plan matériel ne s'atteignent", () => {
    expect(abriTotalDEngloutissement({ id: "a", conditions: [MARQUE_ETHEREE] }, { id: "pj", conditions: [] })).toBe(true);
    expect(abriTotalDEngloutissement({ id: "pj", conditions: [] }, { id: "a", conditions: [MARQUE_ETHEREE] })).toBe(true);
    expect(abriTotalDEngloutissement({ id: "pj", conditions: [] }, { id: "a", conditions: [] })).toBe(false);
  });
});

describe("V4-184 — le feu follet et l'horriflamme", () => {
  const CONSUMER = { name: "Consume Life", text: "Constitution Saving Throw: DC 10, one living creature the wisp can see within 5 feet that has 0 Hit Points. Failure: The target dies, and the wisp regains 10 (3d6) Hit Points." };
  const DISPARITION = { name: "Vanish", text: "The wisp and its light have the Invisible condition until the wisp's Concentration ends on this effect, which ends early immediately after the wisp makes an attack roll or uses Consume Life." };
  const FOULEE = { name: "Ethereal Stride", text: "The nightmare and up to three willing creatures within 5 feet of it teleport to the Ethereal Plane from the Material Plane or vice versa." };
  it("Consumer la vie : Constitution DD 10, à 1,5 m, 3d6 PV regagnés", () => {
    expect(consumerLaVieDe([CONSUMER])).toEqual({ nom: "Consume Life", ability: "con", dd: 10, metres: 1.5, soin: { count: 3, faces: 6, bonus: 0 } });
  });
  it("Disparition et Foulée éthérée lues ; le Saut éthéré de l'araignée n'est pas la Foulée", () => {
    expect(disparitionDe([DISPARITION])).toEqual({ nom: "Vanish" });
    expect(fouleeEthereeDe([FOULEE])).toEqual({ nom: "Ethereal Stride" });
    expect(fouleeEthereeDe([{ name: "Ethereal Jaunt", text: "The spider teleports from the Material Plane to the Ethereal Plane or vice versa." }])).toBeNull();
    expect(sautEthereDe([FOULEE])).toBeNull();
  });
  it("le relevé les compte jouées", () => {
    expect([CONSUMER, DISPARITION, FOULEE].every(actionADeclencheur)).toBe(true);
  });
});

describe("V4-184 — le Cri du criard", () => {
  const CRI = { name: "Shriek", text: "Trigger: A creature or a source of Bright Light moves within 30 feet of the shrieker. Response: The shrieker emits a shriek audible within 300 feet of itself for 1 minute or until the shrieker dies." };
  it("à 9 m, audible à 90 m ; il hurle une minute (10 rounds)", () => {
    expect(criDe([CRI])).toEqual({ nom: "Shriek", metres: 9, portee: 90 });
    expect(actionADeclencheur(CRI)).toBe(true);
    expect(hurleEncore([marqueDeCri(3)], 12)).toBe(true);
    expect(hurleEncore([marqueDeCri(3)], 13)).toBe(false);
    expect(marquesDeCri(["prone", marqueDeCri(3)])).toEqual(["hurle:3"]);
  });
});

describe("V4-184 — la Marche des arbres de la dryade", () => {
  const MARCHE = { name: "Tree Stride", text: "If within 5 feet of a Large or bigger tree, the dryad teleports to an unoccupied space within 5 feet of a second Large or bigger tree that is within 60 feet of the previous tree." };
  const arbre = (id: string, x: number, y: number) => ({ id, landmark: "un arbre", x, y, w: 1, d: 1 });
  const profil = marcheDesArbresDe([MARCHE])!;
  it("à 1,5 m d'un arbre, vers un autre à 18 m au plus", () => {
    expect(profil).toEqual({ nom: "Tree Stride", contact: 1.5, entreArbres: 18 });
    expect(actionADeclencheur(MARCHE)).toBe(true);
    expect(arbresDuPlan([arbre("a", 0, 0), { id: "t", landmark: "une table", x: 3, y: 3, w: 1, d: 1 }, { ...arbre("b", 5, 5), broken: true }])).toEqual([arbre("a", 0, 0)]);
  });
  it("elle saute à l'arbre le plus proche de sa cible, à une place libre au contact", () => {
    const arbres = [arbre("a", 0, 0), arbre("b", 10, 0), arbre("c", 30, 0)];
    const places = [{ x: 9, y: 0.5 }, { x: 11.5, y: 0.5 }, { x: 31.5, y: 0.5 }, { x: 5, y: 5 }];
    expect(marcheVersLaCible(profil, arbres, { x: 1.5, y: 0.5 }, { x: 14, y: 0.5 }, places)).toEqual({ point: { x: 11.5, y: 0.5 }, depart: arbres[0], arrivee: arbres[1] });
  });
  it("loin de tout arbre, ou déjà au plus près : rien", () => {
    const arbres = [arbre("a", 0, 0), arbre("b", 10, 0)];
    expect(marcheVersLaCible(profil, arbres, { x: 5, y: 5 }, { x: 14, y: 0.5 }, [{ x: 11.5, y: 0.5 }])).toBeNull();
    expect(marcheVersLaCible(profil, arbres, { x: 1.5, y: 0.5 }, { x: 2, y: 0.5 }, [{ x: 11.5, y: 0.5 }])).toBeNull();
  });
});

describe("V4-184 — les miroirs du plan (reflet du basilic, de la méduse)", () => {
  it("un miroir ou une glace en anglais, pas brisé", () => {
    const m = { id: "m", landmark: "un grand miroir", x: 0, y: 0, w: 1, d: 0.3 };
    expect(miroirsDuPlan([m, { id: "e", landmark: "an old mirror", x: 2, y: 0, w: 1, d: 1, broken: true }, { id: "t", landmark: "une table", x: 3, y: 3, w: 1, d: 1 }])).toEqual([m]);
  });
});

describe("V4-184 — le Chant envoûtant de la harpie", () => {
  const CHANT = {
    name: "Luring Song",
    text: "The harpy sings a magical melody, which lasts until the harpy's Concentration ends on it. Wisdom Saving Throw: DC 11, each Humanoid and Giant in a 300-foot Emanation originating from the harpy when the song starts. Failure: The target has the Charmed condition until the song ends and repeats the save at the end of each of its turns. While Charmed, the target has the Incapacitated condition and ignores the Luring Song of other harpies. If the target is more than 5 feet from the harpy, the target moves on its turn toward the harpy by the most direct route, trying to get within 5 feet of the harpy. It doesn't avoid Opportunity Attacks; however, before moving into damaging terrain (such as lava or a pit) and whenever it takes damage from a source other than the harpy, the target repeats the save. Success: The target is immune to this harpy's Luring Song for 24 hours.",
  };
  it("Charmé et Neutralisé tant qu'elle se concentre, 90 m, Humanoïdes et Géants, immunité sur une réussite", () => {
    expect(chantEnvoutantDe([CHANT])).toEqual({
      cap: { name: "Luring Song", ability: "wis", dc: 11, zone: { shape: "emanation", size: 90, origin: "self" }, failDamage: null, failCondition: "charmed", halfOnSuccess: false, repetee: true, etatsLies: ["incapacitated"], immunite: true, concentration: true },
      types: ["humanoid", "giant"],
    });
    expect(actionADeclencheur(CHANT)).toBe(true);
    expect(estAttirePar([marqueDAttirance("p-h")], "p-h")).toBe(true);
    expect(chantEnvoutantDe([{ name: "Claw", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 6 (2d4 + 1) Slashing damage." }])).toBeNull();
  });
});

describe("V4-184 — l'Aura de ténèbres de la mante obscure", () => {
  const AURA = { name: "Darkness Aura (1/Day)", text: "Magical Darkness fills a 15-foot Emanation originating from the darkmantle. This effect lasts while the darkmantle maintains Concentration on it, up to 10 minutes. Darkvision can't penetrate this area, and no light can illuminate it." };
  it("4,5 m autour d'elle, 100 rounds au plus, des Ténèbres magiques qui la suivent", () => {
    const p = auraDeTenebresDe([AURA])!;
    expect(p).toEqual({ nom: "Darkness Aura (1/Day)", metres: 4.5, rounds: 100 });
    expect(zoneDAuraDeTenebres(p)).toMatchObject({ area: { shape: "emanation", size: 4.5 }, anchor: "bearer", scene: { darkness: "magical" } });
    expect(actionADeclencheur(AURA)).toBe(true);
  });
});

describe("V4-184 — les Rugissements du sphinx valeureux", () => {
  const RUGIR = [
    { name: "Roar (3/Day)", text: "The sphinx emits a magical roar. Whenever it roars, the roar has a different effect, as detailed below (the sequence resets when it takes a Long Rest):" },
    { name: "First Roar", text: "Wisdom Saving Throw: DC 20, each enemy in a 500-foot Emanation originating from the sphinx. Failure: The target has the Frightened condition for 1 minute." },
    { name: "Second Roar", text: "Wisdom Saving Throw: DC 20, each enemy in a 500-foot Emanation originating from the sphinx. Failure: The target has the Paralyzed condition, and it repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically." },
    { name: "Third Roar", text: "Constitution Saving Throw: DC 20, each enemy in a 500-foot Emanation originating from the sphinx. Failure: 44 (8d10) Thunder damage, and the target has the Prone condition. Success: Half damage only." },
  ];
  it("trois rugissements dans l'ordre, sur ses ennemis seulement", () => {
    const r = rugissementsDe(RUGIR)!;
    expect(r.cle).toBe("roar");
    expect(r.rugissements.map((x) => x.failCondition)).toEqual(["frightened", "paralyzed", "prone"]);
    expect(r.rugissements[0]).toMatchObject({ rounds: 10, ennemisSeulement: true, zone: { shape: "emanation", size: 150 } });
    expect(r.rugissements[0]!.repetee).toBeUndefined();
    expect(r.rugissements[1]).toMatchObject({ repetee: true, rounds: 10 });
    expect(r.rugissements[2]).toMatchObject({ failDamage: { count: 8, faces: 10, type: "thunder" }, halfOnSuccess: true });
    expect(RUGIR.every((a) => actionADeclencheur(a))).toBe(true);
    expect(rugissementsDe(RUGIR.slice(0, 2))).toBeNull();
  });
});

describe("V4-184 — l'Origine draconique du demi-dragon", () => {
  const traits = [{ name: "Draconic Origin", text: "The half-dragon is related to a type of dragon associated with one of the following damage types (GM's choice): Acid, Cold, Fire, Lightning, or Poison." }];
  const SOUFFLE = { name: "Dragon's Breath (Recharge 5-6)", text: "Dexterity Saving Throw: DC 14, each creature in a 30-foot Cone. Failure: 28 (8d6) damage of the type chosen for the Draconic Origin trait. Success: Half damage." };
  it("le type nommé dans ses résistances, sinon le feu ; le texte relu en dégâts de ce type", () => {
    expect(typeDOrigineDraconique({ traits, defenses: { damage_resistances: ["Froid"] } })).toBe("cold");
    expect(typeDOrigineDraconique({ traits, defenses: { damage_resistances: ["Damage type chosen for the Draconic Origin"] } })).toBe("fire");
    expect(typeDOrigineDraconique({ traits: [], defenses: { damage_resistances: ["fire"] } })).toBeNull();
    const [souffle] = avecOrigineDraconique([SOUFFLE], "cold");
    expect(npcSaveActionFromText(souffle!)).toMatchObject({ failDamage: { count: 8, faces: 6, type: "cold" }, halfOnSuccess: true, zone: { shape: "cone", size: 9 } });
    expect(actionADeclencheur(SOUFFLE)).toBe(true);
  });
});

describe("V4-184 — la Vue du cœur de l'esprit follet", () => {
  const VUE = { name: "Heart Sight", text: "Charisma Saving Throw: DC 10, one creature within 5 feet the sprite can see (Celestials, Fiends, and Undead automatically fail the save). Failure: The sprite knows the target's emotions and alignment." };
  it("Charisme DD 10 au contact ; célestes, fiélons et morts-vivants ratent d'office", () => {
    expect(vueDuCoeurDe([VUE])).toEqual({ nom: "Heart Sight", ability: "cha", dc: 10, ratentDOffice: ["celestial", "fiend", "undead"] });
    expect(actionADeclencheur(VUE)).toBe(true);
    expect(marqueDeCoeurLu("p-s")).toBe("coeur_lu:p-s");
  });
});

describe("V4-184 — l'Animation des arbres du sylvanien", () => {
  const ANIMER = { name: "Animate Trees (1/Day)", text: "The treant magically animates up to two trees it can see within 60 feet of itself. Each tree uses the Treant stat block, except it has Intelligence and Charisma scores of 1, it can't speak, and it lacks this action. The tree takes its turn immediately after the treant on the same Initiative count, and it obeys the treant." };
  const arbre = (id: string, x: number) => ({ id, landmark: "un arbre", x, y: 0, w: 1, d: 1 });
  it("deux arbres à 18 m, les plus proches de ses ennemis", () => {
    const p = animationDesArbresDe([ANIMER])!;
    expect(p).toEqual({ nom: "Animate Trees (1/Day)", nombre: 2, portee: 18 });
    expect(actionADeclencheur(ANIMER)).toBe(true);
    const arbres = [arbre("loin", 40), arbre("a", 10), arbre("b", 2), arbre("c", 16)];
    expect(arbresAAnimer(p, arbres, { x: 0, y: 0.5 }, [{ x: 17, y: 0.5 }]).map((a) => a.id)).toEqual(["c", "a"]);
    expect(estUnArbreAnime([marqueDArbreAnime("p-s")])).toBe(true);
  });
});

describe("V4-184 — le Cauchemar de l'incube", () => {
  const CAUCHEMAR = {
    name: "Nightmare (Recharge 6)",
    text: "Wisdom Saving Throw: DC 15, one creature the incubus can see within 60 feet. Failure: If the target has 20 Hit Points or fewer, it has the Unconscious condition for 1 hour, until it takes damage, or until a creature within 5 feet of it takes an action to wake it. Otherwise, the target takes 18 (4d8) Psychic damage.",
  };
  it("Sagesse DD 15 à 18 m ; 20 PV ou moins, le sommeil d'une heure ; au-delà, 4d8 psychiques", () => {
    const p = cauchemarDe([CAUCHEMAR])!;
    expect(p).toEqual({ nom: "Nightmare (Recharge 6)", ability: "wis", dc: 15, portee: 18, seuil: 20, rounds: 600, des: { count: 4, faces: 8, bonus: 0 }, type: "psychic" });
    expect(actionADeclencheur(CAUCHEMAR)).toBe(true);
    expect(issueDuCauchemar(p, 20)).toBe("endort");
    expect(issueDuCauchemar(p, 21)).toBe("blesse");
  });
});

describe("V4-184 — l'Élan d'ingéniosité du sphinx merveilleux", () => {
  const ELAN = { name: "Burst of Ingenuity (2/Day)", text: "Trigger: The sphinx or another creature within 30 feet makes an ability check or a saving throw. Response: The sphinx adds 2 to the roll." };
  const st: EffectNode = { action: "saving_throw", who: "garde", ability: "wis", dc: { op: "num", value: 13 }, on_fail: [{ action: "apply_condition", who: "garde", key: "charmed" }] };
  it("+2 à 9 m, sur l'usage « burst-of-ingenuity »", () => {
    expect(elanDIngeniositeDe([ELAN])).toEqual({ nom: "Burst of Ingenuity (2/Day)", cle: "burst-of-ingenuity", bonus: 2, portee: 9 });
    expect(actionADeclencheur(ELAN)).toBe(true);
    expect(elanSauveLeJet(11, 13, 2)).toBe(true);
    expect(elanSauveLeJet(10, 13, 2)).toBe(false);
    expect(elanSauveLeJet(13, 13, 2)).toBe(false);
  });
  it("l'exécuteur : seulement quand il change l'issue, une fois par réaction", () => {
    const ctx = (bonus: number) => ({ actors: { garde: { conditions: [], features: [], numbers: { "save.wis": bonus }, ingenuity: { source: "participant:sphinx", bonus: 2, left: 1 } } } });
    // d20 = 10 : 10 + 1 = 11, raté de 2 ; l'élan le fait réussir, la branche d'échec ne part pas.
    const sauve = resolveEffectList([st], ctx(1), { event: "spell_cast", subject: "pj" }, { nextInt: () => 9 });
    expect(sauve[0]).toMatchObject({ passed: true, total: 13, ingenuity: "participant:sphinx" });
    expect(sauve.some((e) => e.action === "apply_condition")).toBe(false);
    // Raté de 3 : rien ; réussi : rien non plus.
    expect(resolveEffectList([st], ctx(0), { event: "spell_cast", subject: "pj" }, { nextInt: () => 9 })[0]).toMatchObject({ passed: false, total: 10 });
    expect("ingenuity" in resolveEffectList([st], ctx(5), { event: "spell_cast", subject: "pj" }, { nextInt: () => 9 })[0]!).toBe(false);
    // Deux ratés de peu dans le même lot : sa seule réaction n'en sauve qu'un.
    const deux = resolveEffectList([st, st], ctx(1), { event: "spell_cast", subject: "pj" }, { nextInt: () => 9 });
    expect(deux.filter((e) => e.action === "saving_throw").map((e) => (e.action === "saving_throw" ? e.passed : null))).toEqual([true, false]);
  });
});

describe("V4-184 — la Destruction de métal de l'oxydeur", () => {
  const DETRUIRE = { name: "Destroy Metal", text: "The rust monster touches a nonmagical metal object within 5 feet of itself that isn't being worn or carried. The touch destroys a 1-foot Cube of the object." };
  const meuble = (id: string, landmark: string, x: number, broken = false) => ({ id, landmark, x, y: 0, w: 1, d: 1, broken });
  it("sa touche à 1,5 m ; les meubles de métal du plan", () => {
    expect(destructionDeMetalDe([DETRUIRE])).toEqual({ nom: "Destroy Metal", portee: 1.5 });
    expect(actionADeclencheur(DETRUIRE)).toBe(true);
    const meubles = [meuble("g", "une grille", 0), meuble("h", "la herse brisée", 0, true), meuble("p", "une porte en fer", 0), meuble("t", "une table", 0), meuble("c", "le comptoir du bar", 0)];
    expect(metauxDuPlan(meubles).map((m) => m.id)).toEqual(["g", "p"]);
  });
  it("il ronge la grille qui le sépare de l'ennemi, pas celle derrière lui", () => {
    const p = destructionDeMetalDe([DETRUIRE])!;
    const devant = meuble("devant", "une grille", 2);
    const derriere = meuble("derriere", "une grille", -2);
    expect(metalARonger(p, [derriere, devant], { x: 1.5, y: 0.5 }, { x: 6, y: 0.5 })?.id).toBe("devant");
    expect(metalARonger(p, [derriere], { x: 1.5, y: 0.5 }, { x: 6, y: 0.5 })).toBeNull();
  });
});

describe("V4-184 — la Domination de l'esprit de l'aboleth", () => {
  const DOMINER = {
    name: "Dominate Mind (2/Day)",
    text: "Wisdom Saving Throw: DC 16, one creature the aboleth can see within 30 feet. Failure: The target has the Charmed condition until the aboleth dies or is on a different plane of existence from the target. While Charmed, the target acts as an ally to the aboleth and is under its control while within 60 feet of it. In addition, the aboleth and the target can communicate telepathically with each other over any distance. The target repeats the save whenever it takes damage as well as after every 24 hours it spends at least 1 mile away from the aboleth, ending the effect on itself on a success.",
  };
  it("Sagesse DD 16 à 9 m ; Charmé, l'ordre « Sers », la sauvegarde à chaque dégât, la fin à sa mort", () => {
    const p = dominationDeLEspritDe([DOMINER])!;
    expect(p).toEqual({ nom: "Dominate Mind (2/Day)", ability: "wis", dc: 16, portee: 9 });
    expect(actionADeclencheur(DOMINER)).toBe(true);
    const e = effetDeDomination(p, { cle: "dominate-mind", porteur: "pj", source: "participant:p-abo", round: 2 });
    expect(e).toMatchObject({ conditions: ["charmed"], conduct: { order: "serve" }, repeatSave: { ability: "wis", dc: 16, on: "damage_taken" }, endsOn: [{ event: "dies", subject: "source" }], remainingRounds: null });
    expect(finissentALaMortDe([e], new Set(["participant:p-abo"]))).toEqual(["participant:p-abo"]);
    expect(finissentALaMortDe([e], new Set(["participant:autre"]))).toEqual([]);
  });
});

describe("Métamorphose et Hantise cauchemardesque (V4-184)", () => {
  const diablotin = { name: "Shape-Shift", text: "The imp shape-shifts to resemble a rat (Speed 20 ft.), a raven (20 ft., Fly 60 ft.), or a spider (20 ft., Climb 20 ft.), or it returns to its true form. Its game statistics are the same in each form, except for its Speed. Any equipment it is wearing or carrying isn't transformed." };
  const succube = { name: "Shape-Shift", text: "The succubus shape-shifts into a Medium or Small Humanoid, or it returns to its true form. Its game statistics are the same in each form, except its Fly Speed is available only in its true form. Any equipment it is wearing or carrying isn't transformed." };
  const quasit = { name: "Shape-Shift", text: "The quasit shape-shifts to resemble a bat (Speed 10 ft., Fly 40 ft.), a centipede (40 ft., Climb 40 ft.), or a toad (40 ft., Swim 40 ft.), or it returns to its true form." };

  it("lit les formes animales et la forme humanoïde", () => {
    expect(metamorphoseDe([diablotin])).toEqual({ nom: "Shape-Shift", formes: [{ nom: "rat", speed: "20 ft." }, { nom: "raven", speed: "20 ft., Fly 60 ft." }, { nom: "spider", speed: "20 ft., Climb 20 ft." }], humanoide: false, volEnVraieFormeSeulement: false });
    expect(metamorphoseDe([succube])).toMatchObject({ formes: [], humanoide: true, volEnVraieFormeSeulement: true });
    expect(metamorphoseDe([{ name: "Claw", text: "Melee Attack Roll: +7" }])).toBeNull();
  });

  it("lit la chauve-souris et la brume du vampire, qui fuit en chauve-souris", () => {
    const vampire = { name: "Shape-Shift", text: "If the vampire isn't in sunlight or running water, it shape-shifts into a Tiny bat (Speed 5 ft., Fly Speed 30 ft.) or a Medium cloud of mist (Speed 5 ft., Fly Speed 20 ft. [hover]), or it returns to its vampire form. Anything it is wearing transforms with it." };
    const p = metamorphoseDe([vampire]);
    expect(p).toEqual({ nom: "Shape-Shift", formes: [{ nom: "bat", speed: "5 ft., Fly 30 ft.", taille: "tiny" }, { nom: "mist", speed: "5 ft., Fly 20 ft.", taille: "medium" }], humanoide: false, volEnVraieFormeSeulement: false });
    expect(formeDEnvol(p!, null, "40 ft., Climb 40 ft.")).toEqual({ forme: "bat", vol: 9 });
  });

  it("donne les vitesses de la forme tenue", () => {
    const d = metamorphoseDe([diablotin]);
    const s = metamorphoseDe([succube]);
    expect(vitessesDeLaForme(d, "raven", "20 ft., Fly 40 ft.")).toBe("20 ft., Fly 60 ft.");
    expect(vitessesDeLaForme(d, null, "20 ft., Fly 40 ft.")).toBe("20 ft., Fly 40 ft.");
    expect(vitessesDeLaForme(s, "humanoide", "30 ft., Fly 60 ft.")).toBe("30 ft.");
    expect(formeTenue(["prone", "forme:raven"])).toBe("raven");
    expect(formeTenue([])).toBeNull();
  });

  it("choisit la forme qui vole le mieux pour fuir", () => {
    expect(formeDEnvol(metamorphoseDe([diablotin])!, null, "20 ft., Fly 40 ft.")).toEqual({ forme: "raven", vol: 18 });
    expect(formeDEnvol(metamorphoseDe([quasit])!, null, "40 ft.")).toEqual({ forme: "bat", vol: 12 });
    // La succube déguisée retrouve ses ailes en reprenant sa vraie forme ; dans sa vraie forme, rien ne vole mieux.
    expect(formeDEnvol(metamorphoseDe([succube])!, "humanoide", "30 ft., Fly 60 ft.")).toEqual({ forme: null, vol: 18 });
    expect(formeDEnvol(metamorphoseDe([succube])!, null, "30 ft., Fly 60 ft.")).toBeNull();
  });

  it("lit la Hantise et son DD dans l'Incantation", () => {
    const hantise = { name: "Nightmare Haunting (1/Day; Requires Soul Bag)", text: "While on the Ethereal Plane, the hag casts Dream, using the same spellcasting ability as Spellcasting. If the target takes damage from the Dream spell, the target's Hit Point maximum decreases by an amount equal to that damage." };
    const sorts = { name: "Spellcasting", text: "The hag casts one of the following spells, requiring no Material components and using Intelligence as the spellcasting ability (spell save DC 14):" };
    expect(hantiseDe([hantise, sorts])).toEqual({ nom: "Nightmare Haunting (1/Day; Requires Soul Bag)", dc: 14 });
    expect(hantiseDe([hantise])).toEqual({ nom: "Nightmare Haunting (1/Day; Requires Soul Bag)", dc: null });
    expect(issueDeLaHantise({ protege: true, total: 3, dc: 14, degats: 9 })).toEqual({ kind: "echoue" });
    expect(issueDeLaHantise({ protege: false, total: 14, dc: 14, degats: 9 })).toEqual({ kind: "resiste" });
    expect(issueDeLaHantise({ protege: false, total: 13, dc: 14, degats: 9 })).toEqual({ kind: "tourmente", degats: 9 });
  });
});
