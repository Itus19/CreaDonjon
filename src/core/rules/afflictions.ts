import { z } from "zod";
import { fait, ref, type FaitADire, type FaitNarrable } from "../plume/fait";
import donnees from "../../../data/srd/afflictions-2024.json";
import { zOfferPrice } from "../schemas/blocks/priceList";
import { priceCp } from "./priceList";
import type { ActiveDurableEffect } from "./durableEffects";
import type { Modifier } from "./sheet";
import { inArea, type Point } from "./geometry";
import { apresUnReposLong, epuisementTenace, passerLeTemps, prendreUneDose, soignerParUnSort, veillerSurLeSevrage, zDependance, type Dependance, type Etape, type JetDeDependance, type RegleDeDependance } from "./dependance";
import { MINUTES_PAR_JOUR, minuteDeJeu, prochaineAube, prochainMinuit } from "./minutesDeJeu";

/**
 * V4-94 — Poisons, contagions magiques, peur et grand stress (SRD 5.2.1,
 * « Boîte à outils » et « Équipement »), en fonctions pures.
 *
 * Les chiffres vivent dans `data/srd/afflictions-2024.json`, validé au
 * chargement : un DD mal saisi casse les tests, pas une partie. Les dés
 * viennent du serveur (règle 8) par `Jets` ; ici on décide seulement, et
 * chaque décision rend ses faits en mots (ADR 0148).
 *
 * Une affliction vit dans un effet qui dure (`ActiveDurableEffect`), avec
 * l'état propre que la mécanique commune n'a pas (`EtatDAffliction`) :
 * réussites comptées, prochain jet à l'heure du jeu, incubation, niveaux
 * d'Épuisement posés, ignorance du porteur. Ce que la mécanique commune sait
 * déjà faire, elle le fait : une durée (Empoisonné 1 heure), un JS refait à
 * la fin du tour (Mucus de rampant, la peur), l'état Neutralisé d'une crise.
 *
 * Le temps se compte en minutes de jeu absolues (`minuteDeJeu`).
 */

export const CARACS = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Carac = (typeof CARACS)[number];

const zCarac = z.enum(CARACS);
const zDes = z.object({ nombre: z.number().int().min(1).max(40), faces: z.number().int().min(2).max(100) });
const zDegats = zDes.extend({ type: z.string().min(1).max(30) });
const zSauvegarde = z.object({ caracteristique: zCarac, dd: z.number().int().min(1).max(30) });
const zDuree = z.union([
  z.object({ minutes: z.number().positive() }),
  z.object({ des: zDes, unite: z.enum(["minute", "heure"]), fois: z.number().int().positive().optional() }),
]);
const zEtats = z.array(z.string().min(1)).min(1);

export const VOIES = ["contact", "ingestion", "inhalation", "blessure"] as const;
export type Voie = (typeof VOIES)[number];

const zPoison = z
  .object({
    cle: z.string().min(1),
    nom: z.string().min(1),
    voie: z.enum(VOIES),
    prix: zOfferPrice,
    /** Le poison basique de l'Équipement : des dégâts en plus, pas de sauvegarde. */
    basique: z.object({ degats: zDegats, munitions: z.number().int().positive(), dureeMinutes: z.number().positive() }).optional(),
    sauvegarde: zSauvegarde.optional(),
    echec: z
      .object({
        degats: zDegats.optional(),
        etats: zEtats.optional(),
        duree: zDuree.optional(),
        /** Raté de 5 ou plus : ces états en plus, tant que dure l'empoisonnement (Dard de l'Araignée). */
        etatsSiRateDe5: zEtats.optional(),
        vitesseMoitie: z.literal(true).optional(),
        note: z.string().min(1).optional(),
      })
      .optional(),
    reussite: z.enum(["rien", "moitie"]).optional(),
    repetition: z
      .object({
        quand: z.enum(["debut_tour", "fin_tour", "24h"]),
        degatsSurEchec: zDegats.optional(),
        reussitesPourFinir: z.number().int().min(1).max(10),
      })
      .optional(),
    /** Larmes de minuit : rien jusqu'aux douze coups ; alors le jet. */
    differe: z.literal("minuit").optional(),
    /** Ce qui réveille l'Inconscient de ce poison : des dégâts, une action pour le secouer. */
    reveil: z.array(z.enum(["degats", "secoue"])).min(1).optional(),
    /** Teinture pâle : ses dégâts ne se soignent pas tant que dure l'empoisonnement. */
    soinsBloques: z.literal(true).optional(),
  })
  .refine((p) => p.basique !== undefined || (p.sauvegarde !== undefined && p.echec !== undefined && p.reussite !== undefined), { message: "Un poison a une sauvegarde, un échec et une réussite (ou il est basique)." });
export type Poison = z.infer<typeof zPoison>;

const zContagion = z.object({
  cle: z.string().min(1),
  nom: z.string().min(1),
  cibles: z.object({ types: z.array(z.string().min(1)).min(1), saufEspeces: z.array(z.string().min(1)).optional() }),
  /** `null` : on est infecté sans jet (une potion contaminée). */
  exposition: zSauvegarde.nullable(),
  /** Absent : les effets sont immédiats (Pourriture oculaire). */
  incubationJours: zDes.optional(),
  symptomes: z.object({
    epuisement: z.number().int().min(1).max(6).optional(),
    etats: zEtats.optional(),
    desDeVieMoitie: z.literal(true).optional(),
    reposLongSansSoin: z.literal(true).optional(),
  }),
  crise: z
    .object({ sauvegarde: zSauvegarde, degats: zDegats, etats: zEtats, dureeMinutes: z.number().positive(), saufDegats: z.array(z.string().min(1)) })
    .optional(),
  lutte: z.object({
    quand: z.enum(["repos_long", "aube"]).optional(),
    sauvegarde: zSauvegarde.optional(),
    reussitesPourFinir: z.number().int().min(1).max(10).optional(),
    immuniteJours: z.number().int().positive().optional(),
    echecEpuisement: z.number().int().optional(),
    reussiteEpuisement: z.number().int().optional(),
    finAEpuisementZero: z.literal(true).optional(),
    remedes: z.array(z.string().min(1)).optional(),
    onguent: z.object({ outil: z.string().min(1), fabricationMinutes: z.number().positive(), repitHeures: z.number().positive(), totalHeuresPourFinir: z.number().positive() }).optional(),
  }),
  propagation: z
    .object({ declencheur: z.enum(["emanation_debut_tour", "contact_peau"]), rayonM: z.number().positive().optional(), sauvegarde: zSauvegarde, repitHeures: z.number().positive() })
    .optional(),
});
export type Contagion = z.infer<typeof zContagion>;

const zExempleDePeur = z.object({ cle: z.string().min(1), nom: z.string().min(1), dd: z.number().int().min(1).max(30) });
export const EFFETS_DE_PEUR_EN_PLUS = ["fuir", "attaques_avantage", "une_chose_par_tour"] as const;
export type EffetDePeurEnPlus = (typeof EFFETS_DE_PEUR_EN_PLUS)[number];

const zProlonge = z.object({ etats: zEtats.optional(), duree: zDuree.optional(), repriment: z.array(z.string().min(1)), levent: z.array(z.string().min(1)) });

const zAfflictions = z.object({
  recolte: z.object({ caracteristique: zCarac, competence: z.string().min(1), outil: z.string().min(1), dd: z.number().int(), duree: zDuree, echecQuiExpose: z.number().int().positive(), creatures: z.record(z.string(), z.string()) }),
  enduire: z.object({ action: z.literal("bonus"), typesDeDegats: z.array(z.string().min(1)).min(1) }),
  voies: z.object({ inhalationCubeM: z.number().positive(), dosePartielle: z.literal("avantage") }),
  poisons: z.array(zPoison).min(1),
  contagions: z.object({
    recuperation: z.object({ jours: z.number().int().positive(), caracteristique: zCarac, dd: z.number().int(), avantageHeures: z.number().positive() }),
    exemples: z.array(zContagion).min(1),
  }),
  peur: z.object({ caracteristique: zCarac, exemples: z.array(zExempleDePeur).min(1), effetsEnPlus: z.array(z.enum(EFFETS_DE_PEUR_EN_PLUS)) }),
  tension: z.object({
    caracteristique: zCarac,
    autres: z.array(zCarac),
    exemples: z.array(zExempleDePeur.extend({ degats: zDegats })).min(1),
    prolonges: z.object({ court: zProlonge, long: zProlonge, indefini: zProlonge }),
  }),
});
export type TablesDAfflictions = z.infer<typeof zAfflictions>;

export function lireAfflictions(brut: unknown): TablesDAfflictions {
  const d = zAfflictions.parse(brut);
  const cles = new Set(d.poisons.map((p) => p.cle));
  for (const [creature, poison] of Object.entries(d.recolte.creatures)) if (!cles.has(poison)) throw new Error(`Récolte : ${creature} donne un poison inconnu (${poison}).`);
  return d;
}

export const AFFLICTIONS_SRD: TablesDAfflictions = lireAfflictions(donnees);

export function poisonDuSrd(cle: string, tables: TablesDAfflictions = AFFLICTIONS_SRD): Poison | null {
  return tables.poisons.find((p) => p.cle === cle) ?? null;
}
export function contagionDuSrd(cle: string, tables: TablesDAfflictions = AFFLICTIONS_SRD): Contagion | null {
  return tables.contagions.exemples.find((c) => c.cle === cle) ?? null;
}
/** Le prix d'une dose, en pièces de cuivre (prix indicatif du SRD). */
export function prixDeLaDoseCp(p: Poison): number {
  return priceCp(p.prix);
}

// --- le temps --------------------------------------------------------------

export { MINUTES_PAR_JOUR, minuteDeJeu, prochaineAube, prochainMinuit };

// --- les dés, venus du serveur ----------------------------------------------

export type Avantage = "advantage" | "normal" | "disadvantage";
export interface Jets {
  /** Le total d'un jet de sauvegarde du porteur (d20 + son bonus), avec ou sans Avantage ; lancé par le serveur. */
  sauvegarde(carac: Carac, avantage: Avantage): number;
  /** Un dé de `faces` faces, lancé par le serveur. */
  de(faces: number): number;
}

function lancer(d: { nombre: number; faces: number }, jets: Jets): number {
  let t = 0;
  for (let i = 0; i < d.nombre; i++) t += jets.de(d.faces);
  return t;
}
function dureeEnMinutes(d: z.infer<typeof zDuree>, jets: Jets): number {
  if ("minutes" in d) return d.minutes;
  const n = lancer(d.des, jets) * (d.fois ?? 1);
  return d.unite === "heure" ? n * 60 : n;
}

// --- l'état propre d'une affliction -----------------------------------------

export const FAMILLES = ["poison", "contagion", "peur", "tension", "enduit", "dependance"] as const;
export type Famille = (typeof FAMILLES)[number];

export const zEtatDAffliction = z.object({
  cle: z.string().min(1),
  famille: z.enum(FAMILLES),
  /** Le porteur ne sait pas qu'il l'a (un poison bu à son insu) : rien n'en part au navigateur avant ses effets, et alors sans son nom. */
  ignore: z.literal(true).optional(),
  /** Rien ne se voit encore (Larmes de minuit avant minuit, contagion en incubation). */
  dormante: z.literal(true).optional(),
  reussites: z.number().int().nonnegative().optional(),
  /** La minute de jeu du prochain jet (toutes les 24 heures, minuit, aube) ou de la fin d'incubation. */
  prochain: z.number().int().optional(),
  /** Les niveaux d'Épuisement que l'affliction a posés (et qu'elle reprend en finissant, Fièvre rieuse). */
  epuisement: z.number().int().nonnegative().optional(),
  /** Récupération réussie : l'Avantage aux jets contre la contagion jusqu'à cette minute. */
  avantageJusqua: z.number().int().optional(),
  /** Onguent : la contagion est réprimée jusqu'à cette minute ; `repitMinutes`, le total réprimé de suite. */
  repitJusqua: z.number().int().optional(),
  repitMinutes: z.number().int().nonnegative().optional(),
  /** Ce qui réveille l'Inconscient de ce poison. */
  reveil: z.array(z.enum(["degats", "secoue"])).optional(),
  /** Le JS répété propre : quand, DD, dégâts d'un échec, réussites pour finir. */
  repetition: z
    .object({ quand: z.enum(["debut_tour", "24h", "repos_long", "aube"]), caracteristique: zCarac, dd: z.number().int(), degats: zDegats.optional(), pourFinir: z.number().int().positive().optional() })
    .optional(),
  /** Teinture pâle : les dégâts du poison, qui ne se soignent pas tant qu'il dure. */
  degatsNonSoignables: z.number().int().nonnegative().optional(),
  /** Arme enduite : l'objet et les doses (projectiles) qui restent. */
  doses: z.number().int().positive().optional(),
  /**
   * Les Repos longs (leur minute de fin) pris par la personne qui joue sans
   * que le serveur ait pu lire le mal caché (le secret est au MJ) : le
   * prochain geste du MJ les rejoue, dans l'ordre (`rejouerLesReposEnAttente`).
   */
  reposEnAttente: z.array(z.number().int()).optional(),
  /** V4-218 : les prises d'une substance, et la dépendance quand elle s'est installée. */
  dependance: zDependance.optional(),
});
export type EtatDAffliction = z.infer<typeof zEtatDAffliction>;

/** Ce qu'une décision demande au serveur d'écrire : jamais en silence, chaque pas a son fait. */
export interface Consequence {
  degats: { porteur: string; montant: number; type: string }[];
  /** Niveaux d'Épuisement à ajouter (négatif : à retirer), par porteur. */
  epuisement: { porteur: string; niveaux: number }[];
  poser: ActiveDurableEffect[];
  remplacer: ActiveDurableEffect[];
  retirer: string[];
  faits: string[];
  /** V4-303 : les mêmes faits, en données. */
  types: FaitNarrable[];
}
export function consequenceVide(): Consequence {
  return { degats: [], epuisement: [], poser: [], remplacer: [], retirer: [], faits: [], types: [] };
}
/** Range le fait typé et ajoute sa phrase. */
const dit = (c: Consequence, f: FaitADire): void => void c.faits.push(fait(c.types, f));
/** Une conséquence neuve qui dit ce fait. */
function avecFait(f: FaitADire, plus: Partial<Omit<Consequence, "faits" | "types">> = {}): Consequence {
  const c = { ...consequenceVide(), ...plus };
  dit(c, f);
  return c;
}
/** Deux conséquences en une : la plus récente gagne sur un même effet. */
export function fusionner(a: Consequence, b: Consequence): Consequence {
  return {
    degats: [...a.degats, ...b.degats],
    epuisement: [...a.epuisement, ...b.epuisement],
    poser: [...a.poser, ...b.poser],
    remplacer: [...a.remplacer.filter((x) => !b.remplacer.some((y) => y.instanceId === x.instanceId) && !b.retirer.includes(x.instanceId)), ...b.remplacer],
    retirer: [...a.retirer, ...b.retirer],
    faits: [...a.faits, ...b.faits],
    types: [...a.types, ...b.types],
  };
}

interface Pose {
  porteur: string;
  source: string;
  /** Le nom du porteur, pour les faits. */
  qui: string;
  round: number | null;
  /** La minute de jeu de la pose. */
  maintenant: number;
}

/** Le nom que porte un mal que le porteur ignore : le vrai ne vit que dans `affliction.cle`, que la vue du joueur retire. */
export const MAL_INCONNU = "Un mal inconnu";

function effet(
  p: Pose,
  o: { id: string; label: string; conditions: string[]; minutes: number | null; affliction: EtatDAffliction; modifiers?: Modifier[]; repeatSave?: ActiveDurableEffect["repeatSave"]; item?: string },
): ActiveDurableEffect {
  const cache = o.affliction.ignore === true;
  const cle = cache ? "mal" : o.affliction.cle;
  return {
    instanceId: `affliction:${cache ? "mal" : o.id}:${p.porteur}:${p.maintenant}`,
    effectId: cache ? "mal" : o.id,
    activationId: `affliction:${cle}`,
    label: cache ? MAL_INCONNU : o.label,
    bearer: p.porteur,
    source: cache ? p.porteur : p.source,
    conditions: o.conditions,
    modifiers: (o.modifiers ?? []).map((m) => (cache ? { ...m, source: "affliction:mal", label: MAL_INCONNU } : m)),
    concentration: false,
    endsOn: [],
    remainingRounds: o.minutes === null ? null : Math.round(o.minutes * 10),
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: p.round,
    ...(o.repeatSave ? { repeatSave: o.repeatSave } : {}),
    ...(o.item ? { item: o.item } : {}),
    ruleKey: `affliction:${cle}`,
    affliction: o.affliction,
  };
}

const NOMS_D_ETATS: Record<string, string> = {
  poisoned: "Empoisonné",
  paralyzed: "Paralysé",
  unconscious: "Inconscient",
  blinded: "Aveuglé",
  incapacitated: "Neutralisé",
  frightened: "Effrayé",
  stunned: "Étourdi",
};
const etatsEnMots = (e: readonly string[]) => e.map((k) => NOMS_D_ETATS[k] ?? k).join(", ");
const caracFr: Record<Carac, string> = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };

// --- le poison ----------------------------------------------------------------

export interface Exposition extends Pose {
  /** Le porteur ne sait pas qu'il a pris ce poison (bu à son insu). */
  aSonInsu?: boolean;
  /** Une dose partielle (ingestion) : l'Avantage au jet (SRD). */
  dosePartielle?: boolean;
  /** Le porteur est immunisé contre l'état Empoisonné ou les dégâts de poison : lu sur sa fiche par le serveur. */
  immuniseAuPoison?: boolean;
}

/**
 * Une créature exposée à un poison : le jet, les dégâts, ce qui dure. Un poison
 * différé (Larmes de minuit) pose seulement son attente : le jet vient à minuit.
 */
export function exposerAuPoison(poison: Poison, x: Exposition, jets: Jets): Consequence {
  const c = consequenceVide();
  if (poison.basique) {
    // Pris à son insu, le poison ne dit ni sa clé ni son nom : seulement son effet (règle 5).
    const subi = x.aSonInsu ? { cle: "", nom: "Poison" } : { cle: poison.cle, nom: poison.nom };
    // V4-132 (SRD 5.1) : la fiole de 2014 laisse un jet de sauvegarde (Constitution DD 10) ; réussi, rien.
    if (poison.sauvegarde) {
      const total = jets.sauvegarde(poison.sauvegarde.caracteristique, "normal");
      if (total >= poison.sauvegarde.dd) {
        dit(c, { sorte: "resiste_au_poison_basique", acteur: ref(x.porteur, x.qui), moyen: subi, mesures: { total, dd: poison.sauvegarde.dd }, issue: "reussite" });
        return c;
      }
    }
    c.degats.push({ porteur: x.porteur, montant: lancer(poison.basique.degats, jets), type: poison.basique.degats.type });
    dit(c, { sorte: "subit_le_poison", acteur: ref(x.porteur, x.qui), moyen: subi, mesures: { degats: c.degats[0]!.montant } });
    return c;
  }
  if (x.immuniseAuPoison) {
    dit(c, { sorte: "ne_craint_pas_le_poison", acteur: ref(x.porteur, x.qui), ...(x.aSonInsu ? {} : { moyen: { cle: poison.cle, nom: poison.nom } }) });
    return c;
  }
  const sauvegarde = poison.sauvegarde!;
  if (poison.differe === "minuit") {
    c.poser.push(
      effet(x, {
        id: poison.cle,
        label: poison.nom,
        conditions: [],
        minutes: null,
        affliction: { cle: poison.cle, famille: "poison", dormante: true, prochain: prochainMinuit(x.maintenant), ...(x.aSonInsu ? { ignore: true } : {}) },
      }),
    );
    if (!x.aSonInsu) dit(c, { sorte: "poison_differe", acteur: ref(x.porteur, x.qui), moyen: { cle: poison.cle, nom: poison.nom } });
    return c;
  }
  const total = jets.sauvegarde(sauvegarde.caracteristique, x.dosePartielle ? "advantage" : "normal");
  return issueDuPoison(poison, x, total, jets);
}

/** Le jet de sauvegarde d'un poison est connu (`total`) : dégâts, états, ce qui dure. */
function issueDuPoison(poison: Poison, x: Exposition, total: number, jets: Jets): Consequence {
  const c = consequenceVide();
  const s = poison.sauvegarde!;
  const echec = poison.echec!;
  const reussi = total >= s.dd;
  const nom = x.aSonInsu ? "un poison" : poison.nom;
  const jet = { acteur: ref(x.porteur, x.qui), moyen: { cle: x.aSonInsu ? "" : poison.cle, nom }, sauvegarde: caracFr[s.caracteristique] };
  const des = echec.degats;
  const montant = des ? lancer(des, jets) : 0;
  if (reussi) {
    const moitie = poison.reussite === "moitie" && des ? Math.floor(montant / 2) : 0;
    if (moitie > 0) c.degats.push({ porteur: x.porteur, montant: moitie, type: des!.type });
    dit(c, { sorte: "resiste_au_mal", ...jet, mesures: { total, dd: s.dd, ...(moitie > 0 ? { degats: moitie } : {}) }, issue: "reussite" });
    return c;
  }
  if (des) c.degats.push({ porteur: x.porteur, montant, type: des.type });
  const etats = [...(echec.etats ?? []), ...(echec.etatsSiRateDe5 && s.dd - total >= 5 ? echec.etatsSiRateDe5 : [])];
  const r = poison.repetition;
  if (etats.length > 0 || r !== undefined) {
    const minutes = echec.duree ? dureeEnMinutes(echec.duree, jets) : null;
    const propre = r && r.quand !== "fin_tour" ? { quand: r.quand, caracteristique: s.caracteristique, dd: s.dd, ...(r.degatsSurEchec ? { degats: r.degatsSurEchec } : {}), pourFinir: r.reussitesPourFinir } : undefined;
    c.poser.push(
      effet(x, {
        id: poison.cle,
        label: poison.nom,
        conditions: etats,
        minutes,
        modifiers: echec.vitesseMoitie ? [{ target: "speed_halved", op: "add", value: 1, source: `affliction:${poison.cle}`, label: poison.nom, layer: 7 }] : [],
        ...(r?.quand === "fin_tour" ? { repeatSave: { ability: s.caracteristique, dc: s.dd } } : {}),
        affliction: {
          cle: poison.cle,
          famille: "poison",
          ...(x.aSonInsu ? { ignore: true as const } : {}),
          ...(propre ? { repetition: propre, reussites: 0 } : {}),
          ...(propre?.quand === "24h" ? { prochain: x.maintenant + MINUTES_PAR_JOUR } : {}),
          ...(poison.reveil && etats.includes("unconscious") ? { reveil: poison.reveil } : {}),
          ...(poison.soinsBloques && des ? { degatsNonSoignables: montant } : {}),
        },
      }),
    );
  }
  const suite = [etats.length > 0 ? etatsEnMots(etats) : null, echec.note ?? null].filter(Boolean).join(", ");
  dit(c, { sorte: "succombe_au_mal", ...jet, mesures: { total, dd: s.dd, ...(des ? { degats: montant } : {}) }, issue: "echec", ...(suite ? { texte: suite } : {}) });
  return c;
}

// --- ce qui fait avancer une affliction ---------------------------------------

/** Ce qui met fin à une affliction, d'après le SRD : un remède dit son nom. */
export const REMEDES = ["fin_empoisonne", "lesser-restoration", "greater-restoration", "heal", "onguent"] as const;
export type Remede = (typeof REMEDES)[number];

export type MomentDAffliction =
  | { kind: "debut_tour"; acteur: string }
  /** Le temps du jeu atteint cette minute : jets de 24 heures, minuit, aube, fin d'incubation, fin d'un répit. */
  | { kind: "temps"; jusqua: number }
  | { kind: "repos_long"; porteur: string; fin: number }
  | { kind: "degats"; porteur: string; type: string; maintenant: number; round: number | null }
  | { kind: "secoue"; porteur: string }
  | { kind: "remede"; porteur: string; remede: Remede; maintenant: number };

export interface ContexteDAvance {
  /** Le nom du porteur, pour les faits. */
  qui(porteur: string): string;
  /** Son niveau d'Épuisement actuel (toutes sources) : la Peste des égouts finit quand il tombe à 0. */
  epuisement(porteur: string): number;
  tables?: TablesDAfflictions;
}

const reussitDe = (total: number, dd: number) => total >= dd;

/**
 * Fait avancer les afflictions des effets actifs face à un moment du jeu. Seuls
 * les effets qui portent une affliction sont lus ; les autres ne bougent pas.
 * Les dés viennent de `jets` (le serveur) ; tout départ est dit.
 */
export function avancerLesAfflictions(effets: readonly ActiveDurableEffect[], moment: MomentDAffliction, jets: Jets, ctx: ContexteDAvance): Consequence {
  let c = consequenceVide();
  for (const e of effets) {
    if (!e.affliction) continue;
    const a = e.affliction;
    if (a.famille === "poison") c = fusionner(c, avancerPoison(e, a, moment, jets, ctx));
    else if (a.famille === "contagion") c = fusionner(c, avancerContagion(e, a, moment, jets, ctx, effets));
    else if (a.famille === "tension" || a.famille === "peur") c = fusionner(c, avancerEsprit(e, moment, ctx));
    else if (a.famille === "dependance" && a.dependance) c = fusionner(c, avancerDependance(e, a.dependance, moment, jets, ctx));
  }
  return c;
}

function fin(e: ActiveDurableEffect, f: FaitADire): Consequence {
  return avecFait(f, { retirer: [e.instanceId] });
}
const nomVu = (e: ActiveDurableEffect) => (e.affliction?.ignore ? "le mal" : e.label);
/** Le mal tel qu'on le nomme : ignoré, le fait n'en porte ni la clé ni le nom (règle 5). */
const malVu = (e: ActiveDurableEffect, nom: string = nomVu(e)) => ({ cle: e.affliction?.ignore ? "" : (e.affliction?.cle ?? ""), nom });

function jetRepete(e: ActiveDurableEffect, a: EtatDAffliction, jets: Jets, ctx: ContexteDAvance, avantage: Avantage = "normal"): { e: ActiveDurableEffect; c: Consequence; fini: boolean } {
  const r = a.repetition!;
  const c = consequenceVide();
  const total = jets.sauvegarde(r.caracteristique, avantage);
  const jet = { acteur: ref(e.bearer, ctx.qui(e.bearer)), moyen: malVu(e), sauvegarde: caracFr[r.caracteristique] };
  if (reussitDe(total, r.dd)) {
    const reussites = (a.reussites ?? 0) + 1;
    if (reussites >= (r.pourFinir ?? 1)) return { e, c: fin(e, { sorte: "se_remet_du_mal", ...jet, mesures: { total, dd: r.dd, compte: reussites }, issue: "reussite" }), fini: true };
    dit(c, { sorte: "tient_bon_contre_le_mal", ...jet, mesures: { total, dd: r.dd, compte: reussites, sur: r.pourFinir! }, issue: "reussite" });
    return { e: { ...e, affliction: { ...a, reussites } }, c, fini: false };
  }
  const montant = r.degats ? lancer(r.degats, jets) : 0;
  if (montant > 0) c.degats.push({ porteur: e.bearer, montant, type: r.degats!.type });
  dit(c, { sorte: "souffre_du_mal", ...jet, mesures: { total, dd: r.dd, ...(montant > 0 ? { degats: montant } : {}) }, issue: "echec" });
  const nonSoignables = a.degatsNonSoignables !== undefined ? { degatsNonSoignables: a.degatsNonSoignables + montant } : {};
  return { e: { ...e, affliction: { ...a, ...nonSoignables } }, c, fini: false };
}

function avancerPoison(e: ActiveDurableEffect, a: EtatDAffliction, m: MomentDAffliction, jets: Jets, ctx: ContexteDAvance): Consequence {
  const tables = ctx.tables ?? AFFLICTIONS_SRD;
  switch (m.kind) {
    case "debut_tour": {
      if (m.acteur !== e.bearer || a.repetition?.quand !== "debut_tour") return consequenceVide();
      const r = jetRepete(e, a, jets, ctx);
      return r.fini ? r.c : { ...r.c, remplacer: [r.e] };
    }
    case "temps": {
      // Larmes de minuit : aux douze coups, le jet, puis plus rien.
      if (a.dormante && a.prochain !== undefined && a.prochain <= m.jusqua) {
        const poison = poisonDuSrd(a.cle, tables);
        if (!poison?.sauvegarde) return fin(e, { sorte: "mal_dissipe", moyen: malVu(e) });
        const total = jets.sauvegarde(poison.sauvegarde.caracteristique, "normal");
        const x: Exposition = { porteur: e.bearer, source: e.source, qui: ctx.qui(e.bearer), round: null, maintenant: a.prochain, ...(a.ignore ? { aSonInsu: true } : {}) };
        const issue = issueDuPoison(poison, x, total, jets);
        const minuit = avecFait({ sorte: "minuit_sonne" });
        return { ...issue, retirer: [e.instanceId], faits: [...minuit.faits, ...issue.faits], types: [...minuit.types, ...issue.types] };
      }
      if (a.repetition?.quand !== "24h" || a.prochain === undefined) return consequenceVide();
      let cur = e;
      let c = consequenceVide();
      while (cur.affliction!.prochain! <= m.jusqua) {
        const r = jetRepete(cur, cur.affliction!, jets, ctx);
        c = fusionner(c, r.c);
        if (r.fini) return c;
        cur = { ...r.e, affliction: { ...r.e.affliction!, prochain: cur.affliction!.prochain! + MINUTES_PAR_JOUR } };
      }
      return cur === e ? c : { ...c, remplacer: [cur] };
    }
    case "degats":
    case "secoue": {
      const pourquoi = m.kind === "degats" ? "degats" : "secoue";
      if (m.porteur !== e.bearer || !a.reveil?.includes(pourquoi) || !e.conditions.includes("unconscious")) return consequenceVide();
      return avecFait(
        { sorte: "reprend_conscience", acteur: ref(e.bearer, ctx.qui(e.bearer)), ...(pourquoi === "secoue" ? { circonstances: ["secoue" as const] } : {}) },
        { remplacer: [{ ...e, conditions: e.conditions.filter((k) => k !== "unconscious") }] },
      );
    }
    case "remede": {
      // « Tout effet qui met fin à l'état Empoisonné neutralise ce poison » ; Restauration partielle et Guérison y mettent fin.
      if (m.porteur !== e.bearer || !["fin_empoisonne", "lesser-restoration", "heal"].includes(m.remede)) return consequenceVide();
      return fin(e, { sorte: "mal_neutralise", cible: ref(e.bearer, ctx.qui(e.bearer)), moyen: malVu(e) });
    }
    default:
      return consequenceVide();
  }
}

function avancerEsprit(e: ActiveDurableEffect, m: MomentDAffliction, ctx: ContexteDAvance): Consequence {
  if (m.kind !== "remede" || m.porteur !== e.bearer) return consequenceVide();
  const tables = ctx.tables ?? AFFLICTIONS_SRD;
  const p = tables.tension.prolonges;
  const levent = e.affliction!.famille === "peur" ? ["lesser-restoration", "greater-restoration", "heal"] : e.effectId === "tension-indefini" ? p.indefini.levent : e.effectId === "tension-long" ? p.long.levent : p.court.levent;
  return levent.includes(m.remede) ? fin(e, { sorte: "mal_quitte", cible: ref(e.bearer, ctx.qui(e.bearer)), moyen: malVu(e, e.label) }) : consequenceVide();
}

// --- la contagion -------------------------------------------------------------

export interface ExpositionAContagion extends Exposition {
  /** Le type de la créature (`humanoid`, `beast`) et son espèce (`gnome`), lus sur sa fiche ; `null` : inconnu, la règle ne refuse pas. */
  typeDeCreature: string | null;
  espece: string | null;
  /** Déjà infectée par cette contagion, ou immunisée (Fièvre rieuse vaincue) : rien de neuf. */
  dejaAtteinte: boolean;
  /** Le jet de propagation plutôt que celui d'exposition (au contact d'une créature infectée). */
  parPropagation?: boolean;
}

/** Une immunité (contagion vaincue) ou un répit (propagation repoussée) : un effet sans état, qui dure. */
function immunite(x: Pose, cle: string, label: string, minutes: number): ActiveDurableEffect {
  return effet(x, { id: `immunite-${cle}`, label, conditions: [], minutes, affliction: { cle: `immunite:${cle}`, famille: "contagion" } });
}

/**
 * Le porteur est-il déjà atteint par cette contagion, immunisé, ou en répit
 * contre cette source ? Alors une nouvelle exposition ne fait rien.
 */
export function dejaAtteint(effets: readonly ActiveDurableEffect[], porteur: string, cle: string, source?: string): boolean {
  const vues = new Set([cle, `immunite:${cle}`, ...(source ? [`immunite:${cle}:${source}`] : [])]);
  return effets.some((e) => e.bearer === porteur && e.affliction !== undefined && vues.has(e.affliction.cle));
}

/** La contagion peut-elle prendre sur cette créature (type, espèce) ? */
/** Une espèce comparée sans casse ni accent : « Gnome-des-forêts » est une lignée de « gnome ». */
const sansAccent = (t: string) => t.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function contagionPossible(c: Contagion, typeDeCreature: string | null, espece: string | null): boolean {
  if (typeDeCreature !== null && !c.cibles.types.includes(typeDeCreature.toLowerCase())) return false;
  if (espece !== null) {
    const e = sansAccent(espece);
    if ((c.cibles.saufEspeces ?? []).some((x) => e === x || e.startsWith(`${x}-`) || e.startsWith(`${x}_`))) return false;
  }
  return true;
}

export function exposerALaContagion(contagion: Contagion, x: ExpositionAContagion, jets: Jets): Consequence {
  const c = consequenceVide();
  if (x.dejaAtteinte || !contagionPossible(contagion, x.typeDeCreature, x.espece)) return c;
  const s = x.parPropagation ? contagion.propagation?.sauvegarde : contagion.exposition;
  const nom = x.aSonInsu ? "un mal" : contagion.nom;
  if (s) {
    const total = jets.sauvegarde(s.caracteristique, "normal");
    const jet = { acteur: ref(x.porteur, x.qui), moyen: { cle: x.aSonInsu ? "" : contagion.cle, nom }, sauvegarde: caracFr[s.caracteristique], mesures: { total, dd: s.dd } };
    if (reussitDe(total, s.dd)) {
      if (x.parPropagation && contagion.propagation) c.poser.push(immunite(x, `${contagion.cle}:${x.source}`, `Répit : ${contagion.nom}`, contagion.propagation.repitHeures * 60));
      if (!x.aSonInsu) dit(c, { sorte: "echappe_au_mal", ...jet, issue: "reussite" });
      return c;
    }
    if (!x.aSonInsu) dit(c, { sorte: "contracte_le_mal", ...jet, issue: "echec" });
  }
  const base: EtatDAffliction = { cle: contagion.cle, famille: "contagion", ...(x.aSonInsu ? { ignore: true as const } : {}) };
  if (contagion.incubationJours) {
    const jours = lancer(contagion.incubationJours, jets);
    c.poser.push(effet(x, { id: contagion.cle, label: contagion.nom, conditions: [], minutes: null, affliction: { ...base, dormante: true, prochain: x.maintenant + jours * MINUTES_PAR_JOUR } }));
    return c;
  }
  const e = effet(x, { id: contagion.cle, label: contagion.nom, conditions: [], minutes: null, affliction: base });
  const m = manifester(e, contagion, x.maintenant, x.qui);
  return { ...fusionner(c, m.c), poser: [m.e] };
}

/** Une créature qui pourrait attraper une contagion : sa clé de porteur, son nom, son type et son espèce (`null` : inconnus, la règle ne refuse pas). */
export interface Exposable {
  cle: string;
  qui: string;
  typeDeCreature: string | null;
  espece: string | null;
}

/** Les contagions d'une créature qui se propagent par ce déclencheur (la règle de la donnée), incubation comprise : elle est infectée. */
function contagionsQuiSePropagent(effets: readonly ActiveDurableEffect[], porteur: string, declencheur: "emanation_debut_tour" | "contact_peau", tables: TablesDAfflictions): Contagion[] {
  return effets.flatMap((e) => {
    if (e.bearer !== porteur || e.affliction?.famille !== "contagion") return [];
    const k = contagionDuSrd(e.affliction.cle, tables);
    return k && k.propagation?.declencheur === declencheur ? [k] : [];
  });
}

function seTransmet(effets: readonly ActiveDurableEffect[], k: Contagion, malade: string, cible: Exposable, maintenant: number, jets: Jets): Consequence {
  return exposerALaContagion(
    k,
    { porteur: cible.cle, source: malade, qui: cible.qui, round: null, maintenant, typeDeCreature: cible.typeDeCreature, espece: cible.espece, dejaAtteinte: dejaAtteint(effets, cible.cle, k.cle, malade), parPropagation: true },
    jets,
  );
}

/**
 * Le début du tour de `entrant` : chaque malade dont la contagion se propage
 * en émanation (Fièvre rieuse, 3 m) et qui le tient dans son rayon lui fait
 * faire le jet de la règle. Un jeton non posé : on ne sait pas, rien ne passe.
 */
export function propagationParEmanation(
  effets: readonly ActiveDurableEffect[],
  creatures: readonly (Exposable & { position: Point | null })[],
  entrant: string,
  maintenant: number,
  jets: Jets,
  tables: TablesDAfflictions = AFFLICTIONS_SRD,
): Consequence {
  let c = consequenceVide();
  const lui = creatures.find((x) => x.cle === entrant);
  if (!lui?.position) return c;
  for (const malade of creatures) {
    if (malade.cle === entrant || !malade.position) continue;
    for (const k of contagionsQuiSePropagent(effets, malade.cle, "emanation_debut_tour", tables)) {
      const rayon = k.propagation!.rayonM ?? 0;
      if (!inArea({ shape: "emanation", size: rayon }, malade.position, malade.position, lui.position)) continue;
      c = fusionner(c, seTransmet([...effets, ...c.poser], k, malade.cle, lui, maintenant, jets));
    }
  }
  return c;
}

/** La peau de `cible` touche celle de `malade` (une empoignade, la décision du MJ) : la contagion qui passe ainsi (Pourriture oculaire) demande son jet. */
export function propagationParContact(effets: readonly ActiveDurableEffect[], cible: Exposable, malade: string, maintenant: number, jets: Jets, tables: TablesDAfflictions = AFFLICTIONS_SRD): Consequence {
  let c = consequenceVide();
  for (const k of contagionsQuiSePropagent(effets, malade, "contact_peau", tables)) c = fusionner(c, seTransmet([...effets, ...c.poser], k, malade, cible, maintenant, jets));
  return c;
}

/** La fin de l'incubation : les symptômes, et le calendrier de la lutte. */
function manifester(e: ActiveDurableEffect, k: Contagion, a: number, qui: string): { e: ActiveDurableEffect; c: Consequence } {
  const c = consequenceVide();
  const niveaux = k.symptomes.epuisement ?? 0;
  if (niveaux > 0) c.epuisement.push({ porteur: e.bearer, niveaux });
  const etats = k.symptomes.etats ?? [];
  const reste: EtatDAffliction = { ...e.affliction! };
  delete reste.dormante;
  delete reste.prochain;
  const prochain = k.lutte.quand === "aube" ? prochaineAube(a) : undefined;
  dit(c, {
    sorte: "tombe_malade",
    acteur: ref(e.bearer, qui),
    ...(e.affliction!.ignore ? {} : { moyen: { cle: k.cle, nom: k.nom } }),
    ...(niveaux > 0 ? { mesures: { epuisement: niveaux } } : {}),
    ...(etats.length > 0 ? { texte: etatsEnMots(etats) } : {}),
  });
  return {
    e: { ...e, conditions: etats, affliction: { ...reste, ...(niveaux > 0 ? { epuisement: niveaux } : {}), ...(prochain !== undefined ? { prochain } : {}), reussites: 0 } },
    c,
  };
}

function avancerContagion(e: ActiveDurableEffect, a: EtatDAffliction, m: MomentDAffliction, jets: Jets, ctx: ContexteDAvance, effets: readonly ActiveDurableEffect[]): Consequence {
  const k = contagionDuSrd(a.cle, ctx.tables);
  if (!k) return consequenceVide();
  const qui = ctx.qui(e.bearer);
  const avantage = (t: number): Avantage => (a.avantageJusqua !== undefined && a.avantageJusqua >= t ? "advantage" : "normal");
  const acteur = ref(e.bearer, qui);
  const vaincue = (cur: ActiveDurableEffect, comment: Partial<FaitADire>, quand: number): Consequence => {
    const c = fin(cur, { sorte: "guerit_du_mal", acteur, moyen: malVu(cur), ...comment });
    const niveaux = cur.affliction!.epuisement ?? 0;
    // Fièvre rieuse : son niveau d'Épuisement dure « jusqu'à ce que la contagion prenne fin ».
    if (niveaux > 0 && k.lutte.finAEpuisementZero !== true) c.epuisement.push({ porteur: cur.bearer, niveaux: -niveaux });
    if (k.lutte.immuniteJours) c.poser.push(immunite({ porteur: cur.bearer, source: cur.bearer, qui, round: null, maintenant: quand }, k.cle, `Immunisé : ${k.nom}`, k.lutte.immuniteJours * MINUTES_PAR_JOUR));
    return c;
  };
  switch (m.kind) {
    case "temps": {
      let cur = e;
      let c = consequenceVide();
      if (cur.affliction!.dormante && cur.affliction!.prochain !== undefined && cur.affliction!.prochain <= m.jusqua) {
        const r = manifester(cur, k, cur.affliction!.prochain, qui);
        cur = r.e;
        c = fusionner(c, r.c);
      }
      // L'onguent : le répit fini, la contagion reprend, ou s'achève après son total.
      const at = cur.affliction!;
      if (at.repitJusqua !== undefined && at.repitJusqua <= m.jusqua) {
        const onguent = k.lutte.onguent;
        if (onguent && (at.repitMinutes ?? 0) >= onguent.totalHeuresPourFinir * 60) return fusionner(c, fin(cur, { sorte: "guerit_par_onguent", acteur, moyen: malVu(cur) }));
        const reste: EtatDAffliction = { ...at };
        delete reste.repitJusqua;
        delete reste.repitMinutes;
        cur = { ...cur, conditions: k.symptomes.etats ?? [], affliction: reste };
        dit(c, { sorte: "mal_reprend", cible: acteur, moyen: malVu(cur) });
      }
      // À l'aube, chaque jour : la lutte (Peste des égouts).
      if (k.lutte.quand === "aube" && k.lutte.sauvegarde && !cur.affliction!.dormante) {
        let niveauActuel = ctx.epuisement(cur.bearer) + c.epuisement.filter((x) => x.porteur === cur.bearer).reduce((s, x) => s + x.niveaux, 0);
        while (cur.affliction!.prochain !== undefined && cur.affliction!.prochain <= m.jusqua) {
          const quand = cur.affliction!.prochain;
          const s = k.lutte.sauvegarde;
          const total = jets.sauvegarde(s.caracteristique, avantage(quand));
          const jet = { sauvegarde: caracFr[s.caracteristique], mesures: { total, dd: s.dd }, issue: reussitDe(total, s.dd) ? ("reussite" as const) : ("echec" as const) };
          const delta = reussitDe(total, s.dd) ? (k.lutte.reussiteEpuisement ?? 0) : (k.lutte.echecEpuisement ?? 0);
          const applique = Math.max(-niveauActuel, delta);
          if (applique !== 0) c.epuisement.push({ porteur: cur.bearer, niveaux: applique });
          niveauActuel += applique;
          const pose = Math.max(0, (cur.affliction!.epuisement ?? 0) + applique);
          if (k.lutte.finAEpuisementZero && niveauActuel <= 0) return fusionner(c, vaincue(cur, jet, quand));
          dit(c, { sorte: delta < 0 ? "va_mieux_a_l_aube" : "s_affaiblit_a_l_aube", acteur, ...jet, mesures: { ...jet.mesures, epuisement: niveauActuel } });
          cur = { ...cur, affliction: { ...cur.affliction!, epuisement: pose, prochain: quand + MINUTES_PAR_JOUR } };
        }
      }
      return cur === e ? c : { ...c, remplacer: [cur] };
    }
    case "repos_long": {
      if (m.porteur !== e.bearer || a.dormante || k.lutte.quand !== "repos_long" || !k.lutte.sauvegarde) return consequenceVide();
      const s = k.lutte.sauvegarde;
      const total = jets.sauvegarde(s.caracteristique, avantage(m.fin));
      const sauvegarde = caracFr[s.caracteristique];
      const mesures = { total, dd: s.dd };
      if (!reussitDe(total, s.dd)) return avecFait({ sorte: "lutte_contre_le_mal", acteur, moyen: malVu(e), sauvegarde, mesures, issue: "echec" });
      const reussites = (a.reussites ?? 0) + 1;
      if (reussites >= (k.lutte.reussitesPourFinir ?? 1)) return vaincue(e, { sauvegarde, mesures: { ...mesures, compte: reussites }, issue: "reussite" }, m.fin);
      return avecFait(
        { sorte: "gagne_sur_le_mal", acteur, moyen: malVu(e), sauvegarde, mesures: { ...mesures, compte: reussites, sur: k.lutte.reussitesPourFinir! }, issue: "reussite" },
        { remplacer: [{ ...e, affliction: { ...a, reussites } }] },
      );
    }
    case "degats": {
      // Fièvre rieuse : la crise de fou rire, tant que dure son Épuisement.
      const crise = k.crise;
      if (!crise || m.porteur !== e.bearer || a.dormante || (a.epuisement ?? 0) <= 0 || crise.saufDegats.includes(m.type)) return consequenceVide();
      // Déjà en crise : le fou rire dure, il ne se double pas.
      if (effets.some((x) => x.bearer === e.bearer && x.affliction?.cle === `${k.cle}-crise`)) return consequenceVide();
      const s = crise.sauvegarde;
      const total = jets.sauvegarde(s.caracteristique, avantage(m.maintenant));
      const jet = { acteur, sauvegarde: caracFr[s.caracteristique], mesures: { total, dd: s.dd } };
      if (reussitDe(total, s.dd)) return avecFait({ sorte: "reprime_un_fou_rire", ...jet, issue: "reussite" });
      const montant = lancer(crise.degats, jets);
      const x: Pose = { porteur: e.bearer, source: e.source, qui, round: m.round, maintenant: m.maintenant };
      return avecFait(
        { sorte: "pris_d_un_fou_rire", ...jet, mesures: { ...jet.mesures, degats: montant }, issue: "echec", texte: etatsEnMots(crise.etats) },
        {
          degats: [{ porteur: e.bearer, montant, type: crise.degats.type }],
          poser: [effet(x, { id: `${k.cle}-crise`, label: `${a.ignore ? "Crise" : k.nom} : fou rire`, conditions: crise.etats, minutes: crise.dureeMinutes, repeatSave: { ability: s.caracteristique, dc: s.dd }, affliction: { cle: `${k.cle}-crise`, famille: "tension", ...(a.ignore ? { ignore: true as const } : {}) } })],
        },
      );
    }
    case "remede": {
      if (m.porteur !== e.bearer) return consequenceVide();
      const onguent = k.lutte.onguent;
      if (m.remede === "onguent" && onguent && !a.dormante) {
        // Réprimée 24 heures ; un total de 72 heures de suite y met fin.
        const deSuite = a.repitJusqua !== undefined && a.repitJusqua >= m.maintenant;
        const repitMinutes = (deSuite ? (a.repitMinutes ?? 0) : 0) + onguent.repitHeures * 60;
        return avecFait(
          { sorte: "onguent_reprime", cible: acteur, moyen: malVu(e), mesures: { heures: onguent.repitHeures, compte: repitMinutes / 60, sur: onguent.totalHeuresPourFinir } },
          { remplacer: [{ ...e, conditions: [], affliction: { ...a, repitJusqua: m.maintenant + onguent.repitHeures * 60, repitMinutes } }] },
        );
      }
      if ((k.lutte.remedes ?? []).includes(m.remede)) return vaincue(e, { texte: m.remede }, m.maintenant);
      return consequenceVide();
    }
    default:
      return consequenceVide();
  }
}

/**
 * Repos et récupération : après 3 jours de repos, un JS de Constitution DD 15 ;
 * réussi, l'Avantage contre chaque contagion du porteur pendant 24 heures.
 */
export function recuperer(effets: readonly ActiveDurableEffect[], porteur: string, total: number, maintenant: number, qui: string, tables: TablesDAfflictions = AFFLICTIONS_SRD): Consequence {
  const r = tables.contagions.recuperation;
  const siennes = effets.filter((e) => e.bearer === porteur && e.affliction?.famille === "contagion");
  const c = consequenceVide();
  if (siennes.length === 0) return c;
  const jet = { acteur: ref(porteur, qui), sauvegarde: caracFr[r.caracteristique] };
  if (!reussitDe(total, r.dd)) return avecFait({ sorte: "repos_sans_dessus", ...jet, mesures: { total, dd: r.dd }, issue: "echec" });
  return avecFait(
    { sorte: "sort_de_convalescence", ...jet, mesures: { total, dd: r.dd, heures: r.avantageHeures }, issue: "reussite" },
    { remplacer: siennes.map((e) => ({ ...e, affliction: { ...e.affliction!, avantageJusqua: maintenant + r.avantageHeures * 60 } })) },
  );
}

/** Ces minutes de repos valent-elles la convalescence de la règle (3 jours) ? */
export function convalescenceFaite(minutesDeRepos: number, tables: TablesDAfflictions = AFFLICTIONS_SRD): boolean {
  return minutesDeRepos >= tables.contagions.recuperation.jours * MINUTES_PAR_JOUR;
}

// --- la dépendance (V4-218) ---------------------------------------------------

/** La clé de l'effet qui garde les prises d'une substance chez un porteur : un seul par substance. */
export const cleDeDependance = (substance: string) => `dependance-${substance}`;

export const dependanceDe = (effets: readonly ActiveDurableEffect[], porteur: string, substance: string): ActiveDurableEffect | null =>
  effets.find((e) => e.bearer === porteur && e.affliction?.cle === cleDeDependance(substance) && e.affliction.dependance !== undefined) ?? null;

const jetDe = (jets: Jets): JetDeDependance => (carac, avantage) => jets.sauvegarde(carac, avantage);

/** Ce que l'effet montre et fait, d'après l'état : il dort tant que la dépendance n'est pas là, et ne pèse que pendant le manque. */
function vueDeLaDependance(d: Dependance, substance: string, nom: string): { label: string; modifiers: Modifier[]; affliction: EtatDAffliction } {
  const label = !d.installee ? nom : d.installee.manque ? `En manque : ${nom}` : `Dépendance : ${nom}`;
  const pese = d.installee?.manque && "desavantage" in d.regle.manque ? d.regle.manque.desavantage : null;
  return {
    label,
    modifiers: pese ? [{ target: `check.${pese}`, op: "disadvantage", source: `affliction:${cleDeDependance(substance)}`, label, layer: 7 }] : [],
    affliction: { cle: cleDeDependance(substance), famille: "dependance", ...(d.installee ? {} : { dormante: true as const }), dependance: d },
  };
}

const nomDeLaSubstance = (e: ActiveDurableEffect) => e.label.replace(/^(En manque|Dépendance) : /, "");

/** L'étape décidée, dite en ce qu'il faut écrire : l'effet remplacé, ou retiré s'il n'y a plus rien à retenir. */
function ecrireLEtape(e: ActiveDurableEffect, d: Dependance, r: Etape): Consequence {
  const c = consequenceVide();
  if (r.epuisement !== 0) c.epuisement.push({ porteur: e.bearer, niveaux: r.epuisement });
  c.faits.push(...r.faits);
  c.types.push(...r.types);
  if (!r.etat) c.retirer.push(e.instanceId);
  else if (r.etat !== d) c.remplacer.push({ ...e, ...vueDeLaDependance(r.etat, e.affliction!.cle.slice(cleDeDependance("").length), nomDeLaSubstance(e)) });
  return c;
}

/** Une dose prise : ce que la dépendance en retient. `tolerance` : la personne en dépendait déjà, l'effet ne dure que la moitié. */
export function prendreUneSubstance(effets: readonly ActiveDurableEffect[], x: Pose & { substance: string; nom: string; regle: RegleDeDependance }, jets: Jets): { consequence: Consequence; tolerance: boolean } {
  const deja = dependanceDe(effets, x.porteur, x.substance);
  const r = prendreUneDose(deja?.affliction?.dependance ?? null, x.regle, { qui: x.qui, nom: x.nom, porteur: x.porteur, substance: x.substance, maintenant: x.maintenant }, jetDe(jets));
  if (deja) return { consequence: ecrireLEtape(deja, deja.affliction!.dependance!, r), tolerance: r.tolerance };
  const c = consequenceVide();
  c.faits.push(...r.faits);
  c.types.push(...r.types);
  if (r.etat) {
    const vue = vueDeLaDependance(r.etat, x.substance, x.nom);
    c.poser.push(effet(x, { id: cleDeDependance(x.substance), label: vue.label, conditions: [], minutes: null, modifiers: vue.modifiers, affliction: vue.affliction }));
  }
  return { consequence: c, tolerance: r.tolerance };
}

function avancerDependance(e: ActiveDurableEffect, d: Dependance, m: MomentDAffliction, jets: Jets, ctx: ContexteDAvance): Consequence {
  const x = { qui: ctx.qui(e.bearer), nom: nomDeLaSubstance(e), porteur: e.bearer, substance: e.affliction!.cle.slice(cleDeDependance("").length) };
  switch (m.kind) {
    case "temps":
      return ecrireLEtape(e, d, passerLeTemps(d, m.jusqua, x, jetDe(jets)));
    case "repos_long":
      return m.porteur === e.bearer ? ecrireLEtape(e, d, { etat: apresUnReposLong(d), epuisement: 0, faits: [], types: [] }) : consequenceVide();
    case "remede": {
      if (m.porteur !== e.bearer) return consequenceVide();
      if (m.remede === "lesser-restoration") return ecrireLEtape(e, d, soignerParUnSort(d, "partielle", x));
      return m.remede === "greater-restoration" || m.remede === "heal" ? ecrireLEtape(e, d, soignerParUnSort(d, "complete", x)) : consequenceVide();
    }
    default:
      return consequenceVide();
  }
}

/** Un jour de repos sous des soins (Médecine) : l'Avantage au prochain jet de chaque sevrage en cours. */
export function veillerSurLesSevrages(effets: readonly ActiveDurableEffect[], porteur: string, total: number, qui: string): Consequence {
  return effets.reduce((c, e) => {
    const d = e.bearer === porteur ? e.affliction?.dependance : undefined;
    return d?.installee ? fusionner(c, ecrireLEtape(e, d, veillerSurLeSevrage(d, total, { qui, nom: nomDeLaSubstance(e), porteur, substance: e.affliction!.cle.slice(cleDeDependance("").length) }))) : c;
  }, consequenceVide());
}

/** Les niveaux d'Épuisement qu'un Repos long ne retire pas : ceux d'un manque sévère. */
export function epuisementSansRepos(effets: readonly ActiveDurableEffect[], porteur: string): number {
  return effets.reduce((s, e) => s + (e.bearer === porteur && e.affliction?.dependance ? epuisementTenace(e.affliction.dependance) : 0), 0);
}

/** Les niveaux d'Épuisement que les afflictions de ce porteur ont posés, contagions et manque confondus. */
export function epuisementDesAfflictions(effets: readonly ActiveDurableEffect[], porteur: string): number {
  return effets.reduce((s, e) => s + (e.bearer !== porteur ? 0 : e.affliction?.famille === "contagion" ? (e.affliction.epuisement ?? 0) : (e.affliction?.dependance?.epuisement ?? 0)), 0);
}

/** Peste des égouts : tant que dure l'Épuisement, les dés de vie ne rendent que la moitié, et un Repos long ne rend ni PV ni niveau d'Épuisement. */
export function entraveDuRepos(effets: readonly ActiveDurableEffect[], porteur: string, epuisement: number, tables: TablesDAfflictions = AFFLICTIONS_SRD): { desDeVieMoitie: boolean; reposLongSansSoin: boolean } {
  let desDeVieMoitie = false;
  let reposLongSansSoin = false;
  if (epuisement <= 0) return { desDeVieMoitie, reposLongSansSoin };
  for (const e of effets) {
    if (e.bearer !== porteur || e.affliction?.famille !== "contagion" || e.affliction.dormante) continue;
    const k = contagionDuSrd(e.affliction.cle, tables);
    if (k?.symptomes.desDeVieMoitie) desDeVieMoitie = true;
    if (k?.symptomes.reposLongSansSoin) reposLongSansSoin = true;
  }
  return { desDeVieMoitie, reposLongSansSoin };
}

/** Teinture pâle : les PV que les soins ne peuvent rendre tant que dure le poison (le plafond des soins est `pvMax - ceci`). */
export function pvNonSoignables(effets: readonly ActiveDurableEffect[], porteur: string): number {
  return effets.filter((e) => e.bearer === porteur).reduce((s, e) => s + (e.affliction?.degatsNonSoignables ?? 0), 0);
}

// --- l'arme enduite -------------------------------------------------------------

/**
 * Enduire une arme (une action Bonus) : l'effet est porté par qui la tient,
 * lié à l'objet (il tombe s'il quitte la main). Le poison basique enduit une
 * arme ou trois projectiles et dure 1 minute ; un poison par blessure, une
 * dose qui attend sa blessure.
 */
export function enduire(poison: Poison, x: Pose & { itemId: string; munitions: boolean }): { effet: ActiveDurableEffect; fait: string; types: FaitNarrable[] } | { refus: string } {
  if (poison.voie !== "blessure") return { refus: `${poison.nom} ne s'applique pas sur une arme : c'est un poison par ${poison.voie}.` };
  const doses = poison.basique && x.munitions ? poison.basique.munitions : 1;
  const minutes = poison.basique ? poison.basique.dureeMinutes : null;
  const e = effet(x, { id: `enduit-${poison.cle}`, label: `${poison.nom} (arme enduite)`, conditions: [], minutes, item: `item:${x.itemId}`, affliction: { cle: poison.cle, famille: "enduit", doses } });
  const types: FaitNarrable[] = [];
  const phrase = fait(types, { sorte: "enduit_une_arme", acteur: ref(x.porteur, x.qui), moyen: { cle: poison.cle, nom: poison.nom }, ...(x.munitions ? { mesures: { quantite: doses } } : {}) });
  return { effet: e, fait: phrase, types };
}

/**
 * Un coup porté avec une arme enduite : seul un coup qui touche et blesse
 * (dégâts perforants ou tranchants) expose la cible, et la dose part.
 * `poison` : celui auquel la cible est exposée ; `null` : rien.
 */
export function coupEnduit(
  effets: readonly ActiveDurableEffect[],
  coup: { porteur: string; itemId: string; touche: boolean; typesDeDegats: readonly string[] },
  tables: TablesDAfflictions = AFFLICTIONS_SRD,
): { poison: Poison | null; consequence: Consequence } {
  const c = consequenceVide();
  const e = effets.find((x) => x.bearer === coup.porteur && x.affliction?.famille === "enduit" && x.item === `item:${coup.itemId}`);
  if (!e || !coup.touche || !coup.typesDeDegats.some((t) => tables.enduire.typesDeDegats.includes(t))) return { poison: null, consequence: c };
  const poison = poisonDuSrd(e.affliction!.cle, tables);
  const doses = (e.affliction!.doses ?? 1) - 1;
  if (doses <= 0) c.retirer.push(e.instanceId);
  else c.remplacer.push({ ...e, affliction: { ...e.affliction!, doses } });
  return { poison, consequence: c };
}

// --- récolter ------------------------------------------------------------------

export type Recolte =
  | { kind: "impossible"; raison: string }
  | { kind: "dose"; poison: Poison; fait: string; types: FaitNarrable[] }
  | { kind: "rien"; fait: string; types: FaitNarrable[] }
  /** Raté de 5 ou plus : l'extracteur s'expose au poison de la créature (`exposerAuPoison`). */
  | { kind: "expose"; poison: Poison; fait: string; types: FaitNarrable[] };

/** Le poison qu'on peut tirer d'une créature (clé du SRD) ; `null` : aucun poison connu pour elle. */
export function poisonDeLaCreature(cleDeCreature: string | null, tables: TablesDAfflictions = AFFLICTIONS_SRD): Poison | null {
  const cle = cleDeCreature ? tables.recolte.creatures[cleDeCreature] : undefined;
  return cle ? poisonDuSrd(cle, tables) : null;
}

/** Ce qu'il faut avant le test : une créature venimeuse, morte ou Neutralisée, pas encore vidée, et le matériel d'empoisonneur. */
export function recoltePossible(p: { cleDeCreature: string | null; morte: boolean; neutralisee: boolean; dejaRecoltee: boolean; aLOutil: boolean }, tables: TablesDAfflictions = AFFLICTIONS_SRD): { poison: Poison } | { raison: string } {
  const poison = poisonDeLaCreature(p.cleDeCreature, tables);
  if (!poison) return { raison: "cette créature n'a pas de poison que l'on sache recueillir" };
  if (!p.morte && !p.neutralisee) return { raison: "la créature doit être morte ou neutralisée" };
  if (p.dejaRecoltee) return { raison: "on a déjà tiré de cette créature tout son poison" };
  if (!p.aLOutil) return { raison: "il faut un matériel d'empoisonneur" };
  return { poison };
}

/** Le test est fait (`total`, Intelligence (Nature) avec le matériel) : une dose, rien, ou l'exposition. */
export function recolterPoison(poison: Poison, total: number, qui: string, tables: TablesDAfflictions = AFFLICTIONS_SRD, porteur = ""): Recolte {
  const r = tables.recolte;
  const types: FaitNarrable[] = [];
  const dire = (sorte: FaitADire["sorte"], issue: "reussite" | "echec") => fait(types, { sorte, acteur: ref(porteur, qui), moyen: { cle: poison.cle, nom: poison.nom }, mesures: { total, dd: r.dd }, issue });
  if (total >= r.dd) return { kind: "dose", poison, fait: dire("recueille_du_poison", "reussite"), types };
  if (r.dd - total >= r.echecQuiExpose) return { kind: "expose", poison, fait: dire("se_pique_au_poison", "echec"), types };
  return { kind: "rien", fait: dire("manque_la_recolte", "echec"), types };
}

export function dureeDeRecolte(jets: Jets, tables: TablesDAfflictions = AFFLICTIONS_SRD): number {
  return dureeEnMinutes(tables.recolte.duree, jets);
}

// --- la peur et le grand stress ----------------------------------------------------

/**
 * La peur : l'état Effrayé (source : ce qui fait peur), un JS de Sagesse au DD
 * de la terreur, refait à la fin de chaque tour. `enPlus` : les effets que le
 * MJ ajoute (fuir en Pointe, attaques avec Avantage, une seule chose par tour).
 */
export function effrayer(p: Pose & { dd: number; enPlus?: readonly EffetDePeurEnPlus[]; nomDeLaSource: string }, jets: Jets, tables: TablesDAfflictions = AFFLICTIONS_SRD): Consequence {
  const c = consequenceVide();
  const carac = tables.peur.caracteristique;
  const total = jets.sauvegarde(carac, "normal");
  const jet = { acteur: ref(p.porteur, p.qui), cible: ref("", p.nomDeLaSource), sauvegarde: caracFr[carac], mesures: { total, dd: p.dd } };
  if (reussitDe(total, p.dd)) return avecFait({ sorte: "garde_son_sang_froid", ...jet, issue: "reussite" });
  const enPlus = new Set(p.enPlus ?? []);
  const e = effet(p, { id: "peur", label: `Peur : ${p.nomDeLaSource}`, conditions: ["frightened"], minutes: null, repeatSave: { ability: carac, dc: p.dd }, affliction: { cle: "peur", famille: "peur" } });
  c.poser.push({
    ...e,
    ...(enPlus.has("une_chose_par_tour") ? { restrictions: ["one_thing_per_turn"] } : {}),
    ...(enPlus.has("attaques_avantage") ? { rolls: { attacks_against: [{ roll: "advantage", range: "any" }] } } : {}),
    ...(enPlus.has("fuir") ? { conduct: { order: "flee" } } : {}),
  });
  dit(c, { sorte: "saisi_d_effroi", ...jet, issue: "echec" });
  return c;
}

/** Le grand stress : des dégâts psychiques, un JS (Sagesse d'ordinaire) ; réussi, rien ou la moitié, au choix du MJ. */
export function grandStress(p: Pose & { dd: number; degats: { nombre: number; faces: number; type: string }; caracteristique?: Carac; moitieSiReussi?: boolean; nomDeLaSource: string }, jets: Jets, tables: TablesDAfflictions = AFFLICTIONS_SRD): Consequence {
  const c = consequenceVide();
  const carac = p.caracteristique ?? tables.tension.caracteristique;
  const total = jets.sauvegarde(carac, "normal");
  const montant = lancer(p.degats, jets);
  const subi = reussitDe(total, p.dd) ? (p.moitieSiReussi ? Math.floor(montant / 2) : 0) : montant;
  if (subi > 0) c.degats.push({ porteur: p.porteur, montant: subi, type: p.degats.type });
  dit(c, {
    sorte: "assaut_sur_l_esprit",
    acteur: ref(p.porteur, p.qui),
    cible: ref("", p.nomDeLaSource),
    sauvegarde: caracFr[carac],
    mesures: { total, dd: p.dd, ...(subi > 0 ? { degats: subi } : {}) },
    issue: reussitDe(total, p.dd) ? "reussite" : "echec",
  });
  return c;
}

export type EffetProlonge = { kind: "court"; etat: string } | { kind: "long"; caracteristique: Carac } | { kind: "indefini"; caracteristique: Carac };

/**
 * Les effets prolongés du grand stress : à court terme, un état 1d10 minutes ;
 * à long terme, le Désavantage aux tests d'une caractéristique 1d10 × 10 heures ;
 * à durée illimitée, le même jusqu'à Restauration suprême.
 */
export function effetProlonge(p: Pose & { effet: EffetProlonge }, jets: Jets, tables: TablesDAfflictions = AFFLICTIONS_SRD): Consequence {
  const pr = tables.tension.prolonges;
  const c = consequenceVide();
  const f = p.effet;
  if (f.kind === "court") {
    if (!(pr.court.etats ?? []).includes(f.etat)) return avecFait({ sorte: "effet_court_refuse" });
    const minutes = dureeEnMinutes(pr.court.duree!, jets);
    c.poser.push(effet(p, { id: "tension-court", label: `Choc : ${etatsEnMots([f.etat])}`, conditions: [f.etat], minutes, affliction: { cle: "tension-court", famille: "tension" } }));
    dit(c, { sorte: "ebranle", acteur: ref(p.porteur, p.qui), texte: etatsEnMots([f.etat]), mesures: { minutes } });
    return c;
  }
  const minutes = f.kind === "long" ? dureeEnMinutes(pr.long.duree!, jets) : null;
  const mod: Modifier = { target: `check.${f.caracteristique}`, op: "disadvantage", source: `affliction:tension-${f.kind}`, label: "Grand stress", layer: 7 };
  c.poser.push(effet(p, { id: `tension-${f.kind}`, label: `Séquelle : tests de ${caracFr[f.caracteristique]}`, conditions: [], minutes, modifiers: [mod], affliction: { cle: `tension-${f.kind}`, famille: "tension" } }));
  dit(c, { sorte: "garde_une_sequelle", acteur: ref(p.porteur, p.qui), moyen: { cle: f.caracteristique, nom: caracFr[f.caracteristique] }, ...(minutes !== null ? { mesures: { heures: minutes / 60 } } : {}) });
  return c;
}

// --- ce que voit le navigateur (règle 5) --------------------------------------------

// --- ce que lit la base : le secret du MJ à part (choix A, 14 décembre) ------

/** La clé que porte, en base, un mal pris à son insu. */
export const CLE_DU_MAL = "mal";

/** L'affliction telle que la ligne d'effet la garde : déguisée si le porteur l'ignore. */
export function afflictionEnBase(a: EtatDAffliction): EtatDAffliction {
  return a.ignore ? { cle: CLE_DU_MAL, famille: a.famille, ignore: true, ...(a.dormante ? { dormante: true } : {}), ...(a.reposEnAttente?.length ? { reposEnAttente: a.reposEnAttente } : {}) } : a;
}

/** La personne qui joue a fini un Repos long sans pouvoir lire ce mal caché : la minute est notée sur le déguisement. */
export function noterUnReposEnAttente(e: ActiveDurableEffect, fin: number): ActiveDurableEffect {
  if (!e.affliction) return e;
  return { ...e, affliction: { ...e.affliction, reposEnAttente: [...(e.affliction.reposEnAttente ?? []), fin] } };
}

function sansReposEnAttente(e: ActiveDurableEffect): ActiveDurableEffect {
  if (!e.affliction?.reposEnAttente) return e;
  const reste: EtatDAffliction = { ...e.affliction };
  delete reste.reposEnAttente;
  return { ...e, affliction: reste };
}

/** Deux conséquences jouées l'une après l'autre, relues comme une seule par rapport aux effets d'avant la première. */
function enchainer(a: Consequence, b: Consequence): Consequence {
  const poses = new Set(a.poser.map((e) => e.instanceId));
  const parB = (e: ActiveDurableEffect) => b.remplacer.find((r) => r.instanceId === e.instanceId) ?? e;
  return {
    degats: [...a.degats, ...b.degats],
    epuisement: [...a.epuisement, ...b.epuisement],
    poser: [...a.poser.filter((e) => !b.retirer.includes(e.instanceId)).map(parB), ...b.poser],
    remplacer: [...a.remplacer.filter((e) => !b.retirer.includes(e.instanceId) && !b.remplacer.some((r) => r.instanceId === e.instanceId)), ...b.remplacer.filter((e) => !poses.has(e.instanceId))],
    retirer: [...a.retirer, ...b.retirer.filter((id) => !poses.has(id))],
    faits: [...a.faits, ...b.faits],
    types: [...a.types, ...b.types],
  };
}

/**
 * Rejoue, du plus ancien au plus récent, les Repos longs notés sur les maux
 * cachés de ce porteur (lus avec leur secret, donc par le MJ), puis efface
 * la note : chaque effet qui en portait une est réécrit sans elle.
 */
export function rejouerLesReposEnAttente(effets: readonly ActiveDurableEffect[], porteur: string, jets: Jets, ctx: ContexteDAvance): Consequence {
  const notes = effets.filter((e) => e.bearer === porteur && e.affliction?.reposEnAttente?.length && !estDeguise(e.affliction));
  const fins = [...new Set(notes.flatMap((e) => e.affliction!.reposEnAttente!))].sort((x, y) => x - y);
  if (fins.length === 0) return consequenceVide();
  const notees = new Set(notes.map((e) => e.instanceId));
  let courants = effets.map((e) => (notees.has(e.instanceId) ? sansReposEnAttente(e) : e));
  let c = consequenceVide();
  for (const fin of fins) {
    const enChemin = c;
    const r = avancerLesAfflictions(courants, { kind: "repos_long", porteur, fin }, jets, {
      ...ctx,
      epuisement: (q) => ctx.epuisement(q) + enChemin.epuisement.filter((x) => x.porteur === q).reduce((s, x) => s + x.niveaux, 0),
    });
    c = enchainer(c, r);
    courants = [...courants.filter((e) => !r.retirer.includes(e.instanceId)).map((e) => r.remplacer.find((x) => x.instanceId === e.instanceId) ?? e), ...r.poser];
  }
  const aEffacer = courants.filter((e) => notees.has(e.instanceId) && !c.remplacer.some((r) => r.instanceId === e.instanceId));
  return { ...c, remplacer: [...c.remplacer, ...aEffacer] };
}

/** Le moment du jeu, après les Repos longs notés que ce porteur attendait : ce que lit chaque geste du MJ. */
export function avancerApresLesReposEnAttente(effets: readonly ActiveDurableEffect[], moment: MomentDAffliction, porteur: string, jets: Jets, ctx: ContexteDAvance): Consequence {
  const r = rejouerLesReposEnAttente(effets, porteur, jets, ctx);
  if (r.faits.length === 0 && r.remplacer.length === 0 && r.poser.length === 0 && r.retirer.length === 0) return avancerLesAfflictions(effets, moment, jets, ctx);
  const apres = [...effets.filter((e) => !r.retirer.includes(e.instanceId)).map((e) => r.remplacer.find((x) => x.instanceId === e.instanceId) ?? e), ...r.poser];
  const suite = avancerLesAfflictions(apres, moment, jets, {
    ...ctx,
    epuisement: (q) => ctx.epuisement(q) + r.epuisement.filter((x) => x.porteur === q).reduce((s, x) => s + x.niveaux, 0),
  });
  return enchainer(r, suite);
}

/** Le mal déguisé : la ligne d'effet le porte, lisible par la personne qui joue. */
export function estDeguise(a: EtatDAffliction | undefined): boolean {
  return a?.ignore === true && a.cle === CLE_DU_MAL;
}

/**
 * Ce qu'on écrit d'un effet : un mal ignoré ne garde, dans sa ligne, que
 * « mal », sa famille et s'il dort encore (la vue de la personne en a besoin) ;
 * son vrai état part dans le secret, que seul le MJ lit.
 */
export function deguiser(e: ActiveDurableEffect, tables: TablesDAfflictions = AFFLICTIONS_SRD): { effet: ActiveDurableEffect; secret: { label: string; affliction: EtatDAffliction } | null } {
  const a = e.affliction;
  if (!a?.ignore || estDeguise(a)) return { effet: e, secret: null };
  const vu = afflictionEnBase(a);
  const base = a.cle.replace(/-crise$/, "");
  const nom = poisonDuSrd(base, tables)?.nom ?? contagionDuSrd(base, tables)?.nom ?? a.cle;
  return { effet: { ...e, affliction: vu }, secret: { label: nom, affliction: a } };
}

/** Rejoint le secret lu (par le MJ) à l'effet déguisé ; une donnée illisible laisse le déguisement. */
export function devoiler(e: ActiveDurableEffect, secret: unknown): ActiveDurableEffect {
  const lu = zEtatDAffliction.safeParse(secret);
  // Les Repos longs notés par la personne qui joue vivent sur le déguisement : ils passent au mal dévoilé.
  const notes = e.affliction?.reposEnAttente;
  return lu.success ? { ...e, affliction: { ...lu.data, ...(notes?.length ? { reposEnAttente: notes } : {}) } } : e;
}

/**
 * Un effet tel qu'il peut partir vers le joueur qui porte l'affliction : un mal
 * qu'il ignore et qui dort encore n'existe pas pour lui (`null`) ; un mal qu'il
 * ignore mais qui agit montre ses états, sans son nom ni son état propre.
 */
export function afflictionPourLeJoueur(e: ActiveDurableEffect): ActiveDurableEffect | null {
  const a = e.affliction;
  if (!a) return e;
  if (a.dormante && (a.ignore || a.famille === "contagion" || a.famille === "dependance")) return null;
  if (!a.ignore) return e;
  const reste: ActiveDurableEffect = { ...e, label: MAL_INCONNU, effectId: "mal", activationId: "affliction:mal", source: e.bearer };
  delete reste.affliction;
  delete reste.ruleKey;
  return reste;
}

/** Les effets d'une fiche tels qu'ils partent au navigateur de qui la joue. */
export function effetsPourLeJoueur(effets: readonly ActiveDurableEffect[]): ActiveDurableEffect[] {
  return effets.flatMap((e) => {
    const v = afflictionPourLeJoueur(e);
    return v ? [v] : [];
  });
}

// --- le sac et la phrase (le solo) -----------------------------------------------

/** Les doses de poison du sac : un objet qui renvoie à un poison du SRD par sa clé de règle. */
export function poisonsDuSac<T extends { id: string; qty: number }>(items: readonly (T & ({ ref: { kind: string; key?: string } } | { label: string }))[], tables: TablesDAfflictions = AFFLICTIONS_SRD): { item: T; poison: Poison }[] {
  return items.flatMap((i) => {
    if (!("ref" in i) || i.ref.kind !== "rule" || !i.ref.key || i.qty <= 0) return [];
    const poison = poisonDuSrd(i.ref.key, tables);
    return poison ? [{ item: i as T, poison }] : [];
  });
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Parmi des candidats, celui que la phrase nomme (son nom, sinon un mot de plus de 3 lettres) ; à défaut, le seul. */
export function nommeDansLaPhrase<T>(candidats: readonly T[], nom: (c: T) => string, texte: string): T | null {
  const t = sansAccents(texte);
  const entier = candidats.find((c) => t.includes(sansAccents(nom(c))));
  if (entier) return entier;
  const parMot = candidats.filter((c) => sansAccents(nom(c)).split(/[^a-z]+/).some((m) => m.length > 3 && t.includes(m)));
  if (parMot.length === 1) return parMot[0]!;
  return candidats.length === 1 ? candidats[0]! : null;
}

/** La phrase vise-t-elle des projectiles (flèches, carreaux, billes) plutôt que l'arme ? */
export function viseDesProjectiles(texte: string): boolean {
  return /fleche|carreau|bille|projectile|munition|aiguille/.test(sansAccents(texte));
}
