import { SeededRng } from "../../src/core/dice/rng";
import type { MetierDeCommerce } from "../../src/core/fonctions/fonction";
import { NOM_DU_METIER } from "../../src/i18n/commerceFr";
import type { OccupantPlaceType } from "../../src/core/worldgen/occupants";
import type { Ecran, Partie, TourJoue } from "./ecran";
import { chercherUnSort, jouer, relire } from "./ecran";
import { lireLaVilleDuBanc, villesVoisines, type Ville } from "./villes";

/**
 * V4-262 — Le joueur automatique : une journée type, à graine fixe, sans IA.
 * Il écrit des phrases qu'une personne écrirait et lit l'écran entre deux ;
 * il ne connaît du monde que ce que l'écran lui montre (les présents, les
 * sujets, les offres), et la carte pour choisir la ville voisine.
 */
export type GenreDeJournee = "habiter" | "voyager" | "se battre";

export interface Joueur {
  partie: Partie;
  ecran: Ecran;
  ville: Ville;
  rng: SeededRng;
  /** Reçoit chaque tour joué. */
  noter: (t: TourJoue) => void;
  /** La ville où l'on compte aller, tant qu'on est en route. */
  destination: string | null;
  /** V4-301 : le commerce qu'il ouvre le premier jour ; il ne quitte plus sa ville. */
  commerce?: MetierDeCommerce;
  /** V5-50 : des règles à lui (`--regles`) ; qui canalise y cherche un sort chaque matin, jusqu'à en savoir un. */
  chercheUnSort?: boolean;
}

const COMBAT_TOUS_LES = 7;
const VOYAGE_TOUS_LES = 9;
const TOURS_DE_COMBAT = 12;
const VOISINES = 3;

/** Ce que l'on fait ce jour-là : habiter, prendre la route tous les neuf jours, se battre une fois par semaine. */
export function genreDeLaJournee(jour: number): GenreDeJournee {
  if (jour % VOYAGE_TOUS_LES === 0) return "voyager";
  return jour % COMBAT_TOUS_LES === 0 ? "se battre" : "habiter";
}

const fini = (j: Joueur): boolean => j.ecran.barre.mort === true;

async function dire(j: Joueur, phrase: string, options: Parameters<typeof jouer>[3] = {}): Promise<TourJoue> {
  const tour = await jouer(j.partie, phrase, j.ecran.barre, options);
  j.ecran = tour.apres;
  j.noter(tour);
  return tour;
}

/** Va dans un lieu de ce genre, le premier de la ville ; `false` si elle n'en a pas (un hameau n'a pas de marché). */
async function allerA(j: Joueur, ...genres: readonly OccupantPlaceType[]): Promise<boolean> {
  for (const genre of genres) {
    const lieu = j.ville.lieux.find((l) => l.type === genre);
    if (!lieu) continue;
    await dire(j, `je vais à ${lieu.nom}`);
    return true;
  }
  return false;
}

const presents = (j: Joueur): { id: string; nom: string }[] => [
  ...j.ecran.scene.present.filter((p) => p.entityId !== j.partie.entityId).map((p) => ({ id: p.entityId, nom: p.name })),
  ...j.ecran.scene.sketches.map((s) => ({ id: s.id, nom: s.name })),
];
const auHasard = <T,>(rng: SeededRng, liste: readonly T[]): T | undefined => (liste.length === 0 ? undefined : liste[rng.nextInt(liste.length)]);

/** Aborde quelqu'un, puis pose une question parmi les sujets que l'écran propose, un sujet neuf d'abord. */
async function parler(j: Joueur, deja: Set<string>): Promise<void> {
  const personne = presents(j).find((p) => !deja.has(p.id));
  if (!personne || j.ecran.scene.inCombat || fini(j)) return;
  deja.add(personne.id);
  const liste = (await dire(j, `je parle à ${personne.nom}`, { sujet: { npcId: personne.id, cle: null } })).conversation?.sujets ?? [];
  const neufs = liste.filter((s) => s.etat === "neuf");
  const sujet = auHasard(j.rng, neufs.length > 0 ? neufs : liste);
  if (sujet) await dire(j, `je lui demande : ${sujet.libelle}`, { sujet: { npcId: personne.id, cle: sujet.cle } });
}

/** Achète la moins chère des choses que la bourse permet, après avoir demandé les prix s'ils ne sont pas affichés. */
async function acheter(j: Joueur): Promise<void> {
  if (fini(j)) return;
  if (j.ecran.barre.trade.offers.length === 0) await dire(j, "je demande la carte");
  const { offers, purseCp } = j.ecran.barre.trade;
  const abordable = offers.filter((o) => o.priceCp <= purseCp).sort((a, b) => a.priceCp - b.priceCp || (a.id < b.id ? -1 : 1));
  const offre = auHasard(j.rng, abordable.slice(0, 5));
  if (offre) await dire(j, `j'achète ${offre.label}`, { choix: { kind: "trade", direction: "buy", entryId: offre.id, targetId: null } });
}

const HEURES = ["une heure", "deux heures", "trois heures", "quatre heures", "cinq heures", "six heures", "sept heures", "huit heures"];
/** Laisse passer les heures qui manquent jusqu'à `heure`, aujourd'hui ou demain, par huit au plus à la fois. */
async function attendre(j: Joueur, heure: number): Promise<void> {
  const { hour, minute } = j.ecran.scene.time;
  let manque = Math.round((heure - hour - minute / 60 + 24) % 24) % 24;
  while (manque > 0 && !fini(j)) {
    const pas = Math.min(manque, HEURES.length);
    await dire(j, `j'attends ${HEURES[pas - 1]}`);
    manque -= pas;
  }
}

/** Revend les lots de denrées du sac, là où quelqu'un achète en gros : un sac plein de blé empêche de prendre la route. */
async function revendre(j: Joueur): Promise<void> {
  for (const lot of j.ecran.barre.trade.items.filter((i) => i.lot !== undefined && i.resaleCp !== null)) {
    if (fini(j)) return;
    await dire(j, `je vends ${lot.label}`, { choix: { kind: "trade", direction: "sell", entryId: lot.id, targetId: null, ...((lot.qty ?? 1) > 1 ? { qty: lot.qty } : {}) } });
  }
}

/** Se couche au soir et dort ; une nuit coupée se reprend, et la journée finit toujours au matin suivant. */
async function dormir(j: Joueur, depart: number): Promise<void> {
  const debutDuSoir = 20;
  if (j.ecran.scene.time.day === depart && j.ecran.scene.time.hour < debutDuSoir) await attendre(j, debutDuSoir);
  for (let n = 0; n < 3 && !fini(j); n++) {
    const { day, hour } = j.ecran.scene.time;
    if (day > depart && hour >= 6) return;
    await dire(j, "je dors jusqu'au matin");
  }
  if (j.ecran.scene.time.day > depart && j.ecran.scene.time.hour < 6) await attendre(j, 7);
  // Une nuit qui ne passe pas (repos refusé, combat) : l'heure avance quand même, sinon le banc tournerait en rond.
  for (let n = 0; n < 3 && j.ecran.scene.time.day === depart && !fini(j); n++) await dire(j, "j'attends huit heures");
}

/** V5-50 : dans des règles sans classes, un sort que la réserve paie, sans forcer d'abord. Avec des classes, aucun : ses faits ne changent pas. */
const sortEnPoints = (j: Joueur) =>
  (j.ecran.barre.spells ?? [])
    .filter((s) => s.points && s.points.hors === undefined && s.points.cout <= s.points.reste)
    .sort((a, b) => (a.points!.force ?? 0) - (b.points!.force ?? 0) || b.points!.cout - a.points!.cout || (a.key < b.key ? -1 : 1))[0];

async function apprendreUnSort(j: Joueur): Promise<void> {
  if (!j.chercheUnSort || fini(j) || sortEnPoints(j)) return;
  const faits = await chercherUnSort(j.partie);
  if (!faits) return;
  j.ecran = await relire(j.partie);
  j.noter({ phrase: "(atelier) je cherche un sort", faits, refus: "La recherche se fait à l'atelier, sans passer de tour.", conversation: null, requetes: [], ecran: [], ms: 0, apres: j.ecran });
}

async function seBattre(j: Joueur): Promise<void> {
  const cible = auHasard(j.rng, presents(j));
  if (!cible) return;
  for (let n = 0; n < TOURS_DE_COMBAT && !fini(j); n++) {
    const adversaire = j.ecran.barre.targetDetails.find((t) => t.source === "combat" && (t.hpCurrent ?? 1) > 0);
    const sort = n % 2 === 1 ? sortEnPoints(j) : undefined;
    const geste = sort ? `je lance ${sort.label} sur` : "j'attaque";
    await dire(j, j.ecran.scene.inCombat && adversaire ? `${geste} ${adversaire.label}` : `${geste} ${cible.nom}`);
    // Le premier coup peut ne faire que nommer la personne visée ; le deuxième ouvre alors le combat.
    if (!j.ecran.scene.inCombat && n > 0) return;
  }
  // Un combat qui traîne : le personnage rompt, comme le ferait une personne lasse.
  if (j.ecran.scene.inCombat && !fini(j)) await dire(j, "je m'enfuis");
}

async function voyager(j: Joueur): Promise<void> {
  if (!j.ecran.scene.voyage) {
    if (j.destination === null) {
      const choisie = auHasard(j.rng, await villesVoisines(j.partie, j.ville.siteId, VOISINES));
      if (!choisie) return;
      j.destination = choisie.nom;
    }
    if (await allerA(j, "market")) await revendre(j);
    await dire(j, "je sors dans la rue");
    await dire(j, `je prends la route pour ${j.destination}`);
  } else await dire(j, "je reprends la route");
  // Une rencontre sur la route : on se bat ou on repart ; la nuit, on campe.
  for (let n = 0; n < 4 && j.ecran.scene.inCombat && !fini(j); n++) await seBattre(j);
}

/** Joue une journée entière. `false` : la partie est finie (le personnage est mort). */
export async function jouerUneJournee(j: Joueur, jour: number): Promise<boolean> {
  const depart = j.ecran.scene.time.day;
  if (j.ecran.scene.voyage || (!j.commerce && genreDeLaJournee(jour) === "voyager")) {
    await voyager(j);
    const { scene } = j.ecran;
    if (!scene.voyage && scene.locationName === j.destination) {
      // Arrivée : une ville où l'on ira à l'auberge ce soir.
      j.ville = await lireLaVilleDuBanc(j.partie, { id: scene.locationId, nom: scene.locationName });
      j.destination = null;
      await allerA(j, "inn");
      await parler(j, new Set());
    }
  } else {
    const deja = new Set<string>();
    await dire(j, "je me lève et je descends dans la salle commune");
    await apprendreUnSort(j);
    await parler(j, deja);
    if (await allerA(j, "market")) {
      await parler(j, deja);
      await revendre(j);
      await acheter(j);
      if (j.commerce && jour === 1) {
        const nom = NOM_DU_METIER[j.commerce];
        await dire(j, "J'achète une échoppe.");
        await dire(j, `J'ouvre ${j.commerce === "weaving" ? "un" : "une"} ${nom} dans mon échoppe.`);
        await dire(j, "Je baisse les prix de mon commerce.");
      }
    }
    await allerA(j, auHasard(j.rng, ["workshop", "temple", "barracks"] as const)!, "workshop");
    await parler(j, deja);
    await dire(j, "je travaille quatre heures");
    if (genreDeLaJournee(jour) === "se battre") await allerA(j, "tavern", "inn");
    else await allerA(j, "inn");
    if (genreDeLaJournee(jour) === "se battre") {
      await seBattre(j);
      if (!fini(j)) await allerA(j, "inn");
    }
    await acheter(j);
    if (!fini(j)) await dire(j, "je monte dans ma chambre");
  }
  await dormir(j, depart);
  return !fini(j);
}
