import { SeededRng } from "../../dice/rng";
import { langueTiree, nommer, type Langue } from "../langue";
import { deriveSeed } from "../seed";
import type { Habitat } from "./habitats";

/** V5-11 — le nom d'un village ou d'un hameau, dans la langue de sa ville, tiré de sa place. Toujours le même, et jamais gardé. */
export function nomDeLHabitat(graine: number, h: Pick<Habitat, "id">, langue: Langue | undefined): string {
  const parler = langue ?? langueTiree(new SeededRng(deriveSeed(graine, "contree", "parler")));
  return nommer(parler, "places", new SeededRng(deriveSeed(graine, "contree", "nom", h.id)));
}
