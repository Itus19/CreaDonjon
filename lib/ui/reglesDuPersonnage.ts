/**
 * V4-211 — les règles qu'un personnage porte, pour l'écran de combat du MJ, qui lit les fiches de règle et non
 * la fiche dérivée. Trois vagues de lectures groupées (gardées en cache) : ses classes, ses sous-classes et son
 * espèce ; les aptitudes et traits atteints ; les dons choisis. Pur : l'écran fournit les blocs lus.
 */
import { extractFeatureKeysUpToLevel, type ProgressionRow } from "@/src/core/rules/srdMapping";
import { optionsDuBloc, type FicheAvecOptions } from "@/src/core/rules/optionsAuJet";
import { choixParRegle } from "@/src/core/rules/sheet";
import { zChoicesBlockData } from "@/src/core/schemas/rule-blocks/choices";
import { zClassProgressionBlockData, zSpeciesTraitsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { aptitudesAtteintes, sousClassesDuPersonnage, type BlocsParCle, type ClasseLue } from "@/lib/ui/armesDAptitudeALaTable";

type Reference = { kind: string; key?: string } | null | undefined;
type Choix = Readonly<Record<string, unknown>> | undefined;

const donnee = (blocs: BlocsParCle, cle: string, type: string): unknown => (blocs[cle] ?? []).find((b) => b.blockType === type)?.data;
const cleDeRegle = (r: Reference): string[] => (r?.kind === "rule" && r.key ? [r.key] : []);
const uniques = (l: readonly string[]): string[] => [...new Set(l)];

/** Première vague : ses classes, ses sous-classes et son espèce. */
export function origines(classes: readonly ClasseLue[], espece: Reference): string[] {
  return uniques([...classes.flatMap((c) => [...cleDeRegle(c.class), ...cleDeRegle(c.subclass)]), ...cleDeRegle(espece)]);
}

/** Les aptitudes de ses classes et de ses sous-classes, à leurs niveaux, et les traits de son espèce. */
export function aptitudesDuPersonnage(classes: readonly ClasseLue[], espece: Reference, blocs: BlocsParCle): string[] {
  const deClasse = classes.flatMap((c) =>
    cleDeRegle(c.class).flatMap((cle) => {
      const lu = zClassProgressionBlockData.safeParse(donnee(blocs, cle, "class_progression"));
      return lu.success ? extractFeatureKeysUpToLevel(lu.data.rows as ProgressionRow[], c.level) : [];
    })
  );
  const traits = cleDeRegle(espece).flatMap((cle) => {
    const lu = zSpeciesTraitsBlockData.safeParse(donnee(blocs, cle, "species_traits"));
    return lu.success ? lu.data.traits.flatMap((t) => cleDeRegle(t)) : [];
  });
  return uniques([...deClasse, ...aptitudesAtteintes(sousClassesDuPersonnage(classes), blocs), ...traits]);
}

/** Les dons qu'il a choisis : les réponses aux choix de don de ses aptitudes. */
export function donsChoisis(aptitudes: readonly string[], blocs: BlocsParCle, choices: Choix): string[] {
  const idsDeDon = new Set(
    aptitudes.flatMap((cle) => {
      const lu = zChoicesBlockData.safeParse(donnee(blocs, cle, "choices"));
      return lu.success ? lu.data.grants.filter((g) => g.from.kind === "feat").map((g) => g.id) : [];
    })
  );
  if (idsDeDon.size === 0) return [];
  return uniques(
    Object.entries(choices ?? {}).flatMap(([cle, valeur]) =>
      idsDeDon.has(cle.slice(cle.lastIndexOf(".") + 1)) && Array.isArray(valeur) ? valeur.filter((v): v is string => typeof v === "string") : []
    )
  );
}

/** Ses fiches qui portent des options au jet. */
export function fichesAvecOptions(cles: readonly string[], blocs: BlocsParCle): FicheAvecOptions[] {
  return cles.flatMap((key) => {
    const rollOptions = optionsDuBloc(donnee(blocs, key, "roll_options"));
    return rollOptions.length > 0 ? [{ key, rollOptions }] : [];
  });
}

const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Les réponses citées par la clé de la fiche qui les demande. Un choix d'aptitude de sous-classe est stocké sous
 * `<sous-classe>.<identifiant du nom>` (`hunter.hunter-s-prey`) quand la fiche est `hunter-hunters-prey` : le nom
 * n'est pas lu ici, l'identifiant se reconnaît à la fin de la clé, ponctuation ôtée.
 */
export function choixParFiche(choices: Choix, classes: readonly ClasseLue[], aptitudes: readonly string[]): Choix {
  const prefixes = sousClassesDuPersonnage(classes).flatMap(({ cle }) =>
    uniques(Object.keys(choices ?? {}).flatMap((k) => (k.startsWith(`${cle}.`) ? [k.split(".")[1] ?? ""] : [])).filter((x) => x !== "")).flatMap((nom) =>
      aptitudes.filter((a) => a !== nom && compact(a).endsWith(compact(nom))).map((key) => ({ key, choicePrefix: `${cle}.${nom}` }))
    )
  );
  return prefixes.length === 0 ? choices : (choixParRegle(choices as Parameters<typeof choixParRegle>[0], prefixes) as Choix);
}
