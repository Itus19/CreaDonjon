import { ROUTE_MAL_GARDEE_FR, TRAFIC_FR } from "../../i18n/relaisFr";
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

/** Les phrases d'un pas de route. `noms` : les noms des villes traversées. */
export function phrasesDuPas(pas: PasDeRoute, noms: ReadonlyMap<string, string>): string[] {
  const out: string[] = [];
  const v = pas.voyage;
  const t = v.troncons[Math.min(v.index, v.troncons.length - 1)];
  if (pas.minutes > 0) {
    const ou = t.kind === "sea" ? "en mer" : `${TERRAIN_FR[t.terrain ?? "grassland"]}, rythme ${RYTHME_FR[t.rythme ?? "normal"]}`;
    out.push(`Route : ${duree(pas.minutes)} de voyage (${ou}).`);
  }
  for (const id of pas.traversees) out.push(`Le personnage traverse ${noms.get(id) ?? id}.`);
  switch (pas.arret) {
    case "arrivee":
      out.push(`Arrivée à ${v.destinationName}.`);
      break;
    case "soir":
      out.push(`Huit heures de marche : il faut faire halte, ou forcer la marche. Reste ${km(kmRestants(v))} jusqu'à ${v.destinationName}.`);
      break;
    case "nuit":
      out.push(`La nuit est tombée : on ne marche plus sans forcer la marche. Reste ${km(kmRestants(v))} jusqu'à ${v.destinationName}.`);
      break;
    case "relais":
      out.push(`Le jour baisse. Reste ${km(kmRestants(v))} jusqu'à ${v.destinationName}.`);
      break;
    case "imprevu":
      out.push(`Le voyage s'interrompt. Reste ${km(kmRestants(v))} jusqu'à ${v.destinationName}.`);
      break;
  }
  return out;
}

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
