import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { AdvantageState } from "@/src/core/rules/action";
import type { PlayerCombatParticipant, WoundState } from "@/src/core/rules/combatPlayerView";
import type { ZoneDeSort } from "@/src/core/rules/npcSpells";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { CoverLevel } from "@/src/core/worldgen/spacePlan";
import { abriLuSurLePlan, abriLuSurLePlanJoueur } from "@/lib/ui/obstaclesPlan";
import {
  ciblesCocheesDOffice,
  ciblesCocheesDOfficeJoueur,
  corpsJetCible,
  corpsJetJoueur,
  demandeDegatsApres,
  desDeLaFormule,
  libellePv,
  sortieDepuisJetCible,
  validationMjRequise,
  type DemandeJetCible,
  type GenreJetCible,
} from "@/lib/ui/initiative";
import { saisieDeLaTable, type DeSaisiUi } from "@/lib/ui/deDeLaTable";
import { tirALaTable } from "@/src/core/rules/armesEtArmures";
import { CONTACT_METRES } from "@/src/core/rules/geometry";
import type { WeaponData } from "@/src/core/rules/srdMapping";
import { ErreurInitiative, lancerJetCible, lancerJetCibleJoueur } from "@/lib/ui/initiativeApi";
import { COUPS_BRUTAUX } from "@/src/core/schemas/brutalStrikes";
import { TECHNIQUES_DU_MOINE, type TechniqueDuMoine } from "@/src/core/schemas/techniquesDuMoine";
import { METAMAGIES, TYPES_TRANSMUTABLES, type MetamagieId } from "@/src/core/rules/ensorceleur";
import { creaturesAutour, RAYON_BRISEUR_M, RAYON_PROIE_M, type CreatureDuCombat } from "@/lib/ui/rodeurALaTable";
import { cibleDuPanVise, panVise } from "@/lib/ui/panDeMurVise";
import type { PanDeMurTouche } from "@/lib/ui/planCombat";
import { depuisCoche, pastillesDepuis, type LienDePerception } from "@/lib/ui/pacteDeLaChaine";
import { ErreurLancer, sortieSansDes, type CibleDeJet, type OuvertureDeJet, type PastilleDeJet, type PreReglage, type SortieJet, type SuiteDeJet } from "@/lib/ui/outilDes";

/**
 * Le préréglage d'un jet CIBLÉ de l'outil de dés (V3.1-38, V3.1-106) : « Cibler »
 * liste les participants du combat en cours, « Lancer » passe par
 * `POST …/targeted-roll` (le serveur lance, tranche et applique : règle 8), et la
 * bande du pied propose la suite. Partagé par l'outil Initiative et par la fiche
 * du MJ. Aucun effet de montage (docs/CABLAGE.md §6).
 */

/** Les textes, déjà traduits par l'appelant (ce fichier ne connaît pas next-intl). */
export interface TextesJetCible {
  libelle: (cle: "touche" | "rate" | "attaque" | "degats" | "sauvegarde" | "soin" | "prononce" | "attenteReactions", cible: string) => string;
  erreurJet: string;
  allie: string;
  adversaire: string;
  /** « Lancer les dégâts · 1d4 + 2 » (la formule quand elle est connue). */
  lancerDegats: (formule: string | null) => string;
  /** Les deux boutons du MJ quand un monstre touche un allié. */
  validerDegats: string;
  faireEchouer: string;
  /** « Raté (MJ) — Le MJ fait échouer la touche, aucun dégât ». */
  refusMj: string;
  /** V3.1-107 : l'état de blessure d'un adversaire, tel que la joueuse le voit (« Blessé »). */
  blessure: (etat: WoundState) => string;
  /** V4-179 : la ligne sous un pan de mur visé (« CA 12 · PV 6/30 ») ; absente, ce texte-là. */
  pan?: (pan: PanDeMurTouche) => string;
  /** V4-175 (esquisse A) : les pastilles du délai d'un sort qui relève ; absentes, aucune pastille. */
  delai?: TextesDuDelai;
  /** V4-189 (esquisse A) : la distance d'une cible pour un tir, et les munitions du sac ; absents, rien ne s'affiche. */
  tir?: TextesDuTir;
}

/** V4-189 (esquisse A) — les textes du tir dans l'outil de dés, déjà traduits. */
export interface TextesDuTir {
  /** « 12 m », « 48 m · longue portée : désavantage », « 200 m · hors de portée ». */
  distance: (metres: number, etat: "normale" | "longue" | "hors") => string;
  /** « un ennemi au contact : désavantage », ajouté à la distance. */
  contact: string;
  /** « Munitions : 12 », après le titre. */
  munitions: (n: number) => string;
  /** La pastille des dégâts d'un coup au corps à corps : « Assommer ». */
  assommer: string;
}

/** V4-175 (esquisse A) — les mots de la pastille du délai, déjà traduits. */
export interface TextesDuDelai {
  dansLeDelai: string;
  depasse: string;
  inconnu: string;
  enVie: string;
  /** « encore 7 rounds », « encore 9 jours ». */
  encore: (n: number, unite: "round" | "minute" | "heure" | "jour") => string;
}

/**
 * V4-175 (esquisse A) — la pastille d'une cible pour un sort qui relève, d'après sa mort (`minutes` depuis, `null` :
 * moment inconnu ; absente : en vie) et le délai du sort. Un aperçu : le serveur tranche au lancer (règle 8).
 */
export function pastilleDuDelai(mort: { minutes: number | null } | undefined, delaiMinutes: number, textes: TextesDuDelai): { pastille: NonNullable<CibleDeJet["pastille"]>; reste: string | null } {
  if (!mort) return { pastille: { texte: textes.enVie, ton: "neutre" }, reste: null };
  if (mort.minutes === null) return { pastille: { texte: textes.inconnu, ton: "neutre" }, reste: null };
  if (mort.minutes > delaiMinutes) return { pastille: { texte: textes.depasse, ton: "ko" }, reste: null };
  const reste = delaiMinutes - mort.minutes;
  const encore =
    reste < 1 || delaiMinutes <= 1
      ? textes.encore(Math.max(0, Math.round(reste * 10)), "round")
      : reste < 60
        ? textes.encore(Math.floor(reste), "minute")
        : reste < 1440
          ? textes.encore(Math.floor(reste / 60), "heure")
          : textes.encore(Math.floor(reste / 1440), "jour");
  return { pastille: { texte: textes.dansLeDelai, ton: "ok" }, reste: encore };
}

export interface ParametresJetCible {
  /** Le titre de l'outil : « Morsure · Touche ». */
  titre: string;
  /** Le titre du préréglage des dégâts qui suit une touche : « Morsure · Dégâts ». */
  titreDegats: string;
  kind: GenreJetCible;
  action: DemandeJetCible["action"];
  acteur: DemandeJetCible["acteur"];
  nomActeur: string;
  /** Les dégâts (ou le soin) quand on les connaît : libellé de la bande, dés de la grille. */
  formule: string | null;
  /** Le bonus du d20 de la grille, pour un jet de touche. */
  modifier?: number;
  /** Le jet est une touche : la grille montre un d20 (sinon les dés de `formule`). */
  touche: boolean;
  /** Dégâts relancés après un critique : les dés sont doublés par le serveur. */
  critique?: boolean;
  avantageInitial?: AdvantageState;
  participants: CombatParticipantRow[];
  /**
   * V3.1-107 : une JOUEUSE avec son PJ. La vue filtrée du combat (jamais de CA ni
   * de PV d'adversaire) remplace `participants` (laissé vide), et « Lancer » passe
   * par `player-targeted-roll`.
   */
  joueur?: PlayerCombatParticipant[];
  campaignId: string;
  combatId: string;
  textes: TextesJetCible;
  /** Appelé après chaque jet appliqué (l'écran relit le combat, la fiche se recharge). */
  apresJet: () => void;
  /**
   * V4-197 (Coupe de vie, esquisse A) : la suite d'un sort lancé (ce que la fiche propose après lui), une fois le sort
   * joué ; elle reçoit les créatures du combat, la ligne de la lanceuse et la cible du sort, pour viser en pastilles.
   */
  suiteDuSort?: (cibles: { creatures: readonly CreatureDuCombat[]; acteurId: string | null; parDefaut: string | null }) => SuiteDeJet | undefined;
  /**
   * V4-129 (esquisse A) : les choix du magicien au lancer d'un sort, proposés seulement quand l'aptitude
   * et le sort s'y prêtent : la Surcharge (`overchannel`), l'épargne du Façonneur de sorts (`spared`).
   */
  pastilles?: PastilleDeJet[];
  /**
   * V4-130 (esquisse B) : les effets du Coup brutal que le barbare connaît, proposés dans l'outil des
   * dégâts qui suit une touche, seulement quand l'attaque a renoncé à l'avantage (`brutal`).
   */
  pastillesCoupBrutal?: PastilleDeJet[];
  /**
   * V4-172 (esquisse 2A) : les techniques du moine, proposées dans l'outil des dégâts qui suit une touche ;
   * filtrées selon la frappe (`techniquesPourLaFrappe`) : la Technique de la Paume sur une frappe du Déluge,
   * la Paume vibratoire à mains nues.
   */
  pastillesDuMoine?: PastilleDeJet[];
  /**
   * V4-134 (esquisse 2A) : le libellé du bouton « Relancer l'attaque · Sort ciblé · 1 pt », proposé dans le
   * résultat d'une attaque de sort ratée quand l'ensorceleur a choisi Sort ciblé. Le serveur revérifie tout.
   */
  relanceCiblee?: string;
  /**
   * V4-144 (esquisse A) : la zone d'un sort à sauvegarde. Présente, « Cibler » devient une liste à cocher ;
   * la première cochée entraîne celles que la zone couvre sur le plan, et le serveur lance sur toutes.
   */
  zone?: ZoneDeSort | null;
  /**
   * V4-151 (esquisse A) : un mot de pouvoir (ou Mot de pouvoir guérisseur) sous le Verbe de la création se coche
   * sur deux cibles au plus ; le serveur vérifie le nombre et les 3 m.
   */
  ciblesMax?: number;
  /** V4-175 (esquisse 2A) : Dissipation de la magie, son test d'incantation saisi au vrai dé (facultatif). */
  testDIncantation?: boolean;
  /** V4-175 (esquisse A) : un sort qui relève, son délai en minutes de jeu ; chaque cible porte alors sa pastille. */
  delaiMinutes?: number;
  /**
   * V4-175 (limite comblée) : un sort de détection (Détection du mal et du bien, du poison et de la maladie) part de
   * la personne qui le lance : la cible est elle-même, posée d'office, et « Lancer » n'attend aucun choix.
   */
  soiSeul?: boolean;
  /**
   * V4-161 : les cases peintes du plan, quand le MJ attaque. Données, l'outil montre l'abri qu'elles donnent à la
   * cible choisie (`abriLuSurLePlan`), sans lecture de plus : les jetons sont ceux de `participants`.
   */
  obstacles?: readonly Obstacle[];
  /**
   * V4-173 (esquisses 2A et 3A) : ce que le rôdeur Chasseur peut proposer. Briseur de hordes : après une attaque à
   * l'arme, une pastille par autre créature à 1,5 m de la cible. Proie supérieure : aux dégâts qui suivent une touche,
   * une pastille par autre créature à 9 m de la cible. Le serveur revérifie tout (aptitude, distance, fois par tour).
   */
  rodeur?: { briseur: boolean; proieSuperieure: boolean; briseurTitre: string; proieTitre: string };
  /** V4-173 (esquisse 4A) : le Savoir du chasseur par ligne du combat, lu au serveur ; une étiquette dans la liste des cibles. */
  savoir?: Readonly<Record<string, string>>;
  /**
   * V4-138 (esquisse 3A) : le lien de la Perception transférée, rendu en rangée « Depuis : {personnage} / {lié} »
   * pour un sort ciblé ; choisir le lié ajoute `depuis` au corps du jet. Le serveur revérifie le lien et les 18 m.
   */
  depuisLie?: { lien: LienDePerception; titre: string };
  /**
   * V4-95 (esquisse A) : les personnages du combat au Bouclier d'attraction des projectiles maudit (lus au serveur).
   * Sur une attaque (du MJ, ou de la créature que pilote une joueuse : son personnage seul), une pastille par porteur sans position sur le plan (avec positions, le moteur mesure seul) ;
   * cochée, le tir va sur le porteur. Le serveur revérifie (tir à distance, malédiction qui tient).
   */
  boucliers?: { porteurs: readonly { id: string; label: string }[]; libelle: (porteur: string) => string };
  /**
   * V4-189 (esquisse A) : l'arme d'un jet d'arme, telle que sa fiche la décrit. Sur une attaque, chaque cible dit sa
   * distance (longue portée : désavantage ; au-delà, elle ne se choisit pas) et le titre dit les munitions du sac ;
   * aux dégâts d'un coup au corps à corps, la pastille « Assommer ». Le serveur revérifie tout.
   */
  arme?: { donnees: Pick<WeaponData, "isRanged" | "properties" | "range">; munitions: number | null };
}

/** V4-189 (esquisse A) — la pastille « Assommer » aux dégâts d'un coup au corps à corps. */
export const PASTILLE_ASSOMMER = "knock-out";

/** V4-189 (esquisse A) — ce que chaque cible dit d'un tir : sa distance sur le plan, et si elle est hors de portée. */
export function porteesDuTir(p: ParametresJetCible): Record<string, { texte: string; hors: boolean }> {
  const textes = p.textes.tir;
  if (!p.arme || !textes || p.kind !== "attack") return {};
  const creatures = creaturesDeLaDemande(p);
  const acteur = p.acteur;
  const moiId = p.joueur ? (acteur.kind === "character" ? (p.joueur.find((x) => x.entityId === acteur.entityId)?.id ?? null) : acteur.participantId) : ligneDeLActeur(p);
  const moi = creatures.find((c) => c.id === moiId);
  if (!moi?.pos) return {};
  const ici = moi.pos;
  const auContact = creatures.some((c) => c.id !== moi.id && c.camp !== moi.camp && !c.abattu && c.pos !== null && Math.hypot(c.pos.x - ici.x, c.pos.y - ici.y) <= CONTACT_METRES + 1e-6);
  const sortie: Record<string, { texte: string; hors: boolean }> = {};
  for (const c of creatures) {
    if (c.id === moi.id || !c.pos) continue;
    const d = Math.hypot(c.pos.x - ici.x, c.pos.y - ici.y);
    const tir = tirALaTable({ arme: p.arme.donnees, distanceM: d, ennemiAuContact: auContact });
    if (!tir) continue;
    const etat = tir.verdict.refus ? "hors" : tir.verdict.desavantages.includes("longue portée") ? "longue" : "normale";
    const metres = Math.round(d * 10) / 10;
    sortie[c.id] = { texte: [textes.distance(metres, etat), ...(etat !== "hors" && auContact ? [textes.contact] : [])].join(" · "), hors: etat === "hors" };
  }
  return sortie;
}

/** V4-95 (esquisse A) — la pastille d'un porteur du bouclier maudit : `bouclier:<ligne>`. */
export const PREFIXE_BOUCLIER = "bouclier:";

function pastillesDesBoucliers(p: ParametresJetCible): PastilleDeJet[] {
  if (!p.boucliers || p.kind !== "attack") return [];
  const vue = p.joueur;
  const acteur = p.acteur;
  const acteurId = vue ? (acteur.kind === "participant" ? acteur.participantId : (vue.find((x) => x.entityId === acteur.entityId)?.id ?? null)) : ligneDeLActeur(p);
  return p.boucliers.porteurs
    .filter((b) => b.id !== acteurId)
    .filter((b) => {
      if (vue) return !vue.find((x) => x.id === b.id)?.position;
      const ligne = p.participants.find((x) => x.id === b.id);
      return !ligne || typeof ligne.pos_x !== "number" || typeof ligne.pos_y !== "number";
    })
    .map((b) => ({ id: `${PREFIXE_BOUCLIER}${b.id}`, libelle: p.boucliers!.libelle(b.label), groupe: "bouclier" }));
}

function attireParCoche(cochees: readonly string[] | undefined): string | undefined {
  return cochees?.find((c) => c.startsWith(PREFIXE_BOUCLIER))?.slice(PREFIXE_BOUCLIER.length);
}

/** V4-161 — le participant qui attaque : la ligne de ce personnage, ou celle du monstre. */
function ligneDeLActeur(p: ParametresJetCible): string | null {
  const a = p.acteur;
  const ligne = p.participants.find((x) => (a.kind === "character" ? x.entity_id === a.entityId : x.id === a.participantId));
  return ligne?.id ?? null;
}

/** V4-197 — la ligne de la lanceuse, vue du MJ ou de la joueuse. */
function ligneDeLaLanceuse(p: ParametresJetCible): string | null {
  if (!p.joueur) return ligneDeLActeur(p);
  const a = p.acteur;
  return a.kind === "character" ? (p.joueur.find((x) => x.entityId === a.entityId)?.id ?? null) : null;
}

/** V4-173 — les créatures du combat, vue du MJ ou de la joueuse, pour mesurer les distances autour d'une cible. */
function creaturesDeLaDemande(p: ParametresJetCible): CreatureDuCombat[] {
  if (p.joueur) {
    return p.joueur.filter((x) => x.spellObject !== true).map((x) => ({ id: x.id, label: x.label, camp: x.side, pos: x.position, abattu: x.wound === "down" }));
  }
  return p.participants
    .filter((x) => !estObjetDeSort(x))
    .map((x) => ({
      id: x.id,
      label: x.label,
      camp: x.is_ally || x.source_kind === "entity" ? ("ally" as const) : ("enemy" as const),
      pos: x.pos_x !== null && x.pos_y !== null ? { x: x.pos_x, y: x.pos_y } : null,
      abattu: x.hp_max !== null && x.hp_current === 0,
    }));
}

/** V4-144 — les cibles cochées d'office à la première, depuis la vue du MJ ou celle de la joueuse. */
function cocheesDOffice(p: ParametresJetCible, zone: ZoneDeSort, premiere: string): string[] {
  const acteur = p.acteur;
  if (p.joueur) return acteur.kind === "character" ? ciblesCocheesDOfficeJoueur({ zone, lanceurEntityId: acteur.entityId, participants: p.joueur, premiere }) : [premiere];
  const ligne = p.participants.find((x) => (acteur.kind === "character" ? x.entity_id === acteur.entityId : x.id === acteur.participantId));
  return ligne ? ciblesCocheesDOffice({ zone, acteur: ligne, participants: p.participants, premiere, lanceurDedans: true }) : [premiere];
}

/** V4-134 (esquisse 1A) — une option de Métamagie (`mm:careful`), et Sort transmuté vers un type (`mm:transmuted:cold`). */
export const PREFIXE_METAMAGIE = "mm:";
const IDS_METAMAGIE = new Set<string>(METAMAGIES.map((m) => m.id));

function metamagieDesPastilles(cochees: readonly string[]): { ids: MetamagieId[]; transmuteTo?: (typeof TYPES_TRANSMUTABLES)[number] } {
  const ids: MetamagieId[] = [];
  let transmuteTo: (typeof TYPES_TRANSMUTABLES)[number] | undefined;
  for (const c of cochees) {
    if (!c.startsWith(PREFIXE_METAMAGIE)) continue;
    const [id, type] = c.slice(PREFIXE_METAMAGIE.length).split(":");
    if (!id || !IDS_METAMAGIE.has(id) || ids.includes(id as MetamagieId)) continue;
    ids.push(id as MetamagieId);
    if (id === "transmuted" && type && (TYPES_TRANSMUTABLES as readonly string[]).includes(type)) transmuteTo = type as (typeof TYPES_TRANSMUTABLES)[number];
  }
  return { ids: ids.slice(0, 2), ...(transmuteTo ? { transmuteTo } : {}) };
}

/** V4-197 (Sorts psychiques) — les dégâts du sort dans un autre type (`degats-en:psychic`), si une aptitude le permet. */
export const PREFIXE_CONVERSION = "degats-en:";

/** Le type de la pastille de conversion cochée, ou `undefined`. */
export function conversionDesPastilles(cochees: readonly string[]): string | undefined {
  const c = cochees.find((x) => x.startsWith(PREFIXE_CONVERSION));
  const type = c?.slice(PREFIXE_CONVERSION.length);
  return type && /^[a-z]{1,20}$/.test(type) ? type : undefined;
}

/** V4-129 — les identifiants des pastilles que le serveur comprend, posés sur l'action du sort. */
export const PASTILLE_SURCHARGE = "overchannel";
export const PASTILLE_EPARGNE = "spared";
/** V4-171 (esquisse 2A) — l'Intervention divine du clerc, posée sur l'action du sort. */
export const PASTILLE_INTERVENTION = "divine-intervention";
/** V4-130 — la Témérité et le Coup brutal, posés sur l'action d'arme ; l'effet du Coup brutal, aux dégâts (`brutal:<effet>`). */
export const PASTILLE_TEMERITE = "reckless";
export const PASTILLE_COUP_BRUTAL = "brutal";
export const PREFIXE_EFFET_BRUTAL = "brutal:";
/** V4-146 (esquisse A) — l'Arme sacrée prise avec l'attaque, sur l'action d'arme. */
export const PASTILLE_ARME_SACREE = "sacred";
/** V4-195 (Coup au but, l'option au jet) — l'attaque d'arme est le sort ; et ses dégâts radiants, au choix. */
export const PASTILLE_COUP_AU_BUT = "true-strike";
export const PASTILLE_COUP_AU_BUT_RADIANT = "true-strike:radiant";
/** V4-195 (Crosse des druides) : les dégâts de force, au choix à chaque coup. */
export const PASTILLE_CROSSE_FORCE = "shillelagh:force";
/** V4-197 (Rossée de racines) — la botte jouée en plus de celle de l'arme (`extra-mastery:push`, `extra-mastery:topple`). */
export const PREFIXE_BOTTE_EN_PLUS = "extra-mastery:";
/** V4-173 (esquisse 3A) — la créature qui subit aussi la Marque (Proie supérieure), aux dégâts : `proie:<ligne>`. */
export const PREFIXE_PROIE = "proie:";
/** V4-172 (esquisse 1A) — la frappe du moine prise au jet : action Bonus (Arts martiaux) ou Déluge de coups. */
export const PASTILLE_FRAPPE_BONUS = "monk:bonus";
export const PASTILLE_DELUGE = "monk:flurry";
/** V4-172 (esquisse 2A) — une technique du moine cochée aux dégâts (`monk-tech:<technique>`). */
export const PREFIXE_TECHNIQUE = "monk-tech:";

/** Les pastilles des techniques que la frappe permet : la Paume (hésiter, bourrade, renverser) sur une frappe du Déluge, la Paume vibratoire à mains nues. */
export function techniquesPourLaFrappe(pastilles: readonly PastilleDeJet[] | undefined, action: DemandeJetCible["action"]): PastilleDeJet[] {
  if (!pastilles || action.kind !== "weapon") return [];
  return pastilles.filter((p) => {
    const t = p.id.slice(PREFIXE_TECHNIQUE.length);
    if (t === "addle" || t === "push" || t === "topple") return action.monkStrike === "flurry";
    if (t === "quivering") return action.itemId === "unarmed";
    return true;
  });
}

function avecPastilles(action: DemandeJetCible["action"], cochees: readonly string[] | undefined): DemandeJetCible["action"] {
  if (!cochees || cochees.length === 0) return action;
  if (action.kind === "weapon") {
    const effets = cochees.filter((c) => c.startsWith(PREFIXE_EFFET_BRUTAL)).map((c) => c.slice(PREFIXE_EFFET_BRUTAL.length));
    const connus = effets.filter((e): e is (typeof COUPS_BRUTAUX)[number] => (COUPS_BRUTAUX as readonly string[]).includes(e));
    const proie = cochees.find((c) => c.startsWith(PREFIXE_PROIE))?.slice(PREFIXE_PROIE.length);
    // Une seule botte en plus : le Renversement l'emporte si les deux sont cochées.
    const enPlus = cochees.includes(`${PREFIXE_BOTTE_EN_PLUS}topple`) ? ("topple" as const) : cochees.includes(`${PREFIXE_BOTTE_EN_PLUS}push`) ? ("push" as const) : null;
    const techniques = cochees
      .filter((c) => c.startsWith(PREFIXE_TECHNIQUE))
      .map((c) => c.slice(PREFIXE_TECHNIQUE.length))
      .filter((x): x is TechniqueDuMoine => (TECHNIQUES_DU_MOINE as readonly string[]).includes(x));
    return {
      ...action,
      ...(proie ? { proieSuperieure: proie } : {}),
      ...(cochees.includes(PASTILLE_TEMERITE) ? { reckless: true } : {}),
      ...(cochees.includes(PASTILLE_COUP_BRUTAL) ? { brutal: true } : {}),
      ...(cochees.includes(PASTILLE_ARME_SACREE) ? { sacred: true } : {}),
      ...(cochees.includes(PASTILLE_COUP_AU_BUT) ? { trueStrike: true, ...(cochees.includes(PASTILLE_COUP_AU_BUT_RADIANT) ? { trueStrikeRadiant: true } : {}) } : {}),
      ...(cochees.includes(PASTILLE_CROSSE_FORCE) ? { shillelaghForce: true } : {}),
      ...(cochees.includes(PASTILLE_ASSOMMER) ? { knockOut: true } : {}),
      ...(enPlus ? { extraMastery: enPlus } : {}),
      ...(connus.length > 0 ? { brutalEffects: connus.slice(0, 2) } : {}),
      // Le Déluge l'emporte sur la frappe d'action Bonus si les deux sont cochées.
      ...(cochees.includes(PASTILLE_DELUGE) ? { monkStrike: "flurry" as const } : cochees.includes(PASTILLE_FRAPPE_BONUS) ? { monkStrike: "bonus" as const } : {}),
      ...(techniques.length > 0 ? { monkTechniques: techniques.slice(0, 3) } : {}),
    };
  }
  if (action.kind !== "spell") return action;
  const mm = metamagieDesPastilles(cochees);
  const convertTo = conversionDesPastilles(cochees);
  return {
    ...action,
    ...(convertTo ? { convertTo } : {}),
    ...(cochees.includes(PASTILLE_SURCHARGE) ? { overchannel: true } : {}),
    ...(cochees.includes(PASTILLE_EPARGNE) ? { spared: true } : {}),
    ...(cochees.includes(PASTILLE_INTERVENTION) ? { divineIntervention: true as const } : {}),
    ...(mm.ids.length > 0 ? { metamagic: mm.ids, ...(mm.transmuteTo ? { transmuteTo: mm.transmuteTo } : {}) } : {}),
  };
}

/** Les participants qu'un jet peut viser, avec leur camp et leurs PV. */
export function ciblesDuCombat(participants: readonly CombatParticipantRow[], textes: Pick<TextesJetCible, "allie" | "adversaire">): CibleDeJet[] {
  // V4-107 : un objet de sort (l'Arme spirituelle) ne se vise pas ; le serveur refuse aussi.
  return participants.filter((p) => !estObjetDeSort(p)).map((p) => ({
    id: p.id,
    label: p.label,
    info: [p.is_ally ? textes.allie : textes.adversaire, libellePv(p)].filter((x): x is string => x !== null).join(" · "),
    ...(p.hp_current !== null && p.hp_max !== null && p.hp_max > 0 ? { pv: { current: p.hp_current, max: p.hp_max } } : {}),
  }));
}

/** V3.1-107 : les cibles de la vue filtrée : PV d'un allié, état de blessure d'un adversaire. */
export function ciblesDuCombatJoueur(
  participants: readonly PlayerCombatParticipant[],
  textes: Pick<TextesJetCible, "allie" | "adversaire" | "blessure">,
  /** V4-173 (esquisse 4A) : le Savoir du chasseur par ligne, en petite étiquette sous le nom. */
  savoir: Readonly<Record<string, string>> = {}
): CibleDeJet[] {
  // V4-107 : un objet de sort (l'Arme spirituelle) ne se vise pas.
  return participants.filter((p) => p.spellObject !== true).map((p) => {
    const pv = p.side === "ally" && p.hp !== null && p.hp.max !== null && p.hp.max > 0 ? `${(p.hp.current ?? 0) + p.hp.temp}/${p.hp.max}` : null;
    const etat = p.side === "enemy" && p.wound !== null ? textes.blessure(p.wound) : null;
    const chiffres = p.side === "ally" && p.hp !== null && p.hp.current !== null && p.hp.max !== null && p.hp.max > 0 ? { pv: { current: p.hp.current, max: p.hp.max } } : {};
    return { id: p.id, label: p.label, info: [p.side === "ally" ? textes.allie : textes.adversaire, pv ?? etat].filter((x): x is string => x !== null).join(" · "), ...chiffres, ...(savoir[p.id] ? { savoir: savoir[p.id] } : {}) };
  });
}

export function preReglageCible(p: ParametresJetCible): PreReglage {
  const { participants, textes } = p;
  const grille = p.touche ? { dice: { d20: 1 }, modifier: p.modifier ?? 0 } : desDeLaFormule(p.formule);
  const saisieTable = saisieDeLaTable({ touche: p.touche, kind: p.kind, formule: p.formule, critique: p.critique, ...(p.testDIncantation ? { testDIncantation: true } : {}) });
  const zoneDuSort = p.kind === "spell_save" ? (p.zone ?? null) : null;
  // V4-138 : la rangée « Depuis » ne se pose que sur un sort (jamais une arme, ni les dégâts qui suivent).
  const sortCible = p.kind === "spell_attack" || p.kind === "spell_save" || p.kind === "spell_effect";
  const pastillesDuJet = [...(p.pastilles ?? []), ...(sortCible && p.depuisLie ? pastillesDepuis(p.depuisLie.lien, p.nomActeur, p.depuisLie.titre) : []), ...pastillesDesBoucliers(p)];
  const portees = porteesDuTir(p);
  const ciblesBrutes = (p.joueur ? ciblesDuCombatJoueur(p.joueur, textes, p.savoir) : ciblesDuCombat(participants, textes)).map((c) => (portees[c.id] ? { ...c, portee: portees[c.id] } : c));
  // V4-175 (esquisse A) : un sort qui relève, chaque cible porte sa pastille du délai (« encore 7 rounds » sous le nom).
  const delai = p.delaiMinutes;
  const textesDelai = textes.delai;
  const toutesLesCibles =
    delai !== undefined && textesDelai
      ? ciblesBrutes.map((c) => {
          const mort = p.joueur ? p.joueur.find((x) => x.id === c.id)?.mort : participants.find((x) => x.id === c.id)?.mort;
          const { pastille, reste } = pastilleDuDelai(mort, delai, textesDelai);
          return { ...c, pastille, ...(reste ? { info: [c.info, reste].filter((x) => x).join(" · ") } : {}) };
        })
      : ciblesBrutes;
  // V4-175 : un sort de détection vise la personne qui le lance, sans choix.
  const soi = p.soiSeul ? (p.joueur ? (p.acteur.kind === "character" ? (() => { const e = p.acteur.entityId; return p.joueur.find((x) => x.entityId === e)?.id ?? null; })() : null) : ligneDeLActeur(p)) : null;

  // V4-189 (esquisse A) : les munitions du sac, après le titre d'une attaque (une flèche part au lancer).
  const munitions = p.kind === "attack" && p.arme?.munitions !== null && p.arme?.munitions !== undefined && textes.tir ? textes.tir.munitions(p.arme.munitions) : null;
  return {
    label: munitions ? `${p.titre} · ${munitions}` : p.titre,
    dice: grille.dice,
    modifier: grille.modifier,
    advantage: p.avantageInitial,
    ...(saisieTable ? { saisieTable } : {}),
    // V4-179 (esquisse A) : le pan de mur visé sur le plan, en tête des cibles d'une attaque (ou d'un sort qui le fait céder).
    cibles: soi
      ? toutesLesCibles.filter((c) => c.id === soi)
      : [
          ...(p.kind === "attack" || p.kind === "damage" || p.kind === "spell_attack" || p.kind === "spell_save" ? cibleDuPanVise(p.combatId, (pan) => textes.pan?.(pan) ?? (pan.ca === null ? "" : `CA ${pan.ca} · PV ${pan.restants}/${pan.pv}`)) : []),
          ...toutesLesCibles,
        ],
    ...(soi ? { cibleImposee: soi } : {}),
    // Un jet d'attaque garde l'avantage au choix dans l'outil.
    avantageLibre: p.kind === "attack" || p.kind === "spell_attack",
    ...(pastillesDuJet.length > 0 ? { pastilles: pastillesDuJet } : {}),
    ...(zoneDuSort ? { ciblesMultiples: (premiere: string) => cocheesDOffice(p, zoneDuSort, premiere), epargnePar: [PASTILLE_EPARGNE, `${PREFIXE_METAMAGIE}careful`] } : {}),
    // V4-151 : plusieurs cibles cochées à la main, sans zone (la seconde cible du Verbe de la création).
    ...(!zoneDuSort && p.ciblesMax !== undefined && p.ciblesMax > 1 ? { ciblesMultiples: (premiere: string) => [premiere], ciblesMax: p.ciblesMax } : {}),
    // V4-161 : l'abri du plan pour une attaque du MJ dont l'attaquant et la cible ont un jeton.
    ...(!p.joueur && p.obstacles !== undefined && (p.kind === "attack" || p.kind === "spell_attack")
      ? {
          abri: (cibleId: string): CoverLevel | null => {
            const acteurId = ligneDeLActeur(p);
            return acteurId ? abriLuSurLePlan(p.obstacles ?? [], p.participants, acteurId, cibleId) : null;
          },
        }
      : {}),
    // V4-161 (limite comblée) : la joueuse voit l'abri en aperçu, depuis sa vue du combat ; le serveur relit le plan au jet.
    ...(p.joueur && p.obstacles !== undefined && p.acteur.kind === "character" && (p.kind === "attack" || p.kind === "spell_attack")
      ? (() => {
          const vue = p.joueur;
          const entite = p.acteur.entityId;
          return {
            abriFige: true,
            abri: (cibleId: string): CoverLevel | null => {
              const moi = vue.find((x) => x.entityId === entite);
              return moi ? abriLuSurLePlanJoueur(p.obstacles ?? [], vue, moi.id, cibleId) : null;
            },
          };
        })()
      : {}),
    lancer: async (cibleId, options) => {
      if (!cibleId) return null;
      const cible = participants.find((x) => x.id === cibleId);
      const nomCible = cible?.label ?? p.joueur?.find((x) => x.id === cibleId)?.label ?? (cibleId === cibleDuPanVise(p.combatId, () => "")[0]?.id ? (panVise()?.label ?? "") : "");

      /** V4-173 (esquisse 2A) : une pastille par autre créature à 1,5 m ; un appui ouvre la même arme sur elle, `hordeBreaker` posé. */
      const ouverturesDuBriseur = (demande: DemandeJetCible, cibleInitiale: string): { ouvertures: OuvertureDeJet } | null => {
        const arme = p.action;
        if (!p.rodeur?.briseur || demande.kind !== "attack" || demande.action.kind !== "weapon" || arme.kind !== "weapon" || arme.hordeBreaker) return null;
        const choix = creaturesAutour(creaturesDeLaDemande(p), cibleInitiale, RAYON_BRISEUR_M).map((c) => ({
          id: c.id,
          libelle: c.label,
          cibleId: c.id,
          preReglage: preReglageCible({ ...p, action: { ...arme, hordeBreaker: true }, pastilles: undefined, rodeur: { ...p.rodeur!, briseur: false } }),
        }));
        return choix.length > 0 ? { ouvertures: { titre: p.rodeur.briseurTitre, choix } } : null;
      };

      const pastillesDesDegats = (action: DemandeJetCible["action"], cibleInitiale: string): PastilleDeJet[] | undefined => {
        if (action.kind !== "weapon") return undefined;
        const brutal = action.brutal ? (p.pastillesCoupBrutal ?? []) : [];
        const proie: PastilleDeJet[] = !p.rodeur?.proieSuperieure
          ? []
          : creaturesAutour(creaturesDeLaDemande(p), cibleInitiale, RAYON_PROIE_M).map((c, i) => ({
              id: `${PREFIXE_PROIE}${c.id}`,
              libelle: c.label,
              groupe: "proie",
              ...(i === 0 ? { titreGroupe: p.rodeur!.proieTitre } : {}),
            }));
        // V4-189 (esquisse A) : « Assommer », aux dégâts d'un coup d'arme de corps à corps.
        const assommer: PastilleDeJet[] = p.arme && !p.arme.donnees.isRanged && textes.tir ? [{ id: PASTILLE_ASSOMMER, libelle: textes.tir.assommer }] : [];
        const toutes = [...brutal, ...techniquesPourLaFrappe(p.pastillesDuMoine, action), ...proie, ...assommer];
        return toutes.length > 0 ? toutes : undefined;
      };

      /** Un jet ciblé : le serveur lance, tranche et applique ; on affiche ses dés, et la suite qu'il propose. */
      const executer = async (demande: DemandeJetCible, options2: { avantage?: AdvantageState; critique?: boolean; jeton?: string | null; sournoise?: boolean; vingt?: boolean; tableDice?: readonly DeSaisiUi[]; cover?: "none" | "half" | "three_quarters" }): Promise<SortieJet> => {
        try {
          // Une joueuse : le critique des dégâts vient du jeton signé à la touche, jamais d'elle.
          const reponse = p.joueur
            ? await lancerJetCibleJoueur(p.campaignId, p.combatId, corpsJetJoueur(demande, options2), textes.erreurJet)
            : await lancerJetCible(p.campaignId, p.combatId, corpsJetCible(demande, options2), textes.erreurJet);
          p.apresJet();
          const sortie: SortieJet = {
            ...sortieDepuisJetCible(reponse, demande.kind, { acteur: p.nomActeur, cible: nomCible, libelle: textes.libelle }),
            // V4-147 : ce que le jet a fait bouger s'annonce à la table (l'outil de dés ouvre la fenêtre).
            ...(reponse.annonces && reponse.annonces.length > 0 ? { annonces: reponse.annonces, combatId: p.combatId } : {}),
            // V4-118 (H4, esquisse A) : la réserve d'un sort de zone se répartit sous le résultat.
            ...(reponse.reserve && p.acteur.kind === "character" ? { reserve: { reserve: reponse.reserve, lanceurEntityId: p.acteur.entityId } } : {}),
            // V4-173 (esquisse 2A) : Briseur de hordes, sous le résultat d'une attaque à l'arme.
            ...(ouverturesDuBriseur(demande, cibleId) ?? {}),
          };
          // V4-134 (esquisse 2A) : une attaque de sort ratée propose la relance de Sort ciblé, une fois, sans nouvel emplacement.
          if (p.relanceCiblee && demande.kind === "spell_attack" && demande.action.kind === "spell" && !demande.action.seekingReroll && reponse.verdict === "miss") {
            const sort = demande.action;
            const relance: DemandeJetCible = { ...demande, action: { kind: "spell", spellKey: sort.spellKey, slotLevel: sort.slotLevel, seekingReroll: true } };
            return { ...sortie, suite: { libelle: p.relanceCiblee, lancer: () => executer(relance, { avantage: options2.avantage }) } };
          }
          const degats = demandeDegatsApres(reponse);
          if (!degats) {
            // V4-197 : le sort est joué (soin, sauvegarde, dégâts lancés) ; la fiche propose ce qu'il déclenche.
            const suiteDuSort = demande.action.kind === "spell" && p.suiteDuSort ? p.suiteDuSort({ creatures: creaturesDeLaDemande(p), acteurId: ligneDeLaLanceuse(p), parDefaut: cibleId }) : undefined;
            return suiteDuSort ? { ...sortie, suite: suiteDuSort } : sortie;
          }

          const lancerDegats = (choix?: { des?: readonly DeSaisiUi[]; pastilles?: readonly string[] }) => {
            const desSaisis = choix?.des;
            return executer({ ...degats.demande, action: avecPastilles(degats.demande.action, choix?.pastilles) }, { ...(desSaisis && desSaisis.length > 0 ? { tableDice: desSaisis } : {}), critique: degats.critique, jeton: degats.jeton, ...(degats.sournoise !== undefined ? { sournoise: degats.sournoise } : {}), ...(degats.vingt ? { vingt: true } : {}) });
          };
          // La grille de l'outil passe aux dés des dégâts quand la suite est lancée.
          const preReglage = preReglageCible({
            ...p,
            titre: p.titreDegats,
            kind: "damage",
            action: degats.demande.action,
            touche: false,
            critique: degats.critique,
            avantageInitial: undefined,
            // V4-130 (esquisse B) : le Coup brutal pris au jet propose ses effets ici, après la touche.
            // V4-173 (esquisse 3A) : la Proie supérieure, une pastille par autre créature à 9 m de la cible ; V4-172 (esquisse 2A) : les techniques du moine que la frappe permet.
            pastilles: pastillesDesDegats(degats.demande.action, cibleId),
          });
          const suite: SuiteDeJet = { libelle: textes.lancerDegats(p.formule), lancer: lancerDegats, preReglage };
          if (validationMjRequise(p.acteur, cible)) {
            // Un monstre touche un joueur : le MJ valide la touche ou la fait échouer, sans rien lancer ni écrire.
            return {
              ...sortie,
              suite: { ...suite, libelle: textes.validerDegats, refus: { libelle: textes.faireEchouer, sortie: sortieSansDes(p.nomActeur, textes.refusMj) } },
            };
          }
          return { ...sortie, suite };
        } catch (e) {
          if (e instanceof ErreurInitiative) throw new ErreurLancer(e.message);
          throw e;
        }
      };

      const autres = options.autresCibles?.filter((id) => id !== cibleId) ?? [];
      const action = avecPastilles(p.action, options.pastilles);
      // V4-144 : à plusieurs cibles, l'épargne nomme les créatures protégées ; le serveur vérifie le nombre permis.
      const protegees = autres.length > 0 && action.kind === "spell" ? (options.protegees ?? []) : [];
      const avecEpargne = protegees.length > 0 && action.kind === "spell" ? { ...action, protectedIds: [...protegees] } : action;
      const depuis = sortCible ? depuisCoche(options.pastilles) : undefined;
      const attirePar = p.kind === "attack" ? attireParCoche(options.pastilles) : undefined;
      return executer({ kind: p.kind, acteur: p.acteur, action: avecEpargne, cibleId, ...(autres.length > 0 ? { autresCibleIds: autres } : {}), ...(depuis ? { depuis } : {}), ...(attirePar ? { attirePar } : {}) }, { avantage: options.avantage, critique: p.critique, ...(options.desDeLaTable && options.desDeLaTable.length > 0 ? { tableDice: options.desDeLaTable } : {}), ...(options.cover && !p.joueur && (p.kind === "attack" || p.kind === "spell_attack") ? { cover: options.cover } : {}) });
    },
  };
}
