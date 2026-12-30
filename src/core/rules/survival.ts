import { fait, ref, type FaitNarrable, type Ref } from "../plume/fait";
import { z } from "zod";
import type { PriceListGroup } from "../schemas/blocks/priceList";
import { aLaCapacite, type WorldCapabilities } from "./capacitesDeMonde";

/**
 * V3.2-106 — La faim et la soif, d'après le SRD 5.2.1 (vérifié) :
 *
 * - *Déshydratation* : 4 litres d'eau par jour (taille M) ; moins de la
 *   moitié, 1 niveau d'Épuisement à la fin de la journée, qui ne se dissipe
 *   pas tant que la créature n'a pas bu son quota d'un jour.
 * - *Malnutrition* : 0,5 kg de nourriture par jour ; moins de la moitié,
 *   sauvegarde de Constitution DD 10 ou 1 niveau d'Épuisement ; rien pendant
 *   5 jours, 1 niveau d'office, puis 1 de plus chaque jour.
 *
 * Ce module ne stocke aucune jauge (règle 16) : il garde les faits (ce qui a
 * été mangé et bu depuis minuit) et l'état propre de la règle (les jours à
 * jeun d'affilée, la soif qui empêche le repos de retirer son épuisement),
 * comme les jets contre la mort. Les mots de la fiche se recalculent à chaque
 * lecture (`jaugesDeSurvie`). Le dé de la sauvegarde est lancé par
 * l'appelant, côté serveur (règle 8) : le noyau ne reçoit que le total.
 *
 * Les portions (un repas, une boisson, l'outre) sont des choix de l'auteur,
 * réglables ici : le SRD ne parle qu'en litres et en kilos par jour.
 */

export const EAU_QUOTA_L = 4;
export const NOURRITURE_QUOTA_KG = 0.5;
/** La sauvegarde de la malnutrition. */
export const DD_MALNUTRITION = 10;
/** Jours sans rien manger avant l'Épuisement d'office. */
export const JOURS_DE_JEUNE = 5;

/** Ce que vaut chaque geste. Un repas, la moitié d'une journée ; une ration, une journée ; l'outre (4 pintes du SRD), environ 2 litres. */
export const PORTIONS = {
  repas: 0.25,
  ration: 0.5,
  boisson: 1,
  outre: 2,
} as const;

/** Au-delà, un saut de temps n'applique plus chaque journée : le personnage est mort bien avant (Épuisement 6). */
const JOURS_MAX_PAR_BILAN = 30;
/** Ce que la journée peut compter, pour qu'un texte répété n'empile pas des tonneaux. */
const APPORT_MAX = 20;

export interface SurvieEtat {
  /** Le jour du monde que les compteurs `eauL` et `nourritureKg` décrivent. */
  jour: number;
  eauL: number;
  nourritureKg: number;
  /** Jours finis sans rien manger, d'affilée. */
  joursSansManger: number;
  /** Une journée sous la moitié de l'eau, pas encore compensée par un quota bu : le repos long ne retire pas l'Épuisement. */
  soifEnCours: boolean;
}

export const zSurvieEtat = z.object({
  jour: z.number().int().min(0),
  eauL: z.number().min(0).max(APPORT_MAX),
  nourritureKg: z.number().min(0).max(APPORT_MAX),
  joursSansManger: z.number().int().min(0).max(10_000),
  soifEnCours: z.boolean(),
});

export interface Apport {
  eauL: number;
  nourritureKg: number;
}

/** L'état d'une partie qui commence, ou d'un réglage qu'on allume : la journée en cours est réputée nourrie et abreuvée. */
export function survieDuJour(jour: number): SurvieEtat {
  return { jour, eauL: EAU_QUOTA_L, nourritureKg: NOURRITURE_QUOTA_KG, joursSansManger: 0, soifEnCours: false };
}

/** Ajoute un repas ou une boisson à la journée. Boire son quota d'un jour dissipe la soif en cours. */
export function consommer(etat: SurvieEtat, apport: Partial<Apport>): SurvieEtat {
  const eauL = Math.min(APPORT_MAX, etat.eauL + (apport.eauL ?? 0));
  const nourritureKg = Math.min(APPORT_MAX, etat.nourritureKg + (apport.nourritureKg ?? 0));
  return { ...etat, eauL, nourritureKg, soifEnCours: etat.soifEnCours && eauL < EAU_QUOTA_L };
}

/** Le repos long retire un niveau d'Épuisement, sauf tant que la soif n'est pas compensée (SRD, Déshydratation). */
export function reposRetireEpuisement(etat: SurvieEtat): boolean {
  return !etat.soifEnCours;
}

/**
 * Applique les règles à chaque journée finie entre `etat.jour` et
 * `jourCourant` (exclu). `jetCon` lance la sauvegarde de Constitution et rend
 * son total ; il n'est appelé que quand la règle demande un jet.
 */
export function finirLesJournees(etat: SurvieEtat, jourCourant: number, jetCon: () => number, capacites?: WorldCapabilities, /** V4-303 : les faits typés s'y rangent. */ types: FaitNarrable[] = []): { etat: SurvieEtat; epuisement: number; faits: string[] } {
  if (jourCourant <= etat.jour) return { etat, epuisement: 0, faits: [] };
  // V4-172 (Autosubsistance) : les journées passent, sans Épuisement ni soif qui dure.
  if (aLaCapacite(capacites, "sustenance.none")) {
    return { etat: { jour: jourCourant, eauL: 0, nourritureKg: 0, joursSansManger: 0, soifEnCours: false }, epuisement: 0, faits: [] };
  }
  let courant = etat;
  let epuisement = 0;
  const faits: string[] = [];
  const debut = Math.max(etat.jour, jourCourant - JOURS_MAX_PAR_BILAN);
  if (debut > etat.jour) courant = { ...courant, jour: debut };
  for (let jour = debut; jour < jourCourant; jour++) {
    let soifEnCours = courant.soifEnCours;
    if (courant.eauL < EAU_QUOTA_L / 2) {
      epuisement++;
      soifEnCours = true;
      faits.push(fait(types, { sorte: "soif_du_jour", mesures: { jour, sur: EAU_QUOTA_L / 2, epuisement: 1 } }));
    }
    const joursSansManger = courant.nourritureKg > 0 ? 0 : courant.joursSansManger + 1;
    if (joursSansManger >= JOURS_DE_JEUNE) {
      epuisement++;
      faits.push(fait(types, { sorte: "jeune", mesures: { jour, jours: joursSansManger, epuisement: 1 } }));
    } else if (courant.nourritureKg < NOURRITURE_QUOTA_KG / 2) {
      const total = jetCon();
      const reussi = total >= DD_MALNUTRITION;
      if (!reussi) epuisement++;
      const issue = reussi ? { issue: "reussite" as const } : { issue: "echec" as const };
      faits.push(fait(types, { sorte: "faim_du_jour", sauvegarde: "Constitution", mesures: { jour, total, dd: DD_MALNUTRITION, ...(reussi ? {} : { epuisement: 1 }) }, ...issue }));
    }
    courant = { jour: jour + 1, eauL: 0, nourritureKg: 0, joursSansManger, soifEnCours };
  }
  return { etat: courant, epuisement, faits };
}

/** Au repos long : une ration et l'outre, si le personnage en porte et seulement pour ce qui manque au quota du jour. */
export function apportDuRepos(etat: SurvieEtat, porte: { ration: boolean; outre: boolean }): Apport {
  return {
    nourritureKg: porte.ration && etat.nourritureKg < NOURRITURE_QUOTA_KG ? PORTIONS.ration : 0,
    eauL: porte.outre && etat.eauL < EAU_QUOTA_L ? PORTIONS.outre : 0,
  };
}

/** Un objet du sac qui nourrit (une ration) ou abreuve (une outre, une gourde), d'après sa clé de règle ou son libellé. */
export function sorteDeVivre(nom: string): "ration" | "outre" | null {
  const n = nom.toLowerCase();
  if (/ration/.test(n)) return "ration";
  if (/waterskin|outre|gourde/.test(n)) return "outre";
  return null;
}

// Un verbe conjugué au présent, à la personne de qui joue ; « bois » seulement s'il n'est pas un nom (« du bois », « le bois »).
const MANGER = /\b(?:mange[sz]?|mangeons|mangez|dîne|dine|déjeune|dejeune|soupe|grignote|avale|dévore|devore|repas|petit[- ]d[ée]jeuner)\b/i;
const RATION = /\bration/i;
const BOIRE = /\b(?:je|tu|on|il|elle|iel)\s+(?:\w+\s+)?bois\b|\bbu(?:vons|vez)\b|\bboire\b|\bbuvant\b|\bme désaltère\b|\bétanche\b/i;

/** Ce que le joueur dit manger ou boire dans son tour, ou `null` s'il n'en dit rien. */
export function apportsDuTexte(phrase: string): Apport | null {
  // V4-77 : entre parenthèses, les signes d'une plante (« la tige se mange ») ne sont pas un repas.
  const texte = phrase.replace(/\([^)]*\)/g, " ");
  const mange = MANGER.test(texte) || (RATION.test(texte) && /\b(?:mange|entame|ouvre|prends?)\b/i.test(texte));
  const boit = BOIRE.test(texte);
  if (!mange && !boit) return null;
  return {
    nourritureKg: mange ? (RATION.test(texte) ? PORTIONS.ration : PORTIONS.repas) : 0,
    eauL: boit ? PORTIONS.boisson : 0,
  };
}

/** Un achat à la carte d'un lieu (V3.2-9) : un plat nourrit, une boisson abreuve, une chambre ni l'un ni l'autre. */
export function apportDeLAchat(rubrique: PriceListGroup | null): Apport | null {
  if (rubrique === "starters" || rubrique === "mains" || rubrique === "desserts") return { nourritureKg: PORTIONS.repas, eauL: 0 };
  if (rubrique === "drinks") return { nourritureKg: 0, eauL: PORTIONS.boisson };
  return null;
}

export type JaugeFaim = "apaisee" | "presente" | "pressante";
export type JaugeSoif = "etanchee" | "presente" | "pressante";

/**
 * Les deux jauges, en mots (« Faim : apaisée, présente, pressante »). Le
 * matin, une journée commencée à vide n'inquiète pas encore ; l'après-midi,
 * moins de la moitié du quota se fait sentir ; une veille à jeun ou une soif
 * non compensée pressent. Recalculées, jamais stockées (règle 16).
 */
export function jaugesDeSurvie(etat: SurvieEtat, heure: number): { faim: JaugeFaim; soif: JaugeSoif } {
  const apresMidi = heure >= 12;
  const faim: JaugeFaim =
    etat.nourritureKg >= NOURRITURE_QUOTA_KG / 2 ? "apaisee" : etat.joursSansManger > 0 ? "pressante" : apresMidi ? "presente" : "apaisee";
  const soif: JaugeSoif = etat.eauL >= EAU_QUOTA_L / 2 ? "etanchee" : etat.soifEnCours ? "pressante" : apresMidi ? "presente" : "etanchee";
  return { faim, soif };
}

/** Les mots des jauges, accordés à la faim et à la soif (jamais à la personne) : la fiche et la narration disent les mêmes. */
export const MOTS_FAIM: Record<JaugeFaim, string> = { apaisee: "apaisée", presente: "présente", pressante: "pressante" };
export const MOTS_SOIF: Record<JaugeSoif, string> = { etanchee: "étanchée", presente: "présente", pressante: "pressante" };

/** Les deux jauges en une phrase, pour la fiche et pour la narration : « faim présente, soif étanchée ». */
export function phraseSurvie(jauges: { faim: JaugeFaim; soif: JaugeSoif }): string {
  return `faim ${MOTS_FAIM[jauges.faim]}, soif ${MOTS_SOIF[jauges.soif]}`;
}

/**
 * V4-110 (E12) — l'eau et la chute, lues avec les capacités de monde. Les
 * chiffres sont ceux du SRD 5.2.1 (« Suffocation », « Falling ») ; V4-92 les
 * fera déclencher par le terrain et la météo et les reportera dans les données ;
 * la phrase du joueur les déclenche déjà (`consequencesDuMilieu`). Les dés
 * restent au serveur (règle 8) : on ne rend que leur nombre.
 */

/** Ce que l'eau demande à une créature : rien, nager (en surface), ou retenir son souffle (sous l'eau). */
export type MilieuAquatique = "rien" | "nage" | "souffle";

export function milieuAquatique(p: { sousLEau: boolean; capacites?: WorldCapabilities }): MilieuAquatique {
  if (p.sousLEau) return aLaCapacite(p.capacites, "breathe.water") ? "rien" : "souffle";
  return aLaCapacite(p.capacites, "walk.water") ? "rien" : "nage";
}

/** Retenir son souffle : 1 + modificateur de Constitution minutes, 30 secondes au moins (SRD 5.2.1, Suffocation). */
export function souffleEnMinutes(modCon: number): number {
  return Math.max(0.5, 1 + modCon);
}

/** Une chute : 1d6 contondants par 3 mètres, 20d6 au plus, à terre à l'arrivée ; tomber lentement n'en laisse rien. */
export const METRES_PAR_DE_DE_CHUTE = 3;
export const DES_DE_CHUTE_MAX = 20;

export function degatsDeChute(p: { metres: number; capacites?: WorldCapabilities }): { des: number; aTerre: boolean; lente: boolean } {
  if (aLaCapacite(p.capacites, "fall.slow")) return { des: 0, aTerre: false, lente: true };
  const des = Math.min(DES_DE_CHUTE_MAX, Math.floor(Math.max(0, p.metres) / METRES_PAR_DE_DE_CHUTE));
  return { des, aTerre: des > 0, lente: false };
}

/**
 * V4-110 — la phrase du joueur dit une chute : sauter ou se laisser tomber
 * d'une hauteur qu'elle chiffre (« je saute du toit, 6 m »). Sans hauteur
 * écrite, ou pour un saut par-dessus quelque chose, rien : le moteur n'invente
 * pas la hauteur (V4-92 la lira dans le terrain).
 */
const MOTS_DE_CHUTE = /\b(me laisse tomber|se laisse tomber|tombe|chute|dégringole)\b/i;
const MOTS_DE_SAUT = /\b(saute|sauter|bondis|bondit|me jette|se jette)\b/i;
const VERS_LE_BAS = /\b(du |de la |des |depuis|dans le vide|en bas|par la fenêtre|plus bas)/i;
const HAUTEUR = /(\d+(?:[.,]\d+)?)\s*(?:m|mètres?|metres?)\b/i;

export function chuteDemandee(texte: string): number | null {
  if (/par-dessus|par dessus/i.test(texte)) return null;
  const tombe = MOTS_DE_CHUTE.test(texte) || (MOTS_DE_SAUT.test(texte) && VERS_LE_BAS.test(texte));
  if (!tombe) return null;
  const h = HAUTEUR.exec(texte);
  if (!h?.[1]) return null;
  const metres = Number(h[1].replace(",", "."));
  return Number.isFinite(metres) && metres > 0 ? metres : null;
}

/** V4-110 — la phrase met le personnage sous l'eau : plonger, nager sous l'eau, retenir son souffle. */
export function sousLEauDemande(texte: string): boolean {
  return /\b(plonge|plonger|plongeant)\b|sous l['’]eau|sous la surface|en apnée|retiens? (mon|son) souffle/i.test(texte);
}

/**
 * V4-110 — ce que la phrase du joueur fait arriver au personnage dans le
 * milieu : une chute chiffrée (les dés au serveur, par `lancerD6`). La
 * plongée et le souffle se suivent d'un tour à l'autre (`souffleSousLEau`).
 */
export function consequencesDuMilieu(p: {
  texte: string;
  nom: string;
  capacites?: WorldCapabilities;
  modCon: number;
  enCombat: boolean;
  lancerD6: (nombre: number) => number;
  /** V4-303 : qui tombe ; les faits typés se rangent dans `types`. */
  acteur?: Ref;
  types?: FaitNarrable[];
  /** V4-172 (Chute ralentie) : en combat, la Réaction du personnage est-elle encore libre ? Absent : oui (hors combat). */
  reactionLibre?: boolean;
}): { degats: number | null; aTerre: boolean; faits: string[]; reactionPrise: boolean } {
  const faits: string[] = [];
  let degats: number | null = null;
  let aTerre = false;
  let reactionPrise = false;
  const metres = chuteDemandee(p.texte);
  const types = p.types ?? [];
  const acteur = p.acteur ?? ref("", p.nom);
  if (metres !== null) {
    const chute = degatsDeChute({ metres, capacites: p.capacites });
    if (chute.lente) faits.push(fait(types, { sorte: "chute_lente", acteur, mesures: { metres } }));
    else if (chute.des > 0) {
      const lances = p.lancerD6(chute.des);
      // V4-172 (Chute ralentie) : la Réaction du moine retire 5 × son niveau de Moine aux dégâts.
      // En combat, seulement si sa Réaction est libre ; l'appelant la date (`reactionPrise`).
      const amorti = p.reactionLibre === false ? 0 : Math.min(lances, p.capacites?.["fall.reduce"] ?? 0);
      reactionPrise = amorti > 0 && p.enCombat;
      degats = lances - amorti;
      aTerre = p.enCombat && degats > 0;
      faits.push(
        fait(types, {
          sorte: "chute",
          acteur,
          mesures: { metres, degats },
          chiffres: `${chute.des}d6 = ${lances}${amorti > 0 ? `, ${amorti} amortis par Chute ralentie (Réaction)` : ""}`,
          ...(aTerre || amorti === 0 ? { circonstances: ["a_terre" as const] } : {}),
        })
      );
    }
  }
  return { degats, aTerre, faits, reactionPrise };
}

/** V4-110 — remonter à la surface : la phrase le dit. */
export function remonteeDemandee(texte: string): boolean {
  return /\b(remonte|remonter|émerge|émerger)\b|refais? surface|à la surface|sors de l['’]eau|sortir de l['’]eau|reprends? (mon |son )?souffle/i.test(texte);
}

/** Ce que la scène garde d'un personnage sous l'eau : le souffle dépensé (minutes) et l'Épuisement que la suffocation lui a donné. */
export interface SousLEau {
  minutes: number;
  epuisement: number;
}

/** Un tour de combat dure 6 secondes. */
export const MINUTES_PAR_TOUR = 0.1;

/**
 * V4-110 — le souffle sous l'eau, d'un tour à l'autre (SRD 5.2.1,
 * « Suffocation ») : on retient son souffle 1 + Constitution minutes ; à bout
 * de souffle, un niveau d'Épuisement à la fin de chacun de ses tours (6
 * secondes) ; on retire tous ces niveaux quand on respire de nouveau. Qui
 * respire sous l'eau (`breathe.water`) n'est jamais suivi.
 * `minutes` : le temps que ce tour a duré (un tour de combat : 0,1).
 */
export function souffleSousLEau(p: {
  etat: SousLEau | null;
  texte: string;
  nom: string;
  capacites?: WorldCapabilities;
  modCon: number;
  minutes: number;
}): { etat: SousLEau | null; gagne: number; retire: number; faits: string[] } {
  const plonge = sousLEauDemande(p.texte) && !remonteeDemandee(p.texte);
  if (p.etat && remonteeDemandee(p.texte)) {
    const retire = p.etat.epuisement;
    const fait = retire > 0 ? `${p.nom} refait surface et respire : ${retire} niveau${retire > 1 ? "x" : ""} d'Épuisement de la suffocation s'effacent.` : `${p.nom} refait surface et respire.`;
    return { etat: null, gagne: 0, retire, faits: [fait] };
  }
  if (!p.etat && !plonge) return { etat: null, gagne: 0, retire: 0, faits: [] };
  if (aLaCapacite(p.capacites, "breathe.water")) {
    return { etat: null, gagne: 0, retire: p.etat?.epuisement ?? 0, faits: plonge && !p.etat ? [`${p.nom} respire sous l'eau.`] : [] };
  }
  const souffle = souffleEnMinutes(p.modCon);
  const minutes = (p.etat?.minutes ?? 0) + Math.max(0, p.minutes);
  const epuisement = minutes > souffle + 1e-9 ? Math.min(6, Math.ceil((minutes - souffle) / MINUTES_PAR_TOUR - 1e-9)) : 0;
  const gagne = Math.max(0, epuisement - (p.etat?.epuisement ?? 0));
  const reste = souffle - minutes;
  const duree = (m: number) => (m < 1 ? `${Math.round(m * 60)} secondes` : `${Math.round(m * 10) / 10} minute${m >= 2 ? "s" : ""}`);
  const faits =
    gagne > 0
      ? [`${p.nom} suffoque sous l'eau : +${gagne} niveau${gagne > 1 ? "x" : ""} d'Épuisement (${epuisement} en tout tant qu'il ne remonte pas).`]
      : epuisement > 0
        ? []
        : [`${p.nom} retient son souffle sous l'eau : encore ${duree(Math.max(0, reste))} avant de suffoquer.`];
  return { etat: { minutes, epuisement }, gagne, retire: 0, faits };
}
