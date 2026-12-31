import { z } from "zod";
import { fait, ref, type FaitNarrable, type Ref } from "../plume/fait";
import donnees from "../../../data/srd/milieu-2024.json";
import { normalizeForMatching } from "../linker/normalize";
import { PRECIPITATIONS, WINDS, type Precipitation, type Wind } from "../weather/weather";
import type { Exposure } from "../weather/perceived";
import { TAILLES, type Taille } from "./tailles";
import { sorteDeVivre } from "./survival";
import { etapeDuTroncon } from "../voyage/etapes";
import type { TronconDeVoyage } from "../voyage/etat";

/**
 * V4-92 — Les dangers du milieu (SRD 5.2.1, « Effets environnementaux ») :
 * froid et chaleur extrêmes, eau glacée, profondeurs, haute altitude,
 * verglas, glace fine, vent fort, fortes précipitations. La chute, le
 * souffle et l'eau sont dans `survival.ts` (V4-110) ; « en feu » dans
 * `objetsJetes.ts` (V4-132).
 *
 * Les seuils se lisent dans la météo calculée (`src/core/weather`) et dans
 * le lieu, jamais dans une réponse de l'IA (règle 8). Les chiffres viennent
 * de `data/srd/milieu-2024.json`. Les dés sont lancés par l'appelant, côté
 * serveur : le noyau ne reçoit que des totaux.
 *
 * Module PUR : un import de données, aucune lecture réseau.
 */

const zDanger = z.object({ dd: z.number().int().min(1).max(30) });
const zRegles = z.object({
  froidExtreme: zDanger.extend({ seuilC: z.number(), resistance: z.string().min(1) }),
  chaleurExtreme: z.object({
    seuilC: z.number(),
    ddPremiereHeure: z.number().int().min(1),
    ddParHeureDePlus: z.number().int().min(0),
    resistance: z.string().min(1),
    armuresAuDesavantage: z.array(z.enum(["light", "medium", "heavy"])),
  }),
  eauGlacee: zDanger.extend({ minutesParPointDeConstitution: z.number().positive(), resistance: z.string().min(1) }),
  profondeurs: zDanger.extend({ metres: z.number().positive() }),
  hauteAltitude: z.object({ metres: z.number().positive(), facteurDeMarche: z.number().min(1), joursPourSAcclimater: z.number().int().positive(), metresSansAcclimatation: z.number().positive() }),
  verglas: zDanger,
  glaceFine: z.object({ des: z.number().int().positive(), faces: z.number().int().positive(), kgParPoint: z.number().positive(), carreM: z.number().positive() }),
  protections: z.object({ sacDeCouchage: z.string().min(1), couverture: z.string().min(1) }),
  choixDeLAuteur: z.object({
    eauGlaceeSousC: z.number(),
    ventsForts: z.array(z.enum(WINDS)).min(1),
    fortesPrecipitations: z.array(z.enum(PRECIPITATIONS)).min(1),
    verglasSousC: z.number(),
    verglasApres: z.array(z.enum(PRECIPITATIONS)),
    motsDuVerglas: z.array(z.string().min(1)),
    motsDeLEauProfonde: z.array(z.string().min(1)),
    motsDeLaGlaceFine: z.array(z.string().min(1)),
    biomesDeSable: z.array(z.string().min(1)),
    vetementsDHiver: z.array(z.string().min(1)),
    poidsDuCorpsKg: z.record(z.enum(TAILLES), z.number().positive()),
  }),
});

export const REGLES_DU_MILIEU = zRegles.parse(donnees);
const R = REGLES_DU_MILIEU;
const A = R.choixDeLAuteur;

export const DANGERS_DU_MILIEU = [
  "froid_extreme",
  "chaleur_extreme",
  "eau_glacee",
  "profondeurs",
  "haute_altitude",
  "verglas",
  "glace_fine",
  "vent_fort",
  "fortes_precipitations",
] as const;
export type DangerDuMilieu = (typeof DANGERS_DU_MILIEU)[number];
export const zDangerDuMilieu = z.enum(DANGERS_DU_MILIEU);

/** Les mots de chaque danger, pour les faits du tour et l'écran. */
export const NOMS_DES_DANGERS: Record<DangerDuMilieu, string> = {
  froid_extreme: "froid extrême",
  chaleur_extreme: "chaleur extrême",
  eau_glacee: "eau glacée",
  profondeurs: "profondeurs",
  haute_altitude: "haute altitude",
  verglas: "verglas",
  glace_fine: "glace fine",
  vent_fort: "vent fort",
  fortes_precipitations: "fortes précipitations",
};

/** Ce que le moteur sait du lieu et du temps qu'il fait, là où se tient la créature. */
export interface LieuDuMilieu {
  temperatureC: number;
  precipitation: Precipitation;
  wind: Wind;
  exposure: Exposure;
  /** L'altitude du lieu (bloc `settlement`), `null` si la carte ne la dit pas. */
  elevationM: number | null;
  /** Le biome du lieu, pour la tempête de sable. */
  biome: string | null;
  /** La créature est dans l'eau (à la nage, ou sous l'eau). */
  dansLEau: boolean;
  /** L'eau du lieu a plus de 30 m de fond. */
  eauProfonde: boolean;
  /** Le nom du lieu et de la pièce : un lac gelé, une patinoire. */
  motsDuLieu: string;
  /** La créature est native de la haute altitude (capacité `altitude.native`) : l'altitude ne la gêne pas. */
  natifDeLAltitude?: boolean;
}

const contientUnMot = (texte: string, mots: readonly string[]) => {
  const t = normalizeForMatching(texte);
  return mots.some((m) => new RegExp(`(^|[^a-z0-9])${normalizeForMatching(m).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(t));
};

/**
 * Les dangers en vigueur, lus dans la météo et le lieu. Dedans, ni froid ni
 * chaleur, ni vent ni précipitation ; à l'abri (toit sans murs), le froid,
 * la chaleur et le vent atteignent la créature, la précipitation tombe à
 * côté (`perceived.ts`). L'altitude compte partout.
 */
export function dangersDuLieu(l: LieuDuMilieu): DangerDuMilieu[] {
  const expose = l.exposure !== "indoor";
  const dehors = l.exposure === "outdoor";
  const out: DangerDuMilieu[] = [];
  if (expose && l.temperatureC <= R.froidExtreme.seuilC) out.push("froid_extreme");
  if (expose && l.temperatureC >= R.chaleurExtreme.seuilC) out.push("chaleur_extreme");
  if (l.dansLEau && l.temperatureC < A.eauGlaceeSousC) out.push("eau_glacee");
  if (l.dansLEau && l.eauProfonde) out.push("profondeurs");
  if (l.elevationM !== null && l.elevationM >= R.hauteAltitude.metres && !l.natifDeLAltitude) out.push("haute_altitude");
  const verglasDuCiel = dehors && l.temperatureC <= A.verglasSousC && A.verglasApres.includes(l.precipitation);
  if (verglasDuCiel || contientUnMot(l.motsDuLieu, A.motsDuVerglas)) out.push("verglas");
  if (l.temperatureC <= A.verglasSousC && contientUnMot(l.motsDuLieu, A.motsDeLaGlaceFine)) out.push("glace_fine");
  if (expose && A.ventsForts.includes(l.wind)) out.push("vent_fort");
  if (dehors && A.fortesPrecipitations.includes(l.precipitation)) out.push("fortes_precipitations");
  return out;
}

/** Un vent fort dans un désert soulève une tempête de sable : désavantage aux tests de Sagesse (Perception). */
export function tempeteDeSable(wind: Wind, biome: string | null | undefined): boolean {
  return A.ventsForts.includes(wind) && typeof biome === "string" && A.biomesDeSable.includes(biome);
}

/** Ce qui protège la créature : ses résistances, son sac, son armure, sa nage. */
export interface ProtectionsDuMilieu {
  /** Les types de dégâts qu'elle résiste ou ignore (« cold », « fire »). */
  resistances: readonly string[];
  /** Elle dort pendant ce temps (le sac de couchage ne sert qu'à qui dort dedans). */
  dort: boolean;
  sacDeCouchage: boolean;
  couverture: boolean;
  /** Fourrures, vêtements d'hiver (choix de l'auteur : le SRD 2024 n'en décrit pas). */
  vetementsDHiver: boolean;
  /** De l'eau potable à portée (une outre, une gourde). */
  eauPotable: boolean;
  armure: "none" | "light" | "medium" | "heavy";
  vitesseDeNage: boolean;
  /** La valeur de Constitution (l'eau glacée compte en minutes égales à elle). */
  conScore: number;
  /** Naturellement adaptée à l'eau glacée. */
  adapteeAuxEauxGlacees?: boolean;
}

/** Ce que le sac dit des protections, d'après la clé de règle ou le libellé de chaque ligne. */
export function protectionsDuSac(lignes: readonly { cle: string | null; nom: string }[]): Pick<ProtectionsDuMilieu, "sacDeCouchage" | "couverture" | "vetementsDHiver" | "eauPotable"> {
  const a = (cle: string, mots: RegExp) => lignes.some((l) => l.cle === cle || mots.test(normalizeForMatching(l.nom)));
  return {
    sacDeCouchage: a(R.protections.sacDeCouchage, /\bsac de couchage\b|\bbedroll\b/),
    couverture: a(R.protections.couverture, /\bcouverture\b|\bblanket\b/),
    vetementsDHiver: lignes.some((l) => contientUnMot(l.nom, A.vetementsDHiver)),
    eauPotable: lignes.some((l) => sorteDeVivre(l.cle ?? l.nom) === "outre" || sorteDeVivre(l.nom) === "outre"),
  };
}

/** Ce que la scène garde, d'un tour à l'autre, des dangers où se tient la créature. */
export interface EtatDuMilieu {
  /** Les dangers déjà annoncés. */
  actifs: DangerDuMilieu[];
  /** Les minutes d'exposition qui n'ont pas encore fait une heure (ou une minute, pour l'eau glacée). */
  minutes: Partial<Record<"froid" | "chaleur" | "eau_glacee" | "profondeurs", number>>;
  /** Les heures de chaleur déjà passées : le DD monte de 1 par heure. */
  heuresDeChaleur: number;
  /** Les minutes déjà passées dans l'eau glacée (la tolérance est en minutes égales à la Constitution). */
  minutesEnEauGlacee: number;
  /** Le jour où la créature est arrivée en altitude, pour l'acclimatation. */
  altitudeDepuis?: number;
  /** Elle est dans l'eau (à la nage ou dessous), d'une phrase à l'autre, jusqu'à ce qu'elle en sorte. */
  dansLEau?: true;
}

export const zEtatDuMilieu = z.object({
  actifs: z.array(zDangerDuMilieu).max(DANGERS_DU_MILIEU.length),
  minutes: z.object({ froid: z.number().min(0).max(60), chaleur: z.number().min(0).max(60), eau_glacee: z.number().min(0).max(1), profondeurs: z.number().min(0).max(60) }).partial(),
  heuresDeChaleur: z.number().int().min(0).max(100000),
  minutesEnEauGlacee: z.number().min(0).max(100000),
  altitudeDepuis: z.number().int().optional(),
  dansLEau: z.literal(true).optional(),
});

export type Avantage = "normal" | "advantage" | "disadvantage";
type Jet = (carac: "con" | "dex", avantage: Avantage) => number;

/** Au plus autant de sauvegardes en un seul tour, même après un long saut de temps : l'Épuisement 6 arrive bien avant. */
const SAUVEGARDES_MAX = 48;
const EPUISEMENT_MAX = 6;

const resiste = (p: ProtectionsDuMilieu, type: string) => p.resistances.includes(type);

function annonce(d: DangerDuMilieu, acteur: Ref, p: ProtectionsDuMilieu, types: FaitNarrable[]): string | null {
  switch (d) {
    case "froid_extreme":
      return resiste(p, R.froidExtreme.resistance) || p.vetementsDHiver
        ? fait(types, { sorte: "froid_sans_risque", acteur, mesures: { degres: R.froidExtreme.seuilC } })
        : fait(types, { sorte: "froid_menace", acteur, mesures: { degres: R.froidExtreme.seuilC, dd: R.froidExtreme.dd }, ...(p.couverture ? { circonstances: ["couverture" as const] } : {}) });
    case "chaleur_extreme": {
      const degres = R.chaleurExtreme.seuilC;
      if (resiste(p, R.chaleurExtreme.resistance)) return fait(types, { sorte: "chaleur_resistee", acteur, mesures: { degres } });
      if (p.eauPotable) return fait(types, { sorte: "chaleur_avec_eau", acteur, mesures: { degres } });
      return fait(types, { sorte: "chaleur_sans_eau", acteur, mesures: { degres, dd: R.chaleurExtreme.ddPremiereHeure, dd_pas: R.chaleurExtreme.ddParHeureDePlus } });
    }
    case "eau_glacee":
      return fait(types, { sorte: "eau_glacee_tolerance", acteur, mesures: { minutes: p.conScore * R.eauGlacee.minutesParPointDeConstitution, dd: R.eauGlacee.dd } });
    case "profondeurs":
      return p.vitesseDeNage ? null : fait(types, { sorte: "eau_profonde", acteur, mesures: { dd: R.profondeurs.dd } });
    case "haute_altitude":
      return fait(types, { sorte: "haute_altitude", mesures: { metres: R.hauteAltitude.metres } });
    case "verglas":
      return fait(types, { sorte: "verglas_la", mesures: { dd: R.verglas.dd } });
    case "glace_fine":
      return fait(types, { sorte: "glace_fine_la" });
    case "vent_fort":
      return fait(types, { sorte: "vent_fort_la" });
    case "fortes_precipitations":
      return fait(types, { sorte: "precipitations_la" });
  }
}

/**
 * Le temps passe dans le milieu : les sauvegardes horaires (froid, chaleur,
 * profondeurs) et à la minute (eau glacée). Un danger nouveau est d'abord
 * annoncé, et ne commence à compter qu'à partir de là : les faits du tour le
 * disent avant qu'il frappe. Un danger qui cesse remet son compte à zéro.
 * `jet` lance la sauvegarde côté serveur et rend son total.
 */
export function avancerLeMilieu(p: {
  etat: EtatDuMilieu | null;
  dangers: readonly DangerDuMilieu[];
  minutes: number;
  nom: string;
  protections: ProtectionsDuMilieu;
  jet: Jet;
  epuisementAvant: number;
  jour: number;
  /** V4-303 : qui subit ; les faits typés se rangent dans `types`. */
  acteur?: Ref;
  types?: FaitNarrable[];
}): { etat: EtatDuMilieu | null; epuisement: number; faits: string[] } {
  const faits: string[] = [];
  const types = p.types ?? [];
  const acteur = p.acteur ?? ref("", p.nom);
  const avant = p.etat ?? { actifs: [], minutes: {}, heuresDeChaleur: 0, minutesEnEauGlacee: 0 };
  const deja = new Set(avant.actifs);
  const a = (d: DangerDuMilieu) => p.dangers.includes(d) && deja.has(d);
  for (const d of p.dangers) {
    if (deja.has(d)) continue;
    const f = annonce(d, acteur, p.protections, types);
    if (f) faits.push(f);
  }
  const minutes = Math.max(0, p.minutes);
  let epuisement = 0;
  let sauvegardes = 0;
  const peutEncore = () => sauvegardes < SAUVEGARDES_MAX && p.epuisementAvant + epuisement < EPUISEMENT_MAX;
  const sauver = (dd: number, avantage: Avantage, raison: string, danger: DangerDuMilieu) => {
    sauvegardes++;
    const total = p.jet("con", avantage);
    const reussie = total >= dd;
    if (!reussie) epuisement++;
    const av = avantage === "advantage" ? "avantage" : avantage === "disadvantage" ? "desavantage" : null;
    faits.push(
      fait(types, {
        sorte: "sauvegarde_milieu",
        acteur,
        moyen: { cle: danger, nom: raison },
        sauvegarde: "Constitution",
        issue: reussie ? "reussite" : "echec",
        mesures: { total, dd, ...(reussie ? {} : { epuisement: 1 }) },
        ...(av ? { circonstances: [av] } : {}),
      })
    );
  };
  const compte: EtatDuMilieu["minutes"] = {};

  // Le froid : chaque heure exposée.
  if (a("froid_extreme")) {
    const cumul = (avant.minutes.froid ?? 0) + minutes;
    const heures = Math.floor(cumul / 60);
    compte.froid = cumul - heures * 60;
    const office = resiste(p.protections, R.froidExtreme.resistance) || p.protections.vetementsDHiver || (p.protections.dort && p.protections.sacDeCouchage);
    if (!office) for (let i = 0; i < heures && peutEncore(); i++) sauver(R.froidExtreme.dd, p.protections.couverture ? "advantage" : "normal", "Une heure de froid extrême", "froid_extreme");
  }
  // La chaleur : chaque heure sans eau, le DD monte.
  let heuresDeChaleur = 0;
  if (a("chaleur_extreme") && !p.protections.eauPotable && !resiste(p.protections, R.chaleurExtreme.resistance)) {
    const cumul = (avant.minutes.chaleur ?? 0) + minutes;
    const heures = Math.floor(cumul / 60);
    compte.chaleur = cumul - heures * 60;
    heuresDeChaleur = avant.heuresDeChaleur;
    const desavantage = p.protections.armure !== "none" && R.chaleurExtreme.armuresAuDesavantage.includes(p.protections.armure);
    for (let i = 0; i < heures && peutEncore(); i++) {
      sauver(R.chaleurExtreme.ddPremiereHeure + heuresDeChaleur * R.chaleurExtreme.ddParHeureDePlus, desavantage ? "disadvantage" : "normal", "Une heure de chaleur extrême sans eau", "chaleur_extreme");
      heuresDeChaleur++;
    }
  }
  // L'eau glacée : la tolérance en minutes, puis chaque minute.
  let minutesEnEauGlacee = 0;
  if (a("eau_glacee")) {
    const tolerance = p.protections.conScore * R.eauGlacee.minutesParPointDeConstitution;
    const office = resiste(p.protections, R.eauGlacee.resistance) || p.protections.adapteeAuxEauxGlacees === true;
    const avantMinutes = avant.minutesEnEauGlacee;
    minutesEnEauGlacee = avantMinutes + minutes;
    const auDela = Math.max(0, minutesEnEauGlacee - tolerance) - Math.max(0, avantMinutes - tolerance);
    const cumul = (avant.minutes.eau_glacee ?? 0) + auDela;
    const n = Math.floor(cumul + 1e-9);
    compte.eau_glacee = Math.max(0, Math.min(1, cumul - n));
    if (!office) for (let i = 0; i < n && peutEncore(); i++) sauver(R.eauGlacee.dd, "normal", "Une minute de plus dans l'eau glacée", "eau_glacee");
  }
  // Les profondeurs : chaque heure de nage, sans vitesse de nage.
  if (a("profondeurs") && !p.protections.vitesseDeNage) {
    const cumul = (avant.minutes.profondeurs ?? 0) + minutes;
    const heures = Math.floor(cumul / 60);
    compte.profondeurs = cumul - heures * 60;
    for (let i = 0; i < heures && peutEncore(); i++) sauver(R.profondeurs.dd, "normal", "Une heure de nage en eau profonde", "profondeurs");
  }

  if (p.dangers.length === 0) return { etat: null, epuisement, faits };
  const etat: EtatDuMilieu = { actifs: [...p.dangers], minutes: compte, heuresDeChaleur, minutesEnEauGlacee };
  if (p.dangers.includes("haute_altitude")) etat.altitudeDepuis = avant.altitudeDepuis ?? p.jour;
  return { etat, epuisement, faits };
}

/** Acclimaté à l'altitude : 30 jours d'affilée, et jamais au-dessus de 6 000 m ; un natif (capacité `altitude.native`) l'est d'emblée, à toute hauteur. */
export function estAcclimate(p: { depuisJour: number | undefined; jour: number; elevationM: number; natif?: boolean }): boolean {
  if (p.natif) return true;
  if (p.depuisJour === undefined || p.elevationM > R.hauteAltitude.metresSansAcclimatation) return false;
  return p.jour - p.depuisJour >= R.hauteAltitude.joursPourSAcclimater;
}

/** Les minutes de marche que compte la journée de voyage : doubles en haute altitude, sans acclimatation. */
export function minutesDeMarcheEnAltitude(p: { minutes: number; elevationM: number | null; acclimate: boolean }): number {
  if (p.elevationM === null || p.elevationM < R.hauteAltitude.metres || p.acclimate) return p.minutes;
  return p.minutes * R.hauteAltitude.facteurDeMarche;
}

/** Le verglas, au début du tour ou au premier pas dessus : Dextérité contre DD 10, sinon À terre. `total` vient du serveur. */
export function verglasAuTour(p: { nom: string; total: number; acteur?: Ref; types?: FaitNarrable[] }): { aTerre: boolean; fait: string } {
  const aTerre = p.total < R.verglas.dd;
  return {
    aTerre,
    fait: fait(p.types ?? [], { sorte: "sauvegarde_verglas", acteur: p.acteur ?? ref("", p.nom), sauvegarde: "Dextérité", issue: aTerre ? "echec" : "reussite", mesures: { total: p.total, dd: R.verglas.dd } }),
  };
}

/** Le dé de la glace fine : 3d10 × 5 kg par carré de 3 m. `des` : les faces tirées par le serveur. */
export function glaceFineCede(p: { poidsKg: number; des: readonly number[] }): { tolerance: number; cede: boolean } {
  const tolerance = p.des.slice(0, R.glaceFine.des).reduce((s, d) => s + d, 0) * R.glaceFine.kgParPoint;
  return { tolerance, cede: p.poidsKg > tolerance };
}

/** Le poids sur la glace : le corps (selon la taille, choix de l'auteur) plus ce qu'il porte. */
export function poidsSurLaGlace(p: { taille: Taille; chargeKg: number }): number {
  return (A.poidsDuCorpsKg[p.taille] ?? A.poidsDuCorpsKg.medium ?? 75) + Math.max(0, p.chargeKg);
}

/** Le dé de la glace fine, pour le serveur : combien de d10. */
export const DES_DE_GLACE_FINE = { nombre: R.glaceFine.des, faces: R.glaceFine.faces };

export function glaceFineDansLeTexte(texte: string): boolean {
  return contientUnMot(texte, A.motsDeLaGlaceFine) && /\b(marche|traverse|avance|cours|glisse|pose|passe|va)\b/i.test(texte);
}

/** Le vent fort, à la fin du tour d'une créature qui vole : elle se pose ou tombe. */
export function ventFortSurLeVol(p: { nom: string; metres: number }): { tombe: boolean; fait: string | null } {
  if (p.metres <= 0) return { tombe: false, fait: null };
  return { tombe: true, fait: `Le vent fort plaque ${p.nom} : il·elle ne tient pas en l'air et tombe de ${p.metres} m.` };
}

/** La phrase met la créature à l'eau : nager, sauter dans l'eau, plonger. */
export function entreeDansLEau(texte: string): boolean {
  return /\b(je |tu |on |il |elle |iel )?(nage|nager|plonge|plonger)\b|à la nage|(saute|sauter|entre|entrer|descends|me jette|tombe)\s+(dans|à)\s+(l['’]eau|le lac|la rivière|la mer|le fleuve|l['’]étang|le torrent)/i.test(texte);
}

/** La phrase sort la créature de l'eau. */
export function sortieDeLEau(texte: string): boolean {
  return /sors? de l['’]eau|sortir de l['’]eau|(regagne|rejoins|atteins|remonte sur|grimpe sur) (la |le )?(rive|berge|bord|quai|barque|bateau)|hors de l['’]eau/i.test(texte);
}

/** Les vents et précipitations qui éteignent une flamme nue (torche, bougie, lampe). */
export function eteintLesFlammes(dangers: readonly DangerDuMilieu[], precipitation: Precipitation): boolean {
  if (dangers.includes("vent_fort")) return true;
  return dangers.includes("fortes_precipitations") && precipitation !== "snow" && precipitation !== "hail";
}

/**
 * V4-92 — l'altitude d'un tronçon de route. V5-9 : celle de l'endroit, après
 * `kmFaits`, quand la carte dit les pays traversés ; sinon la plus haute des
 * deux villes qu'il relie. `null` si la carte ne la dit pas.
 */
export function altitudeDuTroncon(t: Pick<TronconDeVoyage, "etapes"> & { ciel?: { from: { climate?: Record<string, unknown> }; to: { climate?: Record<string, unknown> } } }, kmFaits: number): number | null {
  const ici = etapeDuTroncon(t, kmFaits)?.climate.elevation_m;
  if (ici !== undefined) return ici;
  const lire = (c: Record<string, unknown> | undefined) => (typeof c?.elevation_m === "number" ? c.elevation_m : null);
  const hauts = [lire(t.ciel?.from.climate), lire(t.ciel?.to.climate)].filter((h): h is number => h !== null);
  return hauts.length > 0 ? Math.max(...hauts) : null;
}

/** V4-92 — un lieu au nom d'eau profonde (« la haute mer », « le gouffre ») : plus de 30 m de fond (choix de l'auteur). */
export function eauProfondeDuLieu(motsDuLieu: string): boolean {
  return contientUnMot(motsDuLieu, A.motsDeLEauProfonde);
}

/** V4-92 — ce que le MJ a posé ou retiré à la table, par-dessus ce que dit la météo. */
export interface MilieuPose {
  ajoutes: DangerDuMilieu[];
  retires: DangerDuMilieu[];
  /** Les dangers en jeu, figés au dernier geste ou à la dernière lecture du MJ : la bascule du combat les lit sans relire la météo. */
  enJeu: DangerDuMilieu[];
}
export const zMilieuPose = z.object({
  ajoutes: z.array(zDangerDuMilieu).max(DANGERS_DU_MILIEU.length),
  retires: z.array(zDangerDuMilieu).max(DANGERS_DU_MILIEU.length),
  enJeu: z.array(zDangerDuMilieu).max(DANGERS_DU_MILIEU.length),
});

/** Les dangers en jeu : ceux de la météo et du lieu, plus ceux que le MJ pose, moins ceux qu'il retire. */
export function dangersEnJeu(lus: readonly DangerDuMilieu[], pose: Pick<MilieuPose, "ajoutes" | "retires"> | null | undefined): DangerDuMilieu[] {
  const retires = new Set(pose?.retires ?? []);
  return DANGERS_DU_MILIEU.filter((d) => !retires.has(d) && (lus.includes(d) || (pose?.ajoutes ?? []).includes(d)));
}

/** Le MJ allume ou éteint un danger : ce qu'il pose contre la météo, ce qu'il retire d'elle. */
export function basculerLeDanger(pose: Pick<MilieuPose, "ajoutes" | "retires"> | null | undefined, danger: DangerDuMilieu, actif: boolean, lus: readonly DangerDuMilieu[]): Pick<MilieuPose, "ajoutes" | "retires"> {
  const ajoutes = (pose?.ajoutes ?? []).filter((d) => d !== danger);
  const retires = (pose?.retires ?? []).filter((d) => d !== danger);
  if (actif && !lus.includes(danger)) ajoutes.push(danger);
  if (!actif && lus.includes(danger)) retires.push(danger);
  return { ajoutes, retires };
}

/**
 * V4-92 — le vent fort souffle-t-il là où se joue l'attaque ? En solo, les
 * dangers annoncés au personnage (`scene.milieu`) ; à la table, ce que le MJ
 * a mis en jeu (`scene.milieuPose`). Aucune lecture : la scène est déjà là.
 */
export function ventFortSurLaScene(
  scene: { milieu?: Record<string, Pick<EtatDuMilieu, "actifs">>; milieuPose?: Pick<MilieuPose, "enJeu"> } | null | undefined,
  entityId: string | null | undefined,
): boolean {
  if (!scene) return false;
  if (scene.milieuPose?.enJeu.includes("vent_fort")) return true;
  return entityId ? (scene.milieu?.[entityId]?.actifs.includes("vent_fort") ?? false) : false;
}

/** Ce que le vent fort fait à un jet d'attaque à distance avec une arme (SRD 5.2.1, « Vent fort »). */
export const RAISON_DU_VENT_FORT = "vent fort";
