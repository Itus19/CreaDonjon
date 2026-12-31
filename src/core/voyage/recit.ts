import { typeImprevu } from "./imprevus";
import { phrasesDesPassages, traficDuJour } from "./passages";
import { phraseDuTrafic, RYTHME_FR, TERRAIN_FR } from "./phrases";
import { kmRestants, type Voyage } from "./route";

/**
 * V3.2-231 (ADR 0139) — Ce que la narration sait de la route : où en est le
 * voyage, tel que le moteur l'a calculé. Un fait du moteur, jamais une
 * proposition : la narration raconte le paysage et la fatigue, elle ne
 * décide ni d'une durée, ni d'une arrivée, ni d'un incident. Fonction pure.
 */
export function ligneDeRoute(voyage: Voyage): string {
  const t = voyage.troncons[voyage.index];
  if (!t) return `Le personnage voyage vers ${voyage.destinationName}.`;
  const ou =
    t.kind === "sea"
      ? `en mer, à bord d'un navire, vers ${t.toName}`
      : `${t.kind === "trail" ? "sur un sentier" : "sur la route"} vers ${t.toName}, terrain : ${TERRAIN_FR[t.terrain ?? "grassland"]}, rythme ${RYTHME_FR[t.rythme ?? "normal"]}`;
  // V4-214 — au relais, le personnage est dans une auberge, plus sur le chemin.
  if (voyage.relais) return `Le personnage voyage vers ${voyage.destinationName} et fait étape au ${voyage.relais.nom.charAt(0).toLowerCase()}${voyage.relais.nom.slice(1)}, une auberge au bord du chemin. Il reste ${Math.max(0, Math.round(kmRestants(voyage)))} km.`;
  const reste = Math.max(0, Math.round(kmRestants(voyage)));
  // V4-215 : au jour de la dernière marche, ceux qui passent là.
  const jour = voyage.derniereMarche?.day;
  const passage = phraseDuTrafic(jour === undefined ? t : { ...t, trafic: traficDuJour(t, jour, voyage.annee) });
  const lignes = [`Le personnage voyage vers ${voyage.destinationName} : ${ou}. Il reste ${reste} km jusqu'à ${voyage.destinationName}.`];
  if (passage) lignes.push(passage);
  if (jour !== undefined) lignes.push(...phrasesDesPassages(t, jour, voyage.annee));
  if (voyage.arret === "soir") lignes.push("Le jour de marche est fini : halte pour la nuit.");
  if (voyage.arret === "nuit") lignes.push("La nuit est tombée : halte au bord du chemin.");
  if (voyage.arret === "ferme") lignes.push("Le chemin est fermé devant le personnage (neige au col, ou gué en crue) : il est arrêté devant, il ne passe pas.");
  if (voyage.arret === "imprevu" && voyage.imprevu) {
    const type = typeImprevu(voyage.imprevu.key);
    if (type) lignes.push(`La route s'est arrêtée sur un imprévu : ${type.phrase}`);
  }
  // V3.2-234 — le moteur attend la réponse du joueur ; la narration ne la donne pas à sa place.
  if (voyage.racket) lignes.push(`${voyage.racket.noms.join(", ")} exigent la bourse et attendent une réponse : payer, refuser ou se battre. Ne décide pas pour le personnage.`);
  return lignes.join("\n");
}

/** La consigne qui suit la ligne de route (une vraie instruction, hors balise). */
const ROAD_STORY_INSTRUCTION =
  "Consigne de route : raconte la portion de chemin en accéléré, en un ou deux paragraphes : le paysage du terrain traversé, le temps qu'il fait, la fatigue, un détail du bord du chemin. " +
  "S'il y a un imprévu, termine sur lui sans le résoudre. S'il y a une halte, termine à la halte. " +
  "N'annonce jamais une arrivée, une durée, une distance ni un incident que le moteur n'a pas donnés : ils viennent de lui seul.";

/** La même, pour l'ancien récit structuré (V4-17) : il peut encore proposer une note au wiki. */
export const ROAD_INSTRUCTION =
  ROAD_STORY_INSTRUCTION +
  " Un détail de décor qui mérite de rester (un calvaire, une borne, un arbre foudroyé) va dans world_note sur le lieu, aspect recit.";

/**
 * V3.2-230 — Ce que l'écran montre du voyage : destination, km restants,
 * jours estimés (8 heures de marche par jour, la mer jour et nuit), moyen.
 * Calculé par le serveur ; l'écran ne fait que l'afficher.
 */
export interface ResumeDuVoyage {
  destinationName: string;
  kmRestants: number;
  joursRestants: number;
  moyen: Voyage["moyen"];
}

export function resumeDuVoyage(voyage: Voyage): ResumeDuVoyage {
  let heuresDeMarche = 0;
  let heuresDeMer = 0;
  voyage.troncons.forEach((t, k) => {
    if (k < voyage.index) return;
    const km = k === voyage.index ? t.km - voyage.kmFaits : t.km;
    if (t.kind === "sea") heuresDeMer += km / t.kmh;
    else heuresDeMarche += km / t.kmh;
  });
  const jours = heuresDeMarche / 8 + heuresDeMer / 24;
  return { destinationName: voyage.destinationName, kmRestants: Math.max(0, Math.round(kmRestants(voyage))), joursRestants: Math.max(1, Math.ceil(jours)), moyen: voyage.moyen };
}
