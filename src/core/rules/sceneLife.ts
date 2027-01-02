import { villeApresLaCatastrophe } from "./catastrophe";
import { villeGouvernee } from "../fonctions/gouvernement";
import { doctrineEnBref } from "@/src/i18n/doctrineFr";
import { phraseDeLaDepense, phraseDeLImpot, phraseDesArmesIci } from "../../i18n/financesFr";
import { direLaFoi, direLesEcarts, foiDeLaPersonne } from "../worldgen/courants";
import { seCacheIci } from "../worldgen/enversEnVille";
import { degreDuCulte } from "../worldgen/lieuxDeCulte";
import { DEGRES, SUPPLIQUE } from "../worldgen/contestation";
import { NOM_DU_DEGRE } from "../worldgen/direLaContestation";
import { phraseDeLaDiplomatie } from "../worldgen/diplomatieEnVille";
import { direLaCause, direLeRegimeDIci } from "../worldgen/politiqueEnVille";
import { troneSuIci } from "../worldgen/troneEnVille";
import { direLaPuissance, direLaTerreMarquee, PHRASE_DE_LA_MAGIE, PRATIQUANTS_POUR_MILLE } from "../worldgen/puissances";
import { nouvellesEnAvance, phraseDeLIgnorance, type NouvelleEnAvance } from "../worldgen/nouvelles";
import { paroleDIci, retardDuTu, type ParoleDIci } from "../worldgen/paroleEnVille";
import { phraseDuTrone, phraseDuTrouble } from "../worldgen/succession";
import { ageDeLOccupant, especeDe, temoinsParmi } from "../worldgen/history/temoins";
import { RUINES_DE_TERRE } from "../worldgen/milieu";
import { z } from "zod";
import type { SceneState } from "./scene";
import { zSettlementBlockData, type SettlementBlockData, type SettlementHistoryPresent } from "../schemas/blocks/settlement";
import { attachedPeople, materializeOccupants, OCCUPANT_PLACE_TYPES, type Occupant, type OccupantPlaceType, type PresentOccupant, type WikiWorker } from "../worldgen/occupants";
import { metierDeLOccupant, occupantId, occupantLabel, occupantRoom, occupantTrait, presenceDiff } from "../worldgen/placePresence";
import { agendaDesVies, travailleursApres, vientDuFil } from "../worldgen/viesDansLeLieu";
import { conditionDuFil, filDe } from "../worldgen/filDeVie";
import type { ViesSuivies } from "../worldgen/filDeVieEtat";
import { enHeures, enInstant, estPassee, zLigneAgenda, type LigneAgenda } from "../worldgen/agenda";
import { direLEvenement, eventPhrase, eventsAt, perceivedBy, sentenceEnds, villeDEvenements, type CityEvent, type EventCity } from "../worldgen/events";
import { decouvertesDues, phraseDeDecouverte, resoudreVol, tentativesDeVol, DECOUVERTES_MAX, type TentativeDeVol } from "../worldgen/pickpocket";
import type { RepereDeLAnnee } from "../worldgen/passages";
import type { Currency, CurrencyDelta } from "./currency";
import { amitieDansLaVille, phraseDesMoeurs, type Mores } from "../worldgen/moeurs";
import { deriveSeed } from "../worldgen/seed";
import type { GesteDeFete } from "../worldgen/culture/fetes";
import { coutumesMarquantes, coutumesVivantes, echoppesFermees, tenueDe } from "../worldgen/coutumesEnVille";
import { tenueDeLaVille } from "../worldgen/culture/tenue";
import { GESTE_DE_FETE_FR } from "../../i18n/cultureFr";
import { phraseDeLaCoutume, phraseDeLaTenueDe, phraseDeLaTenueDIci } from "../../i18n/coutumesFr";
import { loiDeLaVille, phraseDeLaGarde, phraseDesPeines } from "../worldgen/loi";
import { direLAccueil } from "../../i18n/foiEnVueFr";
import { commentOnTient } from "./foiEnVue";
import { phraseDeLAffaire } from "../reputation/justice";
import type { Langue } from "../worldgen/langue";
import { direLaMarque, direLePasse, passeViolent, phraseDeLaViolence, violenceDeLaVille, type ReglagesDeViolence } from "../worldgen/violenceEnVille";
import { QUARTIERS } from "../economie/logement";
import type { WardKind } from "../worldgen/ville/quartiers";
import { bandeQuiRecrute, conditionDe, DANS_LE_BESOIN, estAdulte, graineDeLaCondition, pentesDe, phraseDeLaCondition, pression, psycheCalculee, volerait, type Aisance, type Condition, type PersonneDeCondition, type PsycheDeCondition, personneDeSociete } from "../worldgen/condition";
import type { InstitutionPresente } from "../worldgen/societe";
import { classeDeLaPersonne, direLAppartenance, estCachee, institutionDeLaPersonne, phraseDeLaSociete } from "../worldgen/societeEnVille";
import type { Classe } from "../worldgen/societe";
import { estAdulteDIntimite, maturiteParDefaut, phraseDeLaSituation, phraseDeLIntime, situationAuSecret, situationIntimeDe, type PersonneIntime } from "../worldgen/intimeEnVille";
import { direLeStatut, phraseDeLaServitude, statutDeLaPersonne } from "../worldgen/servitudeEnVille";
import { ageAdulte, VIE_DE_REFERENCE } from "../worldgen/longevite";
import { usagesDesTraces, type TracePresente } from "../worldgen/reponses";
import { effectiveEquilibrium, initialRegime, REGIME_AGGREGATES, type RegimeValues } from "../worldgen/regime";

/**
 * V3.2-31 — La vie du lieu dans la scène (`specs/vie-du-monde.md` §5, §9).
 *
 * Quand la scène est posée dans un lieu dont on sait le type (une auberge,
 * un temple), le moteur y range ce qu'il faut pour calculer qui s'y trouve :
 * la ville en agrégat et les PNJ du wiki qui y travaillent (`works_at`). Ces
 * entrées sont lues une fois, au changement de lieu ; ensuite, chaque fois
 * que l'horloge avance (`advanceSceneTime`), la présence est recalculée sans
 * aucune requête : c'est une fonction pure de l'heure (ADR 0115).
 *
 * Les personnes calculées entrent dans la scène comme les autres : une
 * esquisse (`calc-<graine>`, un libellé sans nom) ou, pour un PNJ du wiki,
 * un présent. Le moteur ne fait sortir que celles qu'il a fait entrer
 * (`computed`) : quelqu'un ajouté à la main au panneau reste.
 *
 * Ce que le personnage voit changer dans SA pièce devient une nouvelle
 * (`news`) : elle part à l'IA comme fait établi au tour suivant (§9), puis
 * elle est marquée dite.
 *
 * Module PUR. N'importe de `scene.ts` que des types, pour que `scene.ts`
 * puisse l'appeler depuis `advanceSceneTime` sans dépendance circulaire.
 */

export const NEWS_KEPT = 20;
/** Les lignes d'agenda gardées dans la scène : les plus proches d'abord. */
export const AGENDA_KEPT = 60;

export interface SceneNews {
  /** Identifiant dans la scène : une entité, ou `calc-<graine>`. */
  id: string;
  /** Le libellé d'une esquisse au moment du fait ; `null` pour une entité, que le serveur nomme comme le joueur la connaît. */
  name: string | null;
  /** V3.2-34 : `event`, un événement de la ville que le personnage a vu ; `name` porte alors sa phrase. */
  change: "arrive" | "leave" | "event";
  told: boolean;
  /** V4-379 : le genre d'événement (`events.ts`), pour savoir qui la nouvelle sert ou blesse. */
  genre?: string;
}

export interface SceneLife {
  /** Le lieu pour lequel ces entrées ont été lues ; ailleurs, elles ne valent rien. */
  locationId: string;
  placeType: OccupantPlaceType;
  settlement: SettlementBlockData;
  workers: WikiWorker[];
  /**
   * V3.2-32 : l'agenda de la partie qui touche ce lieu ou ses gens (rendez-vous,
   * états), lu au changement de lieu et complété quand le moteur inscrit un
   * rendez-vous : la présence se recalcule toujours sans requête.
   */
  agenda: LigneAgenda[];
  /**
   * V3.2-34 : les agrégats du régime de la ville cette semaine (bloc `regime`,
   * secret du MJ, jamais envoyé au client) ; `null` : l'équilibre de départ
   * tiré de la ville (`initialRegime`).
   */
  regime: RegimeValues | null;
  /** V3.2-38 : la page de la ville dont vient `settlement` (ses notables en dépendent) ; absente pour une ville lue dans l'infobox seule. */
  cityId?: string;
  /** V4-215 : où tombe l'année au lieu, lu une fois du calendrier, quand la ville a ses passages (foire, pèlerinage). */
  annee?: RepereDeLAnnee;
  /** V4-351 : le quartier du lieu et ceux de la ville, lus sur son plan ; seulement là où les services suivent la ville. */
  quartiers?: { ici: WardKind | null; ville: WardKind[] };
  /** Les personnes que le moteur a fait entrer, avec la pièce qu'il leur a donnée. */
  computed: { id: string; room: string | null }[];
  news: SceneNews[];
}

export const zSceneLife = z.object({
  locationId: z.string().min(1),
  placeType: z.enum(OCCUPANT_PLACE_TYPES),
  settlement: zSettlementBlockData,
  workers: z.array(z.object({ entityId: z.string().min(1), archetype: z.string().min(1).optional(), seed: z.number().int().min(0).max(0xffffffff).optional(), lost: z.enum(["gone", "regular"]).optional() })).max(40),
  agenda: z.array(zLigneAgenda).max(AGENDA_KEPT).default([]),
  regime: z
    .object(Object.fromEntries(REGIME_AGGREGATES.map((a) => [a, z.number().int().min(-100).max(100)])) as Record<(typeof REGIME_AGGREGATES)[number], z.ZodNumber>)
    .nullable()
    .default(null),
  cityId: z.string().min(1).optional(),
  annee: z.object({ longueur: z.number().positive(), decalage: z.number() }).optional(),
  quartiers: z.object({ ici: z.enum(QUARTIERS).nullable(), ville: z.array(z.enum(QUARTIERS)).max(QUARTIERS.length) }).optional(),
  computed: z.array(z.object({ id: z.string().min(1), room: z.string().min(1).max(80).nullable() })).max(80),
  news: z
    .array(z.object({ id: z.string().min(1), name: z.string().min(1).max(300).nullable(), change: z.enum(["arrive", "leave", "event"]), told: z.boolean(), genre: z.string().min(1).max(60).optional() }))
    .max(NEWS_KEPT),
});

function pieceDuPersonnage(scene: SceneState): string | null {
  return scene.room && scene.room.locationId === scene.locationId ? scene.room.name : null;
}

/** Qui le personnage voit : les présents et esquisses de sa pièce (même règle que `presentsIci`). */
function visibles(scene: SceneState): Map<string, string> {
  const ici = pieceDuPersonnage(scene);
  const estIci = (room: string | null | undefined) => room === undefined || room === ici;
  const vus = new Map<string, string>();
  for (const p of scene.present) if (estIci(p.room)) vus.set(p.entityId, "");
  for (const s of scene.sketches) if (estIci(s.room)) vus.set(s.id, s.name);
  return vus;
}

interface Calcule {
  id: string;
  room: string | null;
  entityId?: string;
  name: string;
  trait: string;
}

function calculer(scene: SceneState, life: SceneLife): Calcule[] {
  const moment = { day: scene.time.day, hour: scene.time.hour };
  const agenda = life.agenda ?? [];
  const attaches: Calcule[] = materializeOccupants(life.settlement, { key: life.locationId, type: life.placeType }, moment, life.workers, agenda, life.annee).map((o) => ({
    id: occupantId(o),
    room: occupantRoom(o, o.at),
    ...(o.entityId ? { entityId: o.entityId } : {}),
    name: occupantLabel(o, especeDe(o, life.settlement.history_present?.species)?.name),
    trait: occupantTrait(o),
  }));
  // V3.2-32 : un PNJ du wiki qui a rendez-vous ici, sans y être attaché, vient pour la durée du rendez-vous.
  const maintenant = enHeures(moment);
  const deja = new Set(attaches.map((c) => c.entityId ?? c.id));
  const visiteurs: Calcule[] = [];
  for (const l of agenda) {
    if (l.kind !== "agenda" || l.placeId !== life.locationId || !("entityId" in l.who)) continue;
    if (l.startsAt > maintenant || (l.endsAt !== null && maintenant >= l.endsAt) || deja.has(l.who.entityId)) continue;
    // Un état (prison, fuite) l'emporte sur le rendez-vous, comme dans `position()`.
    const empeche = agenda.some((e) => e.kind !== "agenda" && "entityId" in e.who && e.who.entityId === (l.who as { entityId: string }).entityId && e.startsAt <= maintenant && (e.endsAt === null || maintenant < e.endsAt));
    if (empeche) continue;
    deja.add(l.who.entityId);
    visiteurs.push({ id: l.who.entityId, entityId: l.who.entityId, room: null, name: "", trait: "" });
  }
  return [...attaches, ...visiteurs];
}

/** Garde les lignes encore valables, les plus proches d'abord, dans la limite de la scène. */
export function agendaUtile(lignes: readonly LigneAgenda[], maintenant: { day: number; hour: number }): LigneAgenda[] {
  return lignes
    .filter((l) => !estPassee(l, maintenant))
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, AGENDA_KEPT);
}

/**
 * V3.2-32 — Le moteur vient d'inscrire une ligne d'agenda : la scène la garde
 * et recalcule la présence (sans nouvelle : le changement se verra quand
 * l'heure viendra).
 */
export function inscrireDansLaVie(scene: SceneState, ligne: LigneAgenda): SceneState {
  const life = scene.life;
  if (!life) return scene;
  return { ...scene, life: { ...life, agenda: agendaUtile([...(life.agenda ?? []), ligne], scene.time) } };
}

/**
 * Range la vie du lieu dans la scène et fait entrer ceux qui y sont à cette
 * heure, sans nouvelle : arriver quelque part, c'est trouver les gens déjà
 * là, pas les voir entrer. Sans type de lieu connu, retire la vie : la
 * présence reste celle posée à la main, comme avant ce ticket.
 */
export function poserLaVie(
  scene: SceneState,
  entrees: { placeType: OccupantPlaceType; settlement: SettlementBlockData; workers: WikiWorker[]; agenda?: LigneAgenda[]; regime?: RegimeValues | null; cityId?: string | null; annee?: RepereDeLAnnee; quartiers?: SceneLife["quartiers"] } | null
): SceneState {
  const sansVie = { ...scene };
  delete sansVie.life;
  if (!entrees) return sansVie;
  const { cityId, ...reste } = entrees;
  // V4-298 : ses lois y sont en vigueur ; tout ce qui lit la ville les lit.
  if (cityId) reste.settlement = villeGouvernee(reste.settlement, scene.gouvernements?.[cityId]);
  // V5-41 : la ville frappée a perdu des gens, et ceux qu'on y connaissait n'ouvrent plus leur porte.
  const frappee = reste.settlement.siteId ? scene.catastrophes?.[reste.settlement.siteId] : undefined;
  if (frappee) {
    reste.settlement = villeApresLaCatastrophe(reste.settlement, frappee);
    reste.workers = reste.workers.filter((w) => !frappee.tombes.includes(w.entityId));
  }
  const life = avecLesVies({ locationId: scene.locationId, ...reste, ...(cityId ? { cityId } : {}), agenda: agendaUtile(entrees.agenda ?? [], scene.time), regime: entrees.regime ?? null, computed: [], news: [] }, scene);
  return appliquer({ ...sansVie, life }, life, { nouvelles: false });
}

/** V4-274 — le lieu, tel que les vies suivies l'ont laissé : qui n'y travaille plus, qui n'est plus en ville. */
function avecLesVies(life: SceneLife, scene: SceneState): SceneLife {
  if (!scene.vies && !life.workers.some((w) => w.lost)) return life;
  const siens = new Set([...(scene.vies?.gens ?? []).filter((v) => v.lieu === life.locationId).map((v) => v.id), ...life.workers.map((w) => w.entityId), ...life.agenda.flatMap((l) => ("entityId" in l.who ? [l.who.entityId] : []))]);
  const etats = agendaDesVies(scene.vies, enHeures(scene.time), siens);
  // Les états d'abord : une personne qui a quitté la ville ne vient pas à son rendez-vous.
  return { ...life, workers: travailleursApres(life.workers, scene.vies, life.locationId), agenda: [...etats, ...life.agenda.filter((l) => !vientDuFil(l))].slice(0, AGENDA_KEPT) };
}

/** V4-274 — les vies de la ville viennent d'avancer : la présence suit, sans qu'on voie personne sortir. */
export function presenceApresLesVies(scene: SceneState): SceneState {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId || scene.activeCombatId) return scene;
  return appliquer(scene, avecLesVies(life, scene), { nouvelles: false });
}

/**
 * Recalcule la présence à l'heure de la scène. Rien en combat (on ne fait
 * pas sortir un adversaire parce que l'heure tourne), rien si la vie a été
 * lue pour un autre lieu.
 */
export function rafraichirLaVie(scene: SceneState, depuis?: { day: number; hour: number }): SceneState {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId || scene.activeCombatId) return scene;
  const vecue = depuis ? vivreLesHeures(scene, life, depuis) : scene;
  return appliquer(vecue, vecue.life ?? life, { nouvelles: true });
}

/** Au-delà de deux heures passées d'un coup (un somme, une longue tâche), le personnage ne voit que la dernière. */
const HEURES_VUES_MAX = 2;

/** La ville du lieu, pour les événements. */
export function villeDe(life: SceneLife): EventCity {
  return villeDEvenements(life.settlement, life.annee);
}

export function regimeDeLaVie(life: SceneLife): RegimeValues {
  return life.regime ?? effectiveEquilibrium(initialRegime(life.settlement));
}

/** V4-347 — les voix de la ville où la scène se tient ; `null` hors d'une ville, ou au réglage `parole` simple. `fete` : une fête s'y tient ce jour. */
export function paroleDeLaScene(scene: Pick<SceneState, "life" | "locationId" | "delaisDeNouvelles">, fete = false): ParoleDIci | null {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? paroleDIci(scene.life.settlement, regimeDeLaVie(scene.life), { cityId, delais: scene.delaisDeNouvelles, fete }) : null;
}

/** Ce que le personnage sait et que la ville ignore encore ; ce qu'elle tait lui parvient au double de son délai (V4-347). */
export function enAvanceIci(scene: SceneState, parole: ParoleDIci | null = paroleDeLaScene(scene)): NouvelleEnAvance[] {
  return nouvellesEnAvance({ sues: scene.nouvellesSues, delais: scene.delaisDeNouvelles, cityId: villeDeLaScene(scene), heure: scene.time.day * 24 + scene.time.hour, retard: (n) => retardDuTu(n.key, n.cityId, parole) });
}

/** V4-35 — les mœurs de la ville où la scène se tient ; rien en route, ou dans un monde sans mœurs. */
function moeursDuLieu(scene: SceneState): Mores | undefined {
  return scene.life?.locationId === scene.locationId ? scene.life.settlement.history_present?.mores : undefined;
}

/**
 * V4-35 — l'axe amitié d'un présent envers le personnage : ce qu'il en pense
 * (`connue`), plus l'accueil que sa ville fait aux étrangers, tant qu'aucun
 * vrai lien n'est fait. Une personne à gages ou un compagnon n'est pas un
 * habitant qui reçoit : son attitude reste la sienne.
 */
export function amitieDansLaScene(scene: SceneState | null, personne: string, connue: number | null): number | null {
  if (scene === null) return connue;
  const aGages = Object.values(scene.gages ?? {}).some((gens) => gens.some((g) => g.entityId === personne));
  const suit = [...Object.values(scene.compagnons ?? {}), ...Object.values(scene.familiers ?? {})].some((c) => c.entityId === personne);
  const membre = Object.values(scene.compagnies ?? {}).some((c) => c.membres.some((m) => m.entityId === personne));
  if (aGages || suit || membre) return connue;
  const abord = amitieDansLaVille(connue, moeursDuLieu(scene), personne);
  if (!scene.coutumes) return abord;
  // V4-271 : un hôte garde le personnage en amitié ; ailleurs, l'usage bafoué jette un froid qui passe.
  const siennes = Object.values(scene.coutumes);
  if (siennes.some((c) => c.hotes.some((h) => h.entityId === personne))) return Math.max(PLANCHER_DE_L_HOTE, abord ?? 0);
  const cityId = villeDeLaScene(scene);
  const froid = cityId === null ? 0 : Math.max(0, ...siennes.map((c) => { const f = c.villes[cityId]?.froid; return f && f.jusqua > scene.time.day ? f.force : 0; }));
  return froid > 0 ? Math.max(-100, (abord ?? 0) - froid) : abord;
}
const PLANCHER_DE_L_HOTE = 20;

/** V4-37 — la langue de la ville où l'on est, pour nommer une personne qu'on y croise ; rien en route, ni dans un monde plus ancien. */
export function langueDuLieu(scene: SceneState | null): Langue | null {
  return (scene !== null && scene.life?.locationId === scene.locationId && scene.life.settlement.history_present?.tongue) || null;
}

/** V4-35 — les mœurs de la ville pour la narration, à part, réservées au MJ : le récit les montre par les gens. */
export function secretDesMoeurs(scene: SceneState | null): { name: string; text: string }[] {
  const mores = scene === null ? undefined : moeursDuLieu(scene);
  const phrase = mores === undefined ? null : phraseDesMoeurs(mores);
  return phrase === null ? [] : [{ name: "Mœurs de la ville", text: `La ville est ${phrase}. Cela se voit à la conduite des gens d'ici ; montre-le par leurs gestes, sans l'expliquer.` }];
}

/** V4-44 — le trône dont la ville dépend, réservé au MJ : sa loi, et la régence ou la crise dont on parle. */
export function secretDuTrone(scene: SceneState | null): { name: string; text: string }[] {
  const page = scene !== null && scene.life?.locationId === scene.locationId ? scene.life.settlement.history_present?.throne : undefined;
  if (!page || scene === null) return [];
  // V4-325 : un trouble de l'année n'est su ici qu'après son délai de route depuis la capitale.
  const trone = troneSuIci(page, scene.delaisDeNouvelles, scene.life?.cityId ?? null, scene.time.day * 24 + scene.time.hour);
  const trouble = phraseDuTrouble(trone);
  return [{ name: "Le trône", text: `${phraseDuTrone(trone)}${trouble ? ` ${trouble} Les gens d'ici le savent, s'en inquiètent et prennent parti.` : " Tout le monde ici le sait ; n'en parle que si l'on y vient."}` }];
}

/** V4-277 — qui fait la loi ici et ce qu'on y conteste, réservé au MJ. Un murmure reste un murmure : on n'en parle qu'à mi-voix. */
export function secretDuPouvoir(scene: SceneState | null): { name: string; text: string }[] {
  const h = scene !== null && scene.life?.locationId === scene.locationId ? scene.life.settlement.history_present : undefined;
  const regime = direLeRegimeDIci(h);
  // V4-342 : ce qu'il prend, qui se bat pour lui, ce qu'il rend : le récit n'a pas à l'inventer.
  const f = h?.finances;
  const finances = f ? `${phraseDeLImpot(f)} ${phraseDesArmesIci(f)} ${phraseDeLaDepense(f)}` : "";
  if (!h || (regime === null && finances === "")) return [];
  const affaires = (h.politics?.contests ?? []).flatMap((c) => {
    const cause = direLaCause(c);
    return cause === null ? [] : [c.degree < SUPPLIQUE ? `À mi-voix seulement : ${cause[0]!.toLowerCase()}${cause.slice(1)}` : `Au grand jour (${NOM_DU_DEGRE[DEGRES[c.degree]!].toLowerCase()}) : ${cause[0]!.toLowerCase()}${cause.slice(1)}`];
  });
  return [{ name: "Le pouvoir", text: `${[regime, finances].filter(Boolean).join(" ")}${affaires.length > 0 ? ` ${affaires.join(" ")} Les gens d'ici prennent parti selon leur camp.` : ""} N'en parle que si l'on y vient.` }];
}

/** V4-279 — le pacte le plus frais du pays, et le corps de plusieurs pays qu'on trouve ici, réservés au MJ : une phrase chacun. */
export function secretDeLaDiplomatie(scene: SceneState | null): { name: string; text: string }[] {
  const texte = phraseDeLaDiplomatie(scene !== null && scene.life?.locationId === scene.locationId ? scene.life.settlement.history_present?.diplomacy : undefined);
  return texte === null ? [] : [{ name: "Le pays et ses voisins", text: `${texte} N'en parle que si l'on y vient.` }];
}

/**
 * V4-47 — la loi de la ville, sa garde et l'affaire du personnage, réservées
 * au MJ : ce que la garde fait, le moteur l'a décidé.
 */
export function secretDeLaLoi(scene: SceneState | null): { name: string; text: string }[] {
  const life = scene?.life;
  if (!scene || !life?.cityId || life.locationId !== scene.locationId) return [];
  const loi = loiDeLaVille(life.settlement, regimeDeLaVie(life));
  const affaire = phraseDeLAffaire(scene.justice?.[life.cityId]);
  return [
    { name: "La loi de la ville", text: `${phraseDesPeines(loi.peines)} ${phraseDeLaGarde(loi)} N'en parle que si l'on y vient ; la garde n'arrête et ne punit que quand un fait du tour le dit.` },
    ...(affaire ? [{ name: "Le personnage et la loi", text: affaire }] : []),
  ];
}

/** Au plus tant de nouvelles que l'on ignore ici, les plus fraîches. */
const NOUVELLES_DITES_AU_MJ = 3;

/** V4-46 — ce que le personnage a vu ailleurs et que la route n'a pas encore apporté ici : les présents ne peuvent pas le savoir. */
export function secretDesNouvelles(scene: SceneState | null): { name: string; text: string }[] {
  if (!scene?.life || scene.life.locationId !== scene.locationId) return [];
  return enAvanceIci(scene).slice(-NOUVELLES_DITES_AU_MJ).map((e) => ({ name: "Ce qu'on ignore ici", text: phraseDeLIgnorance(e) }));
}

/**
 * V4-36 — ce que la ville garde de ses crises passées, réservé au MJ : quatre
 * usages au plus, les plus vifs, sans ceux que la partie tient hors champ.
 */
export function secretDesTraces(scene: SceneState | null, themesDurs: boolean): { name: string; text: string }[] {
  const traces: readonly TracePresente[] = (scene !== null && scene.life?.locationId === scene.locationId && scene.life.settlement.history_present?.traces) || [];
  const usages = usagesDesTraces(traces, themesDurs);
  return usages.length === 0 ? [] : [{ name: "Lois et coutumes de la ville", text: `${usages.join(" ")} Ces usages se voient dans la vie des gens d'ici, sans qu'on les explique.` }];
}

/**
 * V4-41 — qui, parmi les présents, a vu de ses yeux un fait de l'histoire de
 * la ville : les gens calculés d'ici (personnel, habitués), et les PNJ du wiki
 * qui y travaillent et dont l'âge est connu. Réservé au MJ.
 */
export function secretDesTemoins(scene: SceneState | null, annee: number | null, pnj: readonly { entityId: string; name: string; age: number | null }[] = []): { name: string; text: string }[] {
  const life = scene?.life;
  const present = life && life.locationId === scene.locationId ? life.settlement.history_present : undefined;
  if (!scene || !life || !present?.memory) return [];
  return temoinsParmi(gensDIci(scene, life, present, pnj), present.memory, annee).map((t) => ({
    name: t.name,
    text: `Témoin, ${t.age} ans : a vu ici, de ses yeux, ${t.faits.map(([y, f]) => `${f} (an ${y})`).join(", ")}. En parle comme d'un souvenir, jamais comme d'une légende.`,
  }));
}

/** Une personne présente qui vit ici : son âge, et sa graine quand elle est née d'un calcul (une fiche écrite à la main n'en a pas). */
interface GensDIci {
  name: string;
  age: number;
  seed: number | null;
  people: string | null;
  /** Tient le lieu où il se trouve. */
  chef: boolean;
  archetype: string | null;
}

/** Les présents qui vivent ici : les gens calculés (personnel, habitués), et les PNJ du wiki qui y travaillent et dont l'âge est connu. */
function gensDIci(scene: SceneState, life: SceneLife, present: SettlementHistoryPresent, pnj: readonly { entityId: string; name: string; age: number | null }[]): GensDIci[] {
  const vus = visibles(scene);
  const moment = { day: scene.time.day, hour: scene.time.hour };
  const gens = materializeOccupants(life.settlement, { key: life.locationId, type: life.placeType }, moment, life.workers, life.agenda ?? []);
  const calcules = gens
    .filter((o) => !o.entityId && (o.role === "head" || o.role === "staff" || o.role === "regular"))
    .flatMap((o) => (vus.has(occupantId(o)) ? [{ name: vus.get(occupantId(o)) || occupantLabel(o), age: ageDeLOccupant(o, present.species), seed: o.seed, people: o.people, chef: o.role === "head", archetype: o.archetype }] : []));
  // Une fiche sans âge née d'une personne calculée garde l'âge que celle-ci avait.
  const graines = new Map(life.workers.map((w) => [w.entityId, w.seed]));
  const duWiki = pnj.flatMap((p) => {
    if (!graines.has(p.entityId)) return [];
    const o = graines.get(p.entityId) === undefined ? undefined : gens.find((g) => g.entityId === p.entityId);
    if (o && (o.role === "lodger" || o.role === "passing")) return [];
    const age = p.age ?? (o ? ageDeLOccupant(o, present.species) : null);
    return age === null ? [] : [{ name: p.name, age, seed: o?.seed ?? null, people: o?.people ?? null, chef: o?.role === "head", archetype: o?.archetype ?? null }];
  });
  return [...duWiki, ...calcules];
}

/** Au plus tant de présents dont le passé se dit en un tour, et tant de marques de la ville. */
const PASSES_DITS = 2;
const MARQUES_DITES = 2;
const STATUTS_DITS = 2;

/**
 * V4-50 (specs/histoire-du-monde.md §24) — la violence du lieu, réservée au
 * MJ : combien il y en a et d'où elle vient, ce qui a marqué la ville, et ce
 * que deux présents en portent. Le moteur a décidé des faits ; les réglages de
 * la partie disent seulement jusqu'où on les montre.
 */
export function secretDeLaViolence(scene: SceneState | null, annee: number | null, reglages: ReglagesDeViolence, pnj: readonly { entityId: string; name: string; age: number | null }[] = []): { name: string; text: string }[] {
  const life = scene?.life;
  const present = life && life.locationId === scene.locationId ? life.settlement.history_present : undefined;
  if (!scene || !life || !present) return [];
  const regime = regimeDeLaVie(life);
  const violence = violenceDeLaVille(life.settlement, regime, loiDeLaVille(life.settlement, regime), annee);
  const marques = (present.scars ?? []).slice(0, MARQUES_DITES).map((m) => direLaMarque(m, reglages));
  // V4-219 : ce que la loi du lieu fait de la servitude, et le statut de deux présents.
  const { bondage } = present;
  const adulteDe = (g: GensDIci) => especeDe({ people: g.people }, present.species)?.adult ?? ageAdulte(VIE_DE_REFERENCE);
  const gens = gensDIci(scene, life, present, pnj);
  const statuts = new Map(gens.flatMap((g) => {
    const statut = g.seed === null ? null : statutDeLaPersonne({ seed: g.seed, age: g.age, adulte: adulteDe(g), chef: g.chef }, life.settlement);
    return statut === null ? [] : [[g, statut] as const];
  }));
  const servitude = bondage === undefined || (bondage.share === 0 && bondage.market === "none") ? [] : [{ name: "La servitude dans la ville", text: phraseDeLaServitude(bondage, reglages) }];
  const passes = annee === null ? [] : gens.flatMap((g) => {
    if (g.seed === null || statuts.has(g)) return [];
    const adulte = adulteDe(g);
    const passe = passeViolent({ seed: g.seed, age: g.age, adulte, people: g.people }, life.settlement, violence, annee);
    return passe === null ? [] : [{ name: g.name, text: `Son passé, que cette personne ne dit pas d'elle-même : ${direLePasse(passe, reglages)} Cela se devine à un geste, un silence ou une colère.` }];
  });
  return [
    { name: "La violence dans la ville", text: `${phraseDeLaViolence(violence)} Montre-la par ce que les gens évitent ou tolèrent ; une agression n'a lieu que quand un fait du tour le dit.` },
    ...(marques.length > 0 ? [{ name: "Ce qui a marqué la ville", text: `${marques.join(" ")} Les murs, les noms des rues et les vieilles rancunes le rappellent encore.` }] : []),
    ...servitude,
    ...(bondage === undefined ? [] : [...statuts].slice(0, STATUTS_DITS).map(([g, statut]) => ({ name: g.name, text: `Son statut : ${direLeStatut(statut, bondage, reglages)}` }))),
    ...passes.slice(0, PASSES_DITS),
  ];
}

/** V4-221 — ce qu'une fiche du wiki dit d'une personne pour juger de sa condition. */
export interface FicheDeCondition {
  entityId: string;
  /** Son âge, s'il est connu. */
  age: number | null;
  /** L'archétype de sa fiche (choisi à la main, ou suggéré par son métier) ; `null` : celui de la place qu'elle tient ici. */
  archetype: string | null;
  psyche: PsycheDeCondition;
  /** Ce que les intrigues ont fait d'elle (`manqueDesIntrigues`). */
  ruinee?: boolean;
  demunie?: boolean;
  /** Sa dose lui manque en ce moment (V4-218). */
  enManque?: boolean;
}

const attachesDuLieu = (life: SceneLife, day: number): Occupant[] => attachedPeople(life.settlement, { key: life.locationId, type: life.placeType }, day, life.workers);

/** L'âge, sous la forme que la condition attend : un âge connu, face à l'âge adulte de son espèce. */
function ageDeCondition(age: number | null, people: string | null, life: SceneLife): Pick<PersonneDeCondition, "age" | "adulte"> {
  const adulte = especeDe({ people }, life.settlement.history_present?.species)?.adult ?? ageAdulte(VIE_DE_REFERENCE);
  return age === null ? { adulte } : { age, adulte };
}

/** La personne calculée d'une place du lieu, telle que la condition la lit. */
const personneDuLieu = (o: Occupant, life: SceneLife): PersonneDeCondition => ({
  seed: o.seed,
  archetype: o.archetype,
  chef: o.role === "head",
  ...ageDeCondition(ageDeLOccupant(o, life.settlement.history_present?.species), o.people, life),
});

/** La condition d'un PNJ du wiki dans la ville de la scène : une personne ancrée garde celle qu'elle avait avant d'avoir une page. */
export function conditionDuPnj(life: SceneLife, day: number, f: Omit<FicheDeCondition, "psyche"> & Partial<Pick<FicheDeCondition, "psyche">>, vies?: ViesSuivies): { personne: PersonneDeCondition; condition: Condition } {
  const place = attachesDuLieu(life, day).find((o) => o.entityId === f.entityId);
  const personne: PersonneDeCondition = {
    seed: life.workers.find((w) => w.entityId === f.entityId)?.seed ?? graineDeLaCondition(life.settlement, f.entityId),
    archetype: f.archetype ?? place?.archetype ?? null,
    chef: place?.role === "head",
    ...(f.ruinee ? { ruinee: true } : {}),
    ...(f.demunie ? { demunie: true } : {}),
    ...(f.enManque ? { enManque: true } : {}),
    ...ageDeCondition(f.age, place?.people ?? null, life),
  };
  const condition = conditionDe(personne, life.settlement);
  return apresSaVie({ personne, condition }, f.entityId, life, vies);
}

/** V4-274 : sa vie a avancé depuis la rencontre ; ce qu'elle est devenue l'emporte sur la photographie. */
function apresSaVie({ personne, condition }: { personne: PersonneDeCondition; condition: Condition }, id: string, life: SceneLife, vies: ViesSuivies | undefined): { personne: PersonneDeCondition; condition: Condition } {
  const vie = vies?.gens.find((v) => v.id === id);
  if (!vie) return { personne, condition };
  const etat = filDe(vie, vie.depuis, { ville: life.settlement, maux: [] }).etat;
  return { personne: { ...personne, archetype: etat.metier ?? personne.archetype }, condition: conditionDuFil(condition, etat) };
}

/** V4-318 — la classe d'un présent, fiche ou personne calculée, telle que la société de la ville la lit ; sans ville, d'après son métier seul. */
export function rangDuPresent(scene: SceneState, p: { id: string; archetype: string | null }): { classe: Classe; aisance: Aisance; archetype: string | null } {
  const life = scene.life?.locationId === scene.locationId ? scene.life : null;
  if (!life) return { classe: classeDeLaPersonne({ seed: 0, archetype: p.archetype, adulte: true }, "enough"), aisance: "enough", archetype: p.archetype };
  const graine = graineCalculee(p.id);
  const place = graine === null ? undefined : attachesDuLieu(life, scene.time.day).find((o) => o.seed === graine);
  const calculee = place ? personneDuLieu(place, life) : { seed: graine ?? 0, archetype: p.archetype };
  const { personne, condition } = graine === null ? conditionDuPnj(life, scene.time.day, { entityId: p.id, age: null, archetype: p.archetype }, scene.vies) : apresSaVie({ personne: calculee, condition: conditionDe(calculee, life.settlement) }, p.id, life, scene.vies);
  const { aisance } = condition;
  return { classe: classeDeLaPersonne(personneDeSociete(personne, life.settlement), aisance), aisance, archetype: personne.archetype };
}

/** Au plus tant de présents dont le manque se dit en un tour. */
const MANQUES_DITS = 2;

/**
 * V4-221 (specs/vie-du-monde.md §16) — les présents que le manque tient le
 * plus, réservés au MJ : ce qui se voit d'eux, la dette qu'ils cachent, et ce
 * que ce manque pourrait leur faire faire. `apparence` : l'aisance que montre
 * le personnage ; `enManque` : ceux à qui leur dose manque (V4-218). Une personne qu'on tient n'y est pas : son statut se dit déjà (V4-219).
 */
export function secretDeLaCondition(scene: SceneState | null, pnj: readonly (FicheDeCondition & { name: string })[], apparence: Aisance, enManque: ReadonlySet<string> = new Set()): { name: string; text: string }[] {
  const life = scene?.life;
  if (!scene || !life || life.locationId !== scene.locationId) return [];
  const vus = visibles(scene);
  const calcules = attachesDuLieu(life, scene.time.day)
    .filter((o) => !o.entityId && vus.has(occupantId(o)))
    .map((o) => {
      const personne = { ...personneDuLieu(o, life), enManque: enManque.has(occupantId(o)) };
      return { name: vus.get(occupantId(o)) || occupantLabel(o), ...apresSaVie({ personne, condition: conditionDe(personne, life.settlement) }, occupantId(o), life, scene.vies), psyche: psycheCalculee(o.seed) };
    });
  const duWiki = pnj.map((f) => ({ name: f.name, psyche: f.psyche, ...conditionDuPnj(life, scene.time.day, { ...f, enManque: enManque.has(f.entityId) }, scene.vies) }));
  return [...duWiki, ...calcules]
    .filter((x) => x.condition.statut !== "enslaved" && pression(x.condition) >= DANS_LE_BESOIN)
    .sort((a, b) => pression(b.condition) - pression(a.condition))
    .slice(0, MANQUES_DITS)
    .map((x) => ({
      name: x.name,
      text: [
        // V4-39 : sa classe, quand c'est celle qu'on tient à l'écart.
        classeDeLaPersonne(personneDeSociete(x.personne, life.settlement), x.condition.aisance) === "outcasts" ? "Cette personne est de celles qu'on tient à l'écart." : "",
        phraseDeLaCondition(x.condition, pentesDe(x.condition, x.psyche, life.settlement, !estAdulte(x.personne)), apparence, bandeQuiRecrute(life.settlement)),
      ]
        .filter((t) => t !== "")
        .join(" "),
    }));
}

/** V4-39 — l'institution de la ville dont est cette personne calculée ; quelqu'un qui passe n'est d'aucune. */
export function institutionDuPresent(life: SceneLife, o: Occupant): InstitutionPresente | null {
  if (o.role !== "head" && o.role !== "staff" && o.role !== "regular") return null;
  return institutionDeLaPersonne(personneDeSociete(personneDuLieu(o, life), life.settlement), life.settlement);
}

/** Au plus tant de présents dont l'appartenance se dit en un tour. */
const APPARTENANCES_DITES = 2;

/**
 * V4-39 (specs/histoire-du-monde.md §27) — ce qui tient la ville, réservé au
 * MJ : ses classes, ses institutions et ce qu'elles veulent, et qui, parmi les
 * présents, en est. Celle qui se cache se dit d'abord : on ne la devine pas.
 */
export function secretDeLaSociete(scene: SceneState | null, pnj: readonly { entityId: string; name: string; age: number | null }[] = []): { name: string; text: string }[] {
  const life = scene?.life;
  const present = life && life.locationId === scene.locationId ? life.settlement.history_present : undefined;
  if (!scene || !life || !present?.society) return [];
  const ville = phraseDeLaSociete(present.society, life.settlement);
  const gens = present.society.institutions.length === 0 ? [] : gensDIci(scene, life, present, pnj).flatMap((g) => {
    if (g.seed === null) return [];
    const x = institutionDeLaPersonne(personneDeSociete({ seed: g.seed, archetype: g.archetype, chef: g.chef, ...ageDeCondition(g.age, g.people, life) }, life.settlement), life.settlement);
    return x === null ? [] : [{ name: g.name, x }];
  });
  const cachees = (a: { x: InstitutionPresente }) => (estCachee(a.x.key) ? 0 : 1);
  return [
    ...(ville === "" ? [] : [{ name: "Ce qui tient la ville", text: ville }]),
    ...[...gens].sort((a, b) => cachees(a) - cachees(b)).slice(0, APPARTENANCES_DITES).map(({ name, x }) => ({ name, text: direLAppartenance(x) })),
  ];
}

/** Au plus tant de présents dont la foi se dit en un tour. */
const FOIS_DITES = 3;

/**
 * V4-52 (specs/histoire-du-monde.md §25) — ce qu'on croit ici, réservé au MJ :
 * les courants de la ville, ceux qui s'y cachent, et la foi de quelques
 * présents. Une foi cachée ne se dit jamais d'elle-même.
 */
export function secretDesFois(scene: SceneState | null, pnj: readonly { entityId: string; name: string; age: number | null }[] = []): { name: string; text: string }[] {
  const life = scene?.life;
  const present = life && life.locationId === scene.locationId ? life.settlement.history_present : undefined;
  const fois = present?.faiths ?? [];
  if (!scene || !life || !present || fois.length === 0) return [];
  const [premiere, ...autres] = fois;
  const usages = direLesEcarts(premiere!.ways);
  // V5-80 : ce qu'on pense ici de chacune, là où une foi se juge à ses rites.
  const loi = present.worship === 1 ? loiDeLaVille(life.settlement, regimeDeLaVie(life)) : null;
  const jugee = (f: (typeof fois)[number]): string => (loi && f.doctrine ? ` ; ${direLAccueil(commentOnTient(life.settlement, loi, { nom: f.name, faits: f.doctrine, ways: f.ways }))}` : "");
  const lignes = [
    `La foi la plus suivie : ${direLaFoi(premiere!)}${usages ? ` ; ${usages}` : ""}.`,
    ...[doctrineEnBref(premiere!)].filter((x) => x !== null),
    ...autres.map((f) => `${f.status === "hidden" ? "Pourchassé, on le pratique en cachette" : "Admis à côté"} : ${direLaFoi(f)}${f.ways.length > 0 ? ` ; ${direLesEcarts(f.ways)}` : ""}${jugee(f)}.`),
  ];
  // Seule une foi qui n'est pas celle de tout le monde vaut d'être dite.
  const personnes = autres.length === 0 ? [] : gensDIci(scene, life, present, pnj).flatMap((g) => {
    const f = g.seed === null ? null : foiDeLaPersonne(g.seed, fois);
    return f === null || f === premiere ? [] : [{ name: g.name, text: `Sa foi : ${direLaFoi(f)}.${f.status === "hidden" ? (seCacheIci(degreDuCulte(life.settlement, f) ?? "front") ? " Cette personne la cache, et risque gros si on l'apprend." : " La loi la pourchasse, et la garde ferme les yeux.") : ""}` }];
  });
  return [{ name: "Ce qu'on croit ici", text: `${lignes.join(" ")} Cela se voit aux gestes, aux fêtes et aux silences, jamais dans une leçon.` }, ...personnes.slice(0, FOIS_DITES)];
}

/** V4-49 — ce qu'une fiche du wiki dit d'une personne pour juger de sa situation intime. */
export interface FicheIntime {
  entityId: string;
  age: number | null;
  archetype: string | null;
  penchants: NonNullable<PersonneIntime["penchants"]>;
  style: PersonneIntime["style"];
  /** V4-331 : son genre, quand ses pronoms le disent. */
  genre?: "f" | "m";
  unionEcrite: "married" | "couple" | null;
  amourCache?: boolean;
}

const maturiteDe = (people: string | null, life: SceneLife): number => especeDe({ people }, life.settlement.history_present?.species)?.adult ?? maturiteParDefaut(life.settlement);

/** La ville où la scène se tient ; `null` en route, ou quand la vie du lieu n'est pas encore lue. */
export const villeDeLaScene = (scene: Pick<SceneState, "life" | "locationId">): string | null => (scene.life?.cityId && scene.life.locationId === scene.locationId ? scene.life.cityId : null);

/** La personne d'une fiche, telle que l'intime la lit : une personne ancrée garde l'âge et la graine qu'elle avait avant d'avoir une page. */
export function personneIntime(life: SceneLife, day: number, f: FicheIntime): PersonneIntime {
  const place = attachesDuLieu(life, day).find((o) => o.entityId === f.entityId);
  const seed = life.workers.find((w) => w.entityId === f.entityId)?.seed;
  return {
    seed: seed ?? graineDeLaCondition(life.settlement, f.entityId),
    age: f.age ?? (place && seed !== undefined ? ageDeLOccupant(place, life.settlement.history_present?.species) : null),
    adulte: maturiteDe(place?.people ?? null, life),
    archetype: f.archetype ?? place?.archetype ?? null,
    penchants: f.penchants,
    ...(f.genre ? { genre: f.genre } : {}),
    style: f.style,
    unionEcrite: f.unionEcrite,
    ...(f.amourCache ? { amourCache: true } : {}),
  };
}

/** Au plus tant de présents dont l'intime se dit en un tour. */
const INTIMES_DITS = 2;

/**
 * V4-49 (specs/histoire-du-monde.md §29) — l'intime du lieu, réservé au MJ :
 * les usages de la ville qui frappent, et les présents adultes que ces usages
 * gênent. Des faits sobres, les mêmes quel que soit le réglage « scènes
 * intimes » ; il dit seulement ce que le récit peut en montrer.
 */
export function secretDeLIntime(scene: SceneState | null, scenesIntimes: boolean, pnj: readonly (FicheIntime & { name: string })[] = []): { name: string; text: string }[] {
  const life = scene?.life;
  if (!scene || !life || life.locationId !== scene.locationId) return [];
  const usages = phraseDeLIntime(life.settlement);
  const vus = visibles(scene);
  const calcules = attachesDuLieu(life, scene.time.day)
    .filter((o) => !o.entityId && vus.has(occupantId(o)))
    .map((o) => ({ name: vus.get(occupantId(o)) || occupantLabel(o), personne: { seed: o.seed, age: ageDeLOccupant(o, life.settlement.history_present?.species), adulte: maturiteDe(o.people, life), archetype: o.archetype } }));
  const gens = [...pnj.map((f) => ({ name: f.name, personne: personneIntime(life, scene.time.day, f) })), ...calcules]
    .flatMap((g) => {
      const s = situationIntimeDe(g.personne, life.settlement);
      return s !== null && situationAuSecret(s) ? [{ name: g.name, s }] : [];
    })
    .sort((a, b) => Number(b.s.liaison !== null) - Number(a.s.liaison !== null))
    .slice(0, INTIMES_DITS);
  const ton = scenesIntimes ? "" : " À dire sobrement, sans rien montrer.";
  return [
    ...(usages === null ? [] : [{ name: "Les couples et les unions dans la ville", text: `${usages} Cela se voit à ce que les gens montrent ou cachent.${ton}` }]),
    ...gens.map(({ name, s }) => ({ name, text: `${phraseDeLaSituation(s)} Cette personne n'en parle pas d'elle-même.${ton}` })),
  ];
}

/** V4-271 — au plus tant de présents dont la tenue se dit. */
const TENUES_DITES = 2;
/** V4-271 — la fête du jour dans la ville de la scène, lue au premier tour du jour (`services/coutumes.ts`). */
export function feteDansLaScene(scene: SceneState): { noms: string[]; gestes: GesteDeFete[] } | null {
  const cityId = scene.life?.locationId === scene.locationId ? scene.life.cityId : null;
  if (!cityId) return null;
  for (const c of Object.values(scene.coutumes ?? {})) {
    const f = c.villes[cityId]?.fetes;
    if (f && f.jour === scene.time.day && f.noms.length > 0) return f;
  }
  return null;
}

/**
 * V4-271 (`societes.md` §1.12) — les coutumes du lieu, réservées au récit :
 * trois au plus, et l'habit de deux présents adultes. Jamais un mot sur la
 * tenue d'une personne mineure ou d'âge inconnu (§1.13).
 */
export function secretDesCoutumes(scene: SceneState | null, mature: boolean, pnj: readonly { entityId: string; name: string; age: number | null }[] = []): { name: string; text: string }[] {
  const life = scene?.life;
  if (!scene || !life || life.locationId !== scene.locationId || !coutumesVivantes(life.settlement)) return [];
  const ville = life.settlement;
  const vus = visibles(scene);
  const calcules = attachesDuLieu(life, scene.time.day)
    .filter((o) => !o.entityId && vus.has(occupantId(o)))
    .map((o) => ({ name: vus.get(occupantId(o)) || occupantLabel(o), seed: o.seed, adulte: estAdulteDIntimite(ageDeLOccupant(o, ville.history_present?.species), maturiteDe(o.people, life)) }));
  const gens = [...pnj.map((n) => ({ name: n.name, seed: deriveSeed(ville.seed, "tenue", n.entityId), adulte: estAdulteDIntimite(n.age, maturiteParDefaut(ville)) })), ...calcules];
  const tenues = gens.flatMap((g) => { const t = tenueDe(g, ville); return t ? (phraseDeLaTenueDe(g.name, t, mature) ?? []) : []; }).slice(0, TENUES_DITES);
  const usages = coutumesMarquantes(ville, loiDeLaVille(ville, regimeDeLaVie(life))).slice(0, 3).map((c) => phraseDeLaCoutume(c, mature));
  // La fête du jour, lue par le moteur au premier tour du jour.
  const duJour = feteDansLaScene(scene);
  const fete = duJour && duJour.noms.length > 0 ? `Aujourd'hui, c'est ${duJour.noms.join(" et ")} : ${duJour.gestes.map((g) => GESTE_DE_FETE_FR[g]).join(", ")}.${!duJour.gestes.includes("rest") ? "" : echoppesFermees(ville, [duJour]) ? " Les échoppes et le marché sont fermés." : " Peu d'échoppes ouvrent, et qui vend le fait à mi-voix."}` : "";
  const ton = mature ? "" : " À dire sobrement, sans décrire un corps.";
  return [{ name: "Les usages d'ici", text: `${[phraseDeLaTenueDIci(tenueDeLaVille(ville), mature), ...tenues, ...usages, fete].filter(Boolean).join(" ")} Cela se voit aux gens, sans qu'on l'explique ; seul un fait du tour dit ce qu'on reproche au personnage.${ton}` }];
}

/**
 * V4-42 (specs/histoire-du-monde.md §26) — la puissance qui tient le pays, la
 * place de la magie et la terre marquée, réservées au MJ : le récit les fait
 * sentir, il ne les récite pas. Une magie ordinaire ne se dit pas.
 */
export function secretDesPuissances(scene: SceneState | null): { name: string; text: string }[] {
  const present = scene !== null && scene.life?.locationId === scene.locationId ? scene.life.settlement.history_present : undefined;
  if (!present) return [];
  const out: { name: string; text: string }[] = [];
  if (present.power) out.push({ name: "Ce qui tient le pays", text: `${direLaPuissance(present.power)}. ${present.power.seat ? "Son repaire est tout près" : "Son repaire est ailleurs dans la région"} ; les gens baissent la voix pour en parler, et chacun vit selon ses règles.` });
  if (present.magic && present.magic !== "rare") out.push({ name: "La magie ici", text: `${PHRASE_DE_LA_MAGIE[present.magic]}${present.magic === "absent" ? "" : ` : environ ${PRATIQUANTS_POUR_MILLE[present.magic]} personnes sur mille`}. Les gens réagissent à un sort selon cela : avec peur là où l'on n'en voit jamais, sans surprise là où elle est partout.${present.spells?.known.length ? ` On y connaît ${present.spells.known.length} sorts, dont : ${present.spells.known.slice(-6).map(([, nom]) => nom).join(", ")}.` : ""}` });
  if (present.hallow) out.push({ name: "Une terre marquée", text: `${direLaTerreMarquee(present.hallow)}. ${present.hallow.sacred ? "On y vient de loin, et l'on y parle bas." : "Les bêtes y sont nerveuses, et peu de gens y restent la nuit par choix."}` });
  return out;
}

/** V4-40 — la terre à bout autour de la ville, réservée au MJ : ce qu'on en voit, jamais une leçon. */
export function secretDeLaTerre(scene: SceneState | null): { name: string; text: string }[] {
  const terre = scene !== null && scene.life?.locationId === scene.locationId ? scene.life.settlement.history_present?.land : undefined;
  return terre === undefined ? [] : [{ name: "La terre autour de la ville", text: `${RUINES_DE_TERRE[terre.nature].usage} C'est ainsi depuis l'an ${terre.since} ; on le voit aux champs, au marché et aux conversations.` }];
}

/** Les faits de ville où quelqu'un prend ce qui n'est pas à lui. */
const VOLS: ReadonlySet<string> = new Set(["vol_a_la_tire", "cambriolage", "client_qui_ne_paie_pas"]);

/**
 * V4-221 — celles de ces personnes calculées qui voleraient : la pente cède,
 * ou c'est leur métier. À défaut, les gens de passage : d'eux, on ne sait rien,
 * et la pègre d'une ville dure vit aussi de visages inconnus. Jamais une
 * personne d'ici que rien n'y pousse : sans personne d'autre, liste vide.
 */
function voleursParmi(graines: readonly number[], life: SceneLife, day: number): number[] {
  if (graines.length === 0) return [];
  const places = new Map(attachesDuLieu(life, day).map((o) => [o.seed, o]));
  const pousses = graines.filter((seed) => {
    const o = places.get(seed);
    return o !== undefined && volerait(personneDuLieu(o, life), life.settlement);
  });
  // Un client d'un soir n'a pas de place : il est de passage lui aussi.
  const dePassage = (seed: number) => ["passing", "lodger", undefined].includes(places.get(seed)?.role);
  return pousses.length > 0 ? pousses : graines.filter(dePassage);
}

/**
 * V3.2-34 — Les heures qui viennent de passer dans la ville du lieu : les
 * événements tirés à graine fixe (`eventsAt`), et seuls ceux que le
 * personnage voit dans SON lieu deviennent des nouvelles (décision 13).
 * Le coupable d'un crime vu est l'une des personnes calculées présentes, si
 * elles sont là ; s'il est arrêté, une ligne d'agenda « en prison » jusqu'à la
 * fin de sa peine le fait sortir au recalcul qui suit.
 *
 * Rien n'est écrit en base : ce qui n'a touché personne se recalcule, et la
 * prison d'une personne calculée vit dans la scène, le temps qu'on y reste.
 */
export function vivreLesHeures(scene: SceneState, life: SceneLife, depuis: { day: number; hour: number }): SceneState {
  const de = enHeures(depuis);
  const a = enHeures(scene.time);
  if (a <= de) return scene;
  const premiere = a - de > HEURES_VUES_MAX ? a : de + 1;
  const ville = villeDe(life);
  const regime = regimeDeLaVie(life);
  const ici = { placeType: life.placeType, placeKey: life.locationId };
  const calcules = scene.sketches.filter((sk) => sk.locationId === scene.locationId && graineCalculee(sk.id) !== null).map((sk) => graineCalculee(sk.id)!);
  const dejaDites = new Set(life.news.map((n) => n.id));
  const vus: CityEvent[] = [];
  /** Le genre de chaque fait de ces heures : une arrestation renvoie à son crime, même s'il n'a pas été vu. */
  const genres = new Map<string, string>();
  for (let h = premiere; h <= a; h++) {
    const t = enInstant(h);
    for (const ev of eventsAt(ville, regime, t.day, t.hour)) {
      genres.set(ev.id, ev.key);
      if (perceivedBy(ev, ici, ville) && !dejaDites.has(ev.id)) vus.push(ev);
    }
  }
  if (vus.length === 0) return scene;

  const coupables = new Map<string, number>();
  const coupableDe = (ev: CityEvent): number | null => {
    if (ev.culpritSeed === undefined) return null;
    const cle = ev.causeId ?? ev.id;
    // V4-221 : un vol a pour auteur quelqu'un que le manque ou le métier y pousse, sinon un visage de passage.
    const candidats = VOLS.has(genres.get(cle) ?? "") ? voleursParmi(calcules, life, scene.time.day) : calcules;
    if (candidats.length === 0) return null;
    if (!coupables.has(cle)) coupables.set(cle, candidats[ev.culpritSeed % candidats.length]!);
    return coupables.get(cle)!;
  };
  let agenda = life.agenda ?? [];
  for (const ev of vus) {
    const fin = sentenceEnds(ev);
    const qui = coupableDe(ev);
    if (fin !== null && qui !== null) {
      agenda = [...agenda, { who: { seed: qui }, kind: "prison", placeId: null, startsAt: ev.day * 24 + ev.hour, endsAt: fin, reason: "arrêté·e après un crime vu" }];
    }
  }
  const nouvelles: SceneNews[] = vus.map((ev) => ({ id: ev.id, name: eventPhrase(ev), change: "event", told: false, genre: ev.key }));
  return { ...scene, life: { ...life, agenda: agendaUtile(agenda, scene.time), news: [...life.news, ...nouvelles].slice(-NEWS_KEPT) } };
}

/**
 * V3.2-39 — Les vols tentés contre le personnage pendant les heures qui
 * viennent de passer dans ce lieu (`pickpocket.ts`). Le voleur est l'une
 * des personnes calculées que le personnage a près de lui maintenant, parmi
 * celles que le manque ou le métier y pousse, sinon les gens de passage
 * (V4-221) ; au-delà
 * de deux heures d'un coup, seule la dernière compte, comme pour ce qu'il voit.
 */
export function tentativesContreLePersonnage(scene: SceneState, depuis: { day: number; hour: number }): TentativeDeVol[] {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId || scene.activeCombatId) return [];
  const de = enHeures(depuis);
  const a = enHeures(scene.time);
  if (a <= de) return [];
  const presents = [...visibles(scene)]
    .map(([id, label]) => ({ seed: graineCalculee(id), label }))
    .filter((v): v is { seed: number; label: string } => v.seed !== null && v.label !== "");
  const capables = new Set(voleursParmi(presents.map((v) => v.seed), life, scene.time.day));
  const voleurs = presents.filter((v) => capables.has(v.seed));
  return tentativesDeVol({ city: villeDe(life), regime: regimeDeLaVie(life), placeType: life.placeType, placeKey: life.locationId, depuis: a - de > HEURES_VUES_MAX ? a - 1 : de, jusqua: a, voleurs });
}

/**
 * Résout les tentatives, l'une après l'autre sur la même bourse : ce qui est
 * remarqué devient un fait du tour ; ce qui ne l'est pas retire des pièces
 * (`delta`, que le serveur écrit) et attend dans la scène, sans un mot.
 */
export function resoudreLesVols(
  scene: SceneState,
  tentatives: readonly TentativeDeVol[],
  perceptionPassive: number,
  bourse: Currency
): { scene: SceneState; delta: CurrencyDelta; faits: string[] } {
  let reste = bourse;
  const delta: Record<string, number> = {};
  const faits: string[] = [];
  const attente = [...(scene.deferredDiscoveries ?? [])];
  for (const t of tentatives) {
    const issue = resoudreVol(t, perceptionPassive, reste);
    if (issue.kind === "remarque") faits.push(issue.phrase);
    if (issue.kind !== "vole") continue;
    for (const [coin, n] of Object.entries(issue.delta)) delta[coin] = (delta[coin] ?? 0) + (n ?? 0);
    reste = { ...reste, ...Object.fromEntries(Object.entries(issue.delta).map(([c, n]) => [c, reste[c as keyof Currency] as number + (n ?? 0)])) };
    attente.push({ ...issue.decouverte, locationId: scene.locationId });
  }
  const suite = attente.length > 0 ? { ...scene, deferredDiscoveries: attente.slice(-DECOUVERTES_MAX) } : scene;
  return { scene: suite, delta, faits };
}

/**
 * Les manques à annoncer ce tour, comme faits établis, puis retirés de la
 * scène : une découverte ne se dit qu'une fois. `bourseUtilisee` : le
 * personnage paie ou reçoit quelque chose ce tour.
 */
export function annoncerLesDecouvertes(scene: SceneState, bourseUtilisee: boolean): { scene: SceneState; faits: string[] } {
  const liste = scene.deferredDiscoveries ?? [];
  if (liste.length === 0) return { scene, faits: [] };
  const { dues, restantes } = decouvertesDues(liste, enHeures(scene.time), bourseUtilisee);
  if (dues.length === 0) return { scene, faits: [] };
  const suite = { ...scene };
  if (restantes.length > 0) suite.deferredDiscoveries = restantes;
  else delete suite.deferredDiscoveries;
  return { scene: suite, faits: dues.map(phraseDeDecouverte) };
}

function appliquer(scene: SceneState, life: SceneLife, options: { nouvelles: boolean }): SceneState {
  const avant = visibles(scene);
  const maintenant = calculer(scene, life);
  const nouveaux = new Map(maintenant.map((c) => [c.id, c]));
  const precedents = new Map(life.computed.map((c) => [c.id, c]));

  // Ceux que le moteur avait fait entrer et qui ne sont plus là s'en vont.
  const partis = new Set([...precedents.keys()].filter((id) => !nouveaux.has(id)));
  // Une pièce ne change que si le calcul la change : quelqu'un qui a suivi le personnage reste où il l'a suivi.
  const nouvellePiece = (id: string): string | null | undefined => {
    const c = nouveaux.get(id);
    const p = precedents.get(id);
    return c && p && c.room !== p.room ? c.room : undefined;
  };

  let present = scene.present
    .filter((p) => !partis.has(p.entityId))
    .map((p) => {
      const room = nouvellePiece(p.entityId);
      return room === undefined ? p : { ...p, room };
    });
  let sketches = scene.sketches
    .filter((s) => !partis.has(s.id))
    .map((s) => {
      const room = nouvellePiece(s.id);
      return room === undefined ? s : { ...s, room };
    });

  for (const c of maintenant) {
    if (precedents.has(c.id)) continue;
    if (c.entityId) {
      if (!present.some((p) => p.entityId === c.entityId)) present = [...present, { entityId: c.entityId, zone: "near", room: c.room }];
    } else if (!sketches.some((s) => s.id === c.id)) {
      sketches = [...sketches, { id: c.id, name: c.name, trait: c.trait, zone: "near", timesSpoken: 0, locationId: scene.locationId, room: c.room }];
    }
  }

  const apres: SceneState = { ...scene, present, sketches };
  const vus = visibles(apres);
  const { arrived, left } = presenceDiff([...avant.keys()], [...vus.keys()]);
  const nouvelles: SceneNews[] = options.nouvelles
    ? [
        ...arrived.map((id) => ({ id, name: vus.get(id) || null, change: "arrive" as const, told: false })),
        ...left.map((id) => ({ id, name: avant.get(id) || null, change: "leave" as const, told: false })),
      ]
    : [];
  const news = [...life.news, ...nouvelles].slice(-NEWS_KEPT);
  return { ...apres, life: { ...life, computed: maintenant.map((c) => ({ id: c.id, room: c.room })), news } };
}

/** La graine d'une personne calculée (`calc-<graine>`), `null` pour tout autre identifiant. */
export function graineCalculee(id: string): number | null {
  const m = /^calc-(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** Le rôle de la personne calculée de cette graine dans le lieu, aujourd'hui (`head`, `staff`, `regular`…), `null` si elle n'en est pas. */
export function roleCalcule(scene: SceneState, seed: number): Occupant["role"] | null {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId) return null;
  return attachedPeople(life.settlement, { key: life.locationId, type: life.placeType }, scene.time.day, life.workers, life.annee).find((o) => o.seed === seed)?.role ?? null;
}

/** V3.2-47 — l'archétype de vie de la personne calculée de cette graine dans le lieu, `null` si elle n'en est pas. */
export function archetypeCalcule(scene: SceneState, seed: number): string | null {
  return gensDuLieu(scene).find((o) => o.seed === seed)?.archetype ?? null;
}

/** V5-47 — ce que le lieu sait de la vie de cette personne calculée : son métier en clair, son peuple, son âge et ce que vit son espèce ; `null` si elle n'est pas d'ici. */
export function vecuDeLaPersonne(scene: SceneState, seed: number): { metier: string; peuple: string | null; age: number; adulte?: number; vie?: number } | null {
  const o = gensDuLieu(scene).find((x) => x.seed === seed);
  if (!o) return null;
  const especes = scene.life?.settlement.history_present?.species;
  const espece = especeDe(o, especes);
  return { metier: metierDeLOccupant(o), peuple: o.people, age: ageDeLOccupant(o, especes), ...(espece ? { adulte: espece.adult, vie: espece.lifespan } : {}) };
}

/** V4-274 — une personne calculée que l'on retrouvera à sa place (qui tient le lieu, qui y travaille, qui y a ses habitudes), et sa condition ; `null` : de passage, ou pas d'ici. */
export function personneQuiReste(scene: SceneState, id: string): { personne: PersonneDeCondition; condition: Condition } | null {
  const life = scene.life;
  const o = life && life.locationId === scene.locationId ? attachesDuLieu(life, scene.time.day).find((x) => !x.entityId && occupantId(x) === id) : undefined;
  if (!life || !o || !(o.role === "head" || o.role === "staff" || o.role === "regular")) return null;
  const personne = personneDuLieu(o, life);
  return { personne, condition: conditionDe(personne, life.settlement) };
}

/** Les gens attachés au lieu de la scène aujourd'hui, avec leur peuple et leur archétype (V4-45) ; vide sans vie du lieu. */
export function gensDuLieu(scene: SceneState): Occupant[] {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId) return [];
  return attachedPeople(life.settlement, { key: life.locationId, type: life.placeType }, scene.time.day, life.workers, life.annee);
}

/** Les personnes calculées que le personnage a devant lui, clients d'un soir compris, avec leur identifiant dans la scène (V4-217). */
export function gensDevantLui(scene: SceneState): PresentOccupant[] {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId) return [];
  const vus = visibles(scene);
  const moment = { day: scene.time.day, hour: scene.time.hour };
  return materializeOccupants(life.settlement, { key: life.locationId, type: life.placeType }, moment, life.workers, life.agenda ?? [], life.annee).filter((o) => vus.has(occupantId(o)));
}

/**
 * V3.2-45 — Une personne calculée s'est ancrée dans le wiki : elle devient
 * un PNJ qui travaille ou passe là avec sa graine (`workers`), pour que le
 * moteur la fasse aller et venir sous sa nouvelle identité, sans jamais
 * refaire surgir son esquisse.
 */
export function ancrerPersonneCalculee(scene: SceneState, params: { sketchId: string; entityId: string }): SceneState {
  const seed = graineCalculee(params.sketchId);
  const life = scene.life;
  if (seed === null || !life) return scene;
  return {
    ...scene,
    life: {
      ...life,
      workers: [...life.workers.filter((w) => w.entityId !== params.entityId), { entityId: params.entityId, seed }],
      computed: life.computed.map((c) => (c.id === params.sketchId ? { ...c, id: params.entityId } : c)),
    },
    // V4-274 : la vie que la partie lui suivait devient celle de sa page ; son nom se lira au tour suivant.
    ...(scene.vies ? { vies: { ...scene.vies, gens: scene.vies.gens.map((v) => (v.id === params.sketchId ? { ...v, id: params.entityId, lieu: undefined } : v)) } } : {}),
  };
}

/** Les nouvelles pas encore racontées. */
export function nouvellesNonDites(scene: SceneState): SceneNews[] {
  return (scene.life?.news ?? []).filter((n) => !n.told);
}

/** Toutes les nouvelles deviennent dites (après la narration qui les a reçues). */
export function marquerDites(scene: SceneState): SceneState {
  if (!scene.life || nouvellesNonDites(scene).length === 0) return scene;
  return { ...scene, life: { ...scene.life, news: scene.life.news.map((n) => ({ ...n, told: true })) } };
}

/** Une nouvelle en phrase, pour les faits établis du tour (« aubergiste, d'âge mûr arrive »). */
/** V4-50 : `violenceCrue`, le réglage de la partie ; sans lui, la phrase reste sobre. */
export function phraseDeNouvelle(name: string, change: SceneNews["change"], violenceCrue = false): string {
  if (change === "event") return direLEvenement(name, violenceCrue);
  return change === "arrive" ? `${name} arrive près du personnage.` : `${name} s'en va.`;
}
