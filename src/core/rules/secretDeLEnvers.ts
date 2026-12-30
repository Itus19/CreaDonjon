import { rangDuDegre, type DegreDeLOmbre } from "../worldgen/envers";
import { enversDeLaPage, seCacheIci } from "../worldgen/enversEnVille";
import type { SceneState } from "./scene";
import { degreIci, milieuDe } from "./milieux";

/**
 * V4-339 (§6.9, ADR 0117) — ce qui se cache dans la ville, pour la part de la
 * narration réservée au MJ : trois choses au plus, les plus pratiquées, et la
 * consigne de n'en rien dire. Ce que le personnage a découvert est dit tel.
 * `mots` vient de l'appelant : ce module reste sans mots. Module PUR.
 */
const CHOSES_DITES = 3;

export function secretDeLEnvers(scene: SceneState | null, pcEntityId: string, mots: { interdit: (ban: string, nom: string | null) => string; ou: Readonly<Record<DegreDeLOmbre, string>> }): { name: string; text: string }[] {
  const life = scene?.life;
  if (!scene || !life?.cityId || life.locationId !== scene.locationId) return [];
  const envers = enversDeLaPage(life.settlement);
  if (!envers) return [];
  const m = scene.milieux?.[pcEntityId];
  const fois = life.settlement.history_present?.faiths ?? [];
  const caches = [...envers.entries()]
    .map(([ban, e]) => ({ ban, reste: e.reste + e.tu, degre: degreIci(m, { cityId: life.cityId!, ban }, e, { population: life.settlement.population, jour: scene.time.day, joursParAn: 365 }) }))
    .filter((x) => x.reste > 0 && seCacheIci(x.degre))
    .sort((a, b) => b.reste - a.reste || rangDuDegre(a.degre) - rangDuDegre(b.degre) || (a.ban < b.ban ? -1 : 1))
    .slice(0, CHOSES_DITES);
  if (caches.length === 0) return [];
  const lignes = caches.map((x) => {
    const nom = fois.find((f) => x.ban === `faith:${f.id}` || x.ban === `current:${f.id}`)?.name ?? null;
    return `${mots.interdit(x.ban, nom)}, ${mots.ou[x.degre]}${milieuDe(m, { cityId: life.cityId!, ban: x.ban }) ? " (le personnage le sait)" : ""}`;
  });
  return [{ name: "Ce qui se cache ici", text: `La loi l'interdit, et cela se fait encore : ${lignes.join(" ; ")}. Ne le dis jamais et ne le laisse pas deviner, sauf ce que le personnage sait déjà : ici, on se tait, on change de sujet, on regarde la porte.` }];
}
