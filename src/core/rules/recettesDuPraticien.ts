import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { SortDuMonde } from "../worldgen/sortsDeLaVille";
import type { CatalogueDeCompetences } from "./competences";
import { niveauDe } from "./pratique";
import { cleDeRecette, heuresPourApprendre } from "./recettes";

/**
 * Les heures de recettes d'une personne qui vit de la magie dans cette ville :
 * autant de sorts que son niveau, parmi ceux que la ville tient et qu'elle
 * atteint *(choix maison : un point de plus que son niveau)*. Rien pour qui ne
 * canalise pas.
 */
export function recettesDuPraticien(graine: number, heures: Readonly<Record<string, number>>, catalogue: CatalogueDeCompetences, sorts: readonly SortDuMonde[]): Record<string, number> {
  const canal = catalogue.find((c) => c.roles?.includes("channeling"));
  const niveau = canal ? niveauDe(heures[canal.key] ?? 0) : 0;
  if (niveau <= 0) return {};
  const reste = sorts.filter(([, , cout]) => cout <= niveau + 1);
  const rng = new SeededRng(deriveSeed(graine, "recettes-du-praticien"));
  const siens: SortDuMonde[] = [];
  while (siens.length < niveau && reste.length > 0) siens.push(reste.splice(rng.nextInt(reste.length), 1)[0]!);
  return Object.fromEntries(siens.map(([cle, , cout]) => [cleDeRecette(cle), heuresPourApprendre(cout)]));
}
