/**
 * V4-94 — l'Épuisement (glossaire 2024) : chaque niveau retranche 2 (V4-118 : la valeur de sa fiche, `levels`) à tout
 * test d20 (attaque, sauvegarde, test de caractéristique, initiative) et
 * 5 pieds à la Vitesse. La fiche dérivée le reçoit en dernier, pour que
 * chaque jet le lise sans rien savoir de lui. Les scores passifs ne sont
 * pas des tests d20 : ils ne bougent pas. Rien n'est stocké (règle 16).
 */
import type { DerivedSheet, Source } from "./sheet";
import type { EchelleDEtat } from "../schemas/rule-blocks/effectVocabulary";

/**
 * V4-118 (brique étroite H9) : les valeurs de l'état à niveaux viennent de sa
 * fiche (`levels`, `SRD_CONDITION_EFFECTS.exhaustion` ou la fiche d'une
 * variante) ; sans fiche lue, celles du glossaire 2024.
 */
export const ECHELLE_EPUISEMENT_SRD: EchelleDEtat = { max: 6, d20_penalty: 2, speed_ft: 5, fatal: 6, long_rest_loss: 1 };

/** Le stockage borne le niveau à 6 (`zRuntimeState.exhaustion`) : une échelle ne va jamais au-delà. */
const NIVEAU_STOCKE_MAX = 6;

const borne = (niveau: number, e: EchelleDEtat = ECHELLE_EPUISEMENT_SRD) => Math.max(0, Math.min(e.max, NIVEAU_STOCKE_MAX, Math.floor(niveau)));

/** Ce qu'un niveau d'Épuisement retranche à un test d20 (un PNJ, qui n'a pas de fiche dérivée). */
export function malusDEpuisement(niveau: number, echelle: EchelleDEtat = ECHELLE_EPUISEMENT_SRD): number {
  const n = borne(niveau, echelle);
  return n === 0 || echelle.d20_penalty === 0 ? 0 : -echelle.d20_penalty * n;
}

/** V4-118 (H9) : le niveau d'après un repos long terminé. */
export function niveauApresReposLong(niveau: number, echelle: EchelleDEtat = ECHELLE_EPUISEMENT_SRD): number {
  return Math.max(0, borne(niveau, echelle) - echelle.long_rest_loss);
}

/** V4-118 (H9) : ce niveau tue-t-il la créature ? */
export function niveauFatal(niveau: number, echelle: EchelleDEtat = ECHELLE_EPUISEMENT_SRD): boolean {
  return echelle.fatal !== undefined && borne(niveau, echelle) >= echelle.fatal;
}

export function appliquerLEpuisement(sheet: DerivedSheet, niveau: number, echelle: EchelleDEtat = ECHELLE_EPUISEMENT_SRD): DerivedSheet {
  const n = borne(niveau, echelle);
  if (n === 0) return sheet;
  const malus = malusDEpuisement(n, echelle);
  const PIEDS_PAR_NIVEAU = echelle.speed_ft;
  const source: Source = { label: `Épuisement ${n}`, value: malus };
  const moins = <T extends { mod: number; sources: Source[] }>(r: T): T => ({ ...r, mod: r.mod + malus, sources: [...r.sources, source] });
  const parCle = <K extends string, T extends { mod: number; sources: Source[] }>(o: Record<K, T>): Record<K, T> =>
    Object.fromEntries(Object.entries<T>(o).map(([k, r]) => [k, moins(r)])) as Record<K, T>;
  const vitesse = (v: { value: number; sources: Source[] }) => {
    const valeur = Math.max(0, v.value - PIEDS_PAR_NIVEAU * n);
    return { value: valeur, sources: [...v.sources, { label: `Épuisement ${n}`, value: valeur - v.value }] };
  };
  return {
    ...sheet,
    savingThrows: parCle(sheet.savingThrows),
    abilityChecks: parCle(sheet.abilityChecks),
    skills: parCle(sheet.skills),
    initiative: moins(sheet.initiative),
    speed: vitesse(sheet.speed),
    speeds: Object.fromEntries(Object.entries(sheet.speeds).flatMap(([k, v]) => (v ? [[k, vitesse(v)]] : []))) as DerivedSheet["speeds"],
    rollModifiers: [
      ...sheet.rollModifiers,
      { target: "attack", op: "add", value: malus, source: "exhaustion", label: `Épuisement ${n}`, layer: 7 },
      // Le jet contre la mort est une sauvegarde : il le subit aussi (`deathSaveRules`).
      { target: "death_save", op: "add", value: malus, source: "exhaustion", label: `Épuisement ${n}`, layer: 7 },
    ],
  };
}

/**
 * Une créature du combat sans état de jeu (un PNJ) : son niveau vit sur sa
 * contagion, et sa ligne en porte la marque `epuisement:<n>`, que ses jets
 * lisent sans autre lecture de la base.
 */
export const MARQUE_EPUISEMENT = "epuisement";

export function marqueDEpuisement(niveau: number): string | null {
  return borne(niveau) === 0 ? null : `${MARQUE_EPUISEMENT}:${borne(niveau)}`;
}

export function epuisementDesEtats(etats: readonly unknown[] | null | undefined): number {
  for (const e of etats ?? []) {
    if (typeof e !== "string" || !e.startsWith(`${MARQUE_EPUISEMENT}:`)) continue;
    const n = Number(e.slice(MARQUE_EPUISEMENT.length + 1));
    if (Number.isFinite(n)) return borne(n);
  }
  return 0;
}

/** Les états d'une ligne avec ce niveau d'Épuisement : l'ancienne marque part, la nouvelle (s'il y a lieu) entre. */
export function etatsAvecEpuisement(etats: readonly string[], niveau: number): string[] {
  const marque = marqueDEpuisement(niveau);
  return [...etats.filter((e) => !e.startsWith(`${MARQUE_EPUISEMENT}:`)), ...(marque ? [marque] : [])];
}

/** Les états à montrer : la marque d'Épuisement se lit sur sa jauge, pas comme un état. */
export function sansMarqueDEpuisement(etats: readonly string[]): string[] {
  return etats.filter((e) => !e.startsWith(`${MARQUE_EPUISEMENT}:`));
}

/**
 * V4-118 (H9) — l'Épuisement qui tue : un état de jeu dont le niveau atteint le niveau fatal de l'échelle meurt.
 * La mort se lit dans `death_saves` (trois échecs, `deathSaves.ts`), à 0 PV ; rien n'est stocké en plus. Rend
 * l'état inchangé si le niveau ne tue pas, ou s'il était déjà mort.
 */
export function mortParEpuisement<T extends { exhaustion: number; hp: { current: number; temp: number }; death_saves: { success: number; fail: number } }>(
  etat: T,
  echelle: EchelleDEtat = ECHELLE_EPUISEMENT_SRD,
): { etat: T; mort: boolean } {
  if (!niveauFatal(etat.exhaustion, echelle) || etat.death_saves.fail >= 3) return { etat, mort: false };
  return { etat: { ...etat, hp: { ...etat.hp, current: 0, temp: 0 }, death_saves: { success: 0, fail: 3 } }, mort: true };
}
