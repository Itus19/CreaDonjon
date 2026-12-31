import type { WorldExport } from "../schemas/worldExport";
import { avecLesFronts } from "../worldgen/frontsDeLaCarte";

/**
 * V3.2-89 (ADR 0126) — ce qu'emporte le monde d'une nouvelle partie solo,
 * copié depuis son monde source : tout le wiki, secrets du MJ compris, sauf
 * les fiches de PJ et du groupe de la partie source (`leaveOut`), avec leurs blocs, leurs
 * révisions et toute relation qui les touche. Le reste de la partie source
 * (découvertes, scène, journal, membres) n'est déjà jamais lu par la copie
 * (ADR 0058).
 *
 * Les « Cours connus » d'une ville (V4-86) restent aussi : c'est ce que le
 * personnage de la partie source a appris, à une date de cette partie-là. De
 * même les « Trouvailles » d'un lieu et les pages d'espèces nées de la
 * cueillette (V4-76), et les pages des langues entendues (V4-382) : le nouveau personnage les découvrira.
 *
 * Une mention d'un PJ laissé, écrite dans le texte d'un autre bloc, garde son
 * identifiant d'origine : elle s'affiche comme un lien mort, ce qui vaut
 * mieux que réécrire la prose de l'auteur.
 *
 * V5-15 : la partie qui naît reçoit les fronts de sa carte ; celles d'avant gardent leur ciel.
 *
 * Pur : ne touche pas à son entrée.
 */
export function gameWorldCopy(source: WorldExport, params: { name: string; leaveOut: readonly string[] }): WorldExport {
  const out = new Set([...params.leaveOut, ...source.blocks.filter((b) => b.blockType === "species" || b.blockType === "language").map((b) => b.entityRef)]);
  const appris = new Set(["known_prices", "place_finds"]);
  return avecLesFronts({
    ...source,
    world: { ...source.world, name: params.name },
    entities: source.entities.filter((e) => !out.has(e.ref)),
    blocks: source.blocks.filter((b) => !out.has(b.entityRef) && !appris.has(b.blockType)),
    relations: source.relations.filter((r) => !out.has(r.sourceRef) && !out.has(r.targetRef)),
    mechanicalRevisions: source.mechanicalRevisions.filter((r) => !out.has(r.entityRef)),
  });
}
