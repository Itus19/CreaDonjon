import type { Ouvrage } from "./etat";
import { ROUTE_MAL_GARDEE_FR, TRAFIC_FR } from "../../i18n/relaisFr";
import { ref, type FaitADire } from "../plume/fait";
import { lbToKg } from "../rules/encumbrance";
import type { Itineraire } from "./itineraire";
import type { PasDeRoute, TronconDeVoyage, Voyage } from "./route";
import { kmRestants } from "./route";
import type { Pace, TravelTerrain } from "./terrain";
import { HEURES_DE_MARCHE } from "./vitesse";

/**
 * V3.2-225 — Les faits d'un tour de route, tels qu'ils partent dans les
 * changements du tour : vus à l'écran, lus par la narration (qui raconte,
 * sans décider). Fonctions pures.
 */

export const TERRAIN_FR: Record<TravelTerrain, string> = {
  arctic: "terres glacées",
  coastal: "côte",
  desert: "désert",
  forest: "forêt",
  grassland: "plaine",
  hill: "collines",
  mountain: "montagne",
  swamp: "marais",
};

export const RYTHME_FR: Record<Pace, string> = { slow: "lent", normal: "normal", fast: "rapide" };

/** Sous cette garde, une route a l'air laissée à elle-même (une ville sans État a 0,3). */
const GARDE_FAIBLE = 0.35;

const km = (n: number) => `${Math.max(0, Math.round(n))} km`;

function duree(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** La phrase du départ : où, combien, par où, combien de journées. */
export function phraseDepart(p: { origine: string; voyage: Voyage; itineraire: Extract<Itineraire, { ok: true }> }): string {
  const { itineraire: it, voyage } = p;
  const genres = new Set(voyage.troncons.map((t) => t.kind));
  const par = genres.size > 1 ? "par terre et par mer" : genres.has("sea") ? "par la mer" : genres.has("trail") ? "par les sentiers" : "par la route";
  const jours = Math.max(1, Math.ceil(it.heuresDeMarche / HEURES_DE_MARCHE));
  const marche = it.heuresDeMarche > 0 ? `environ ${jours} journée${jours > 1 ? "s" : ""} de marche` : "";
  const mer = it.heuresDeMer > 0 ? `${Math.ceil(it.heuresDeMer / 24)} jour${Math.ceil(it.heuresDeMer / 24) > 1 ? "s" : ""} en mer` : "";
  const etapes = voyage.troncons.length > 1 ? `, par ${voyage.troncons.slice(0, -1).map((t) => t.toName).join(", ")}` : "";
  return `Le personnage quitte ${p.origine} pour ${voyage.destinationName} : ${km(it.km)} ${par}${etapes}, ${[marche, mer].filter(Boolean).join(" et ")}.`;
}

/** Combien d'heures il reste, à l'allure de chaque tronçon. */
export function heuresRestantes(v: Voyage): number {
  return v.troncons.slice(v.index).reduce((h, t, i) => h + (t.km - (i === 0 ? v.kmFaits : 0)) / t.kmh, 0);
}

/** Les faits d'un pas de route, chacun avec sa ligne (`texte`). `noms` : les noms des villes traversées. */
export function faitsDuPas(pas: PasDeRoute, noms: ReadonlyMap<string, string>): FaitADire[] {
  const out: FaitADire[] = [];
  const v = pas.voyage;
  const t = v.troncons[Math.min(v.index, v.troncons.length - 1)];
  if (pas.minutes > 0) {
    const ou = t.kind === "sea" ? "en mer" : `${TERRAIN_FR[t.terrain ?? "grassland"]}, rythme ${RYTHME_FR[t.rythme ?? "normal"]}`;
    out.push({ sorte: "route_marche", moyen: { cle: t.kind === "sea" ? "mer" : (t.terrain ?? ""), nom: "" }, mesures: { minutes: pas.minutes }, texte: `Route : ${duree(pas.minutes)} de voyage (${ou}).` });
  }
  for (const id of pas.traversees) out.push({ sorte: "route_traverse", cible: ref(id, noms.get(id) ?? id), texte: `Le personnage traverse ${noms.get(id) ?? id}.` });
  if (pas.arret === "arrivee") return out;
  const arret = {
    soir: "Huit heures de marche : il faut faire halte, ou forcer la marche.",
    nuit: "La nuit est tombée : on ne marche plus sans forcer la marche.",
    relais: "Le jour baisse.",
    imprevu: "Le voyage s'interrompt.",
    ferme: "On ne passe pas.",
  }[pas.arret];
  out.push({ sorte: "route_reste", cible: ref(v.destinationSiteId, v.destinationName), mesures: { heures: Math.round(heuresRestantes(v)) }, texte: `${arret} Reste ${km(kmRestants(v))} jusqu'à ${v.destinationName}.` });
  return out;
}

/** V5-15 — un passage que la saison ferme, tel qu'on le voit en arrivant devant. */
export const PASSAGE_FERME_FR = {
  neige: "La neige ferme le col : le chemin disparaît sous des congères.",
  crue: "La rivière est en crue : le gué a disparu sous l'eau brune.",
} as const;
/** Ce qu'on peut y faire ; la règle, pas le récit. */
export const QUE_FAIRE_FR = {
  neige: "Le col rouvrira aux beaux jours. On peut rebrousser chemin, viser un autre lieu, ou forcer le passage : trois fois plus lent, dans le froid.",
  crue: "L'eau baissera en quelques jours sans pluie. On peut attendre, rebrousser chemin, viser un autre lieu, ou forcer le passage (Athlétisme DD 13).",
} as const;
/** Au départ : ce qu'on évite, ou ce qui attend au bout. */
export function phraseDuPassage(genre: "neige" | "crue", de: string, vers: string, evite: boolean): string {
  const quoi = genre === "neige" ? `le col est sous la neige entre ${de} et ${vers}` : `le gué est en crue entre ${de} et ${vers}`;
  return evite ? `À ce qu'on dit, ${quoi} : le personnage passe par ailleurs.` : `À ce qu'on dit, ${quoi}, et aucun autre chemin raisonnable n'y mène.`;
}
export const GUE_GELE_FR = "La rivière est prise par la glace : on la traverse à pied.";
export const GUE_FORCE_FR = { reussi: "Le personnage passe la rivière en crue, de l'eau jusqu'à la poitrine.", manque: "Le courant rejette le personnage sur la rive d'où il venait." } as const;

/** V4-214 — ce que la route montre à qui s'y engage : son passage, et si personne ne la garde. */
export function phraseDuTrafic(t: Pick<TronconDeVoyage, "kind" | "trafic" | "toName">): string | null {
  if (!t.trafic || t.kind === "sea") return null;
  const seule = t.trafic.garde < GARDE_FAIBLE && t.trafic.cran !== "desert" ? ` ${ROUTE_MAL_GARDEE_FR}` : "";
  return `${t.kind === "trail" ? "Le sentier" : "La route"} de ${t.toName} : ${TRAFIC_FR[t.trafic.cran].charAt(0).toLowerCase()}${TRAFIC_FR[t.trafic.cran].slice(1)}${seule}`;
}

/** V4-214 — ce que la page d'une route en dit, tel que le personnage l'a vue la première fois. */
export const TITRE_DE_LA_ROUTE = "Description";
export function texteDeLaRoute(t: Pick<TronconDeVoyage, "kind" | "trafic" | "toName">): string | null {
  if (!t.trafic || t.kind === "sea") return null;
  return `À son premier passage : ${TRAFIC_FR[t.trafic.cran].charAt(0).toLowerCase()}${TRAFIC_FR[t.trafic.cran].slice(1)}${t.trafic.garde < GARDE_FAIBLE && t.trafic.cran !== "desert" ? ` ${ROUTE_MAL_GARDEE_FR}` : ""}`;
}

/** V4-214 — la halte dans un relais. */
export const phraseDuRelais = (nom: string): string => `Le personnage s'arrête au ${nom.charAt(0).toLowerCase()}${nom.slice(1)}, une auberge au bord du chemin : on y mange et on y dort à l'abri.`;

/** V5-18 — ce que le personnage voit d'un col, d'un gué ou d'un pont qu'il passe. `etat` : à qui il est, quand un fort y tient la garde. */
export function phraseDeLOuvrage(o: Pick<Ouvrage, "genre" | "fort">, nom: string, etat: string | null): string {
  const passe = { col: `Le chemin passe le ${nom.charAt(0).toLowerCase()}${nom.slice(1)}, au plus haut de la montagne`, gue: `On passe la rivière au ${nom.charAt(0).toLowerCase()}${nom.slice(1)}`, pont: `La route franchit la rivière par le ${nom.charAt(0).toLowerCase()}${nom.slice(1)}` }[o.genre];
  return o.fort && etat ? `${passe}. Un fort y monte la garde : ${etat}.` : `${passe}.`;
}
/** Le péage d'un passage : payé, ou passé quand même. */
export const phraseDuPeageDuPassage = (somme: string, paye: boolean): string => (paye ? `Au passage, le personnage paie ${somme} de péage.` : `Au passage, le péage est de ${somme}, et la bourse n'y suffit pas : on laisse passer le personnage pour cette fois.`);

/** La phrase d'un JS du voyage prolongé (« Extended Travel »). */
export function phraseProlongee(heure: number, dd: number, total: number, reussi: boolean): string {
  return `Marche forcée, ${heure}e heure : JS de Constitution ${total} contre DD ${dd}, ${reussi ? "réussi" : "raté : un niveau d'épuisement"}.`;
}

export const RAISON_FR = {
  meme_lieu: "Le personnage y est déjà.",
  lieu_inconnu: "Ce lieu n'est pas sur la carte de ce monde.",
  hors_reseau: "Aucune route ni aucun sentier de la carte ne mène là : le voyage ne se calcule pas. Écris sa durée (« trois jours de marche »).",
  sans_carte: "Ce monde n'a pas de carte : le voyage ne se calcule pas. Écris sa durée (« trois jours de marche »).",
  hors_carte: "Le lieu où se tient le personnage n'est pas sur la carte : le voyage ne se calcule pas d'ici. Écris sa durée (« trois jours de marche »).",
  en_mer: "En mer, le navire tient sa route : rien ne change avant le prochain port.",
  meme_cap: "C'est déjà la destination du voyage.",
} as const;

/** V3.2-235 — les vitesses dites au joueur : un moyen et sa vitesse sur terre. */
export const MOYEN_FR = { pied: "à pied", monture: "à cheval", charrette: "en charrette" } as const;

/** V3.2-235 — ce qu'un changement de plan dit dans les faits du tour. */
export function phraseDeChangement(p: { genre: "demi_tour" | "cap" | "moyen" | "rythme"; voyage: Voyage }): string {
  const reste = km(kmRestants(p.voyage));
  const t = p.voyage.troncons[p.voyage.index];
  const vitesse = t && t.kind !== "sea" ? `${Math.round(t.kmh * 10) / 10} km/h` : "";
  if (p.genre === "demi_tour") return `Le personnage fait demi-tour vers ${p.voyage.destinationName} : ${reste}.`;
  if (p.genre === "cap") return `Nouveau cap : ${p.voyage.destinationName}, à ${reste}.`;
  if (p.genre === "moyen") return `Le personnage continue ${MOYEN_FR[p.voyage.moyen]}${vitesse ? `, ${vitesse}` : ""} ; ${reste} jusqu'à ${p.voyage.destinationName}.`;
  return `Le personnage change d'allure : rythme ${RYTHME_FR[t?.rythme ?? "normal"]}${vitesse ? `, ${vitesse}` : ""}.`;
}

/** V4-86 — trop chargé pour prendre la route : combien en trop, et ce qui aiderait. */
export function phraseTropCharge(c: { porteeLb: number; capaciteLb: number }): string {
  const kg = (lb: number) => Math.round(lbToKg(lb)).toLocaleString("fr-FR");
  return `Le personnage est trop chargé pour prendre la route : ${kg(c.porteeLb)} kg pour ${kg(c.capaciteLb)} kg portés au plus. Une bête de somme, une charrette ou des porteurs y aideraient ; sinon, il faut alléger le sac.`;
}
