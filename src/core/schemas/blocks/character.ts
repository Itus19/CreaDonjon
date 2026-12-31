import { z } from "zod";
import { zPronouns } from "../../rules/pronouns";
import { ASCENDANCES_MAX } from "../../worldgen/especes";
import { zBlockReference } from "./reference";
import { zAbilityScores } from "./abilities";
import { zGameDate } from "../calendar";
import { FOYERS } from "../../rules/foyers";
import { convertirLignage } from "../../rules/lignages";

const zClassLevel = z.object({
  class: zBlockReference,
  level: z.number().int().positive(),
  subclass: zBlockReference.nullable(),
  /** PV jetes niveau par niveau au-dela du tout premier (V2-G1) — voir `ClassLevel.hpRolls` dans `src/core/rules/sheet.ts`. `.default([])` : les blocs ecrits avant cette fonctionnalite n'ont pas ce champ. */
  hp_rolls: z.array(z.number().int().positive()).default([]),
});

/**
 * Le genre d'un personnage, en donnee (V1-C4, specs/arbitrage-modifications.md
 * §3.9). `unspecified` (« on ne sait pas ») et `neutral` (« ni l'un ni
 * l'autre ») sont deux etats distincts, jamais confondus — c'est le choix
 * par defaut a la creation qui vaut `unspecified`, jamais `neutral`.
 */
const zGender = z.union([
  z.enum(["feminine", "masculine", "neutral", "unspecified"]),
  z.object({ custom: z.string().min(1) }),
]);

/**
 * Bloc `character` (specs/wiki-liens-et-personnages.md §B1, specs/wiki-blocs.md
 * §4.1) : le build, rien d'autre. Espece, classe(s), niveau, caracteristiques
 * attribuees, choix — jamais une valeur derivee (CA, PV, modificateurs...),
 * toujours recalculee par characterSheet() (src/core/rules/sheet.ts) a
 * l'affichage. `.strict()` fait echouer la validation si un champ derive
 * s'y glisse par erreur plutot que de le tolerer silencieusement.
 *
 * `gender`/`pronouns` optionnels (`.optional()`, pas `.default()`) : les
 * blocs `character` ecrits avant V1-C4 n'ont ni l'un ni l'autre, et
 * `.strict()` doit continuer a les valider tels quels plutot que d'inventer
 * une valeur qui n'a jamais ete choisie.
 *
 * `given_name`/`family_name`/`birth` (V3.1-48) : memes regles, optionnels.
 *
 * `age` (V3-Z1) suit exactement le meme chemin : optionnel, jamais de valeur
 * par defaut. Un entier plutot qu'une chaine — il se relit et se compare ;
 * l'unite reste celle du monde, et une table qui veut ecrire « d'age mur »
 * le fait dans son infobox, comme avant.
 */
// V4-58 (lecture tolérante, specs/editeur-de-fiche.md §3) : un personnage d'avant les fiches de lignage
// (choix `elven-lineage.lineage`…) se relit dans la nouvelle forme, base comme sauvegarde en fichier.
export const zCharacterBlockData = z.preprocess(
  (v) => {
    const r = convertirLignage(v);
    return r.kind === "converti" ? r.data : v;
  },
  z
    .object({
      __v: z.literal(1),
      species: zBlockReference.nullable(),
      /** V4-34 : l'autre espèce d'une personne qui en a deux dans sa famille. Pour la page et le portrait ; aucun effet de règle, `species` seule compte. */
      ancestries: z.array(zBlockReference).max(ASCENDANCES_MAX).optional(),
      background: zBlockReference.nullable(),
      classes: z.array(zClassLevel),
      abilities: z.object({
        method: z.enum(["standard_array", "point_buy", "roll"]),
        base: zAbilityScores,
      }),
      // Les valeurs varient par cle : tableau de choix multiples, ou objet
      // structure pour une augmentation de caracteristique (§B2). Cle
      // qualifiee par origine (ex. "fighter.l1.c1") pour eviter toute
      // collision entre classes en cas de multiclassage.
      choices: z.record(z.string(), z.unknown()),
      hp_method: z.enum(["fixed", "rolled"]),
      portrait_asset_id: z.string().nullable(),
      gender: zGender.optional(),
      /** V3.1-193 : des jeux connus et une saisie libre ; un ancien texte se relit comme saisie libre (`zPronouns`). */
      pronouns: zPronouns.optional(),
      /** Ancien champ (V3-Z1), garde en LECTURE pour les fiches anterieures a V3.1-48 : l'age affiche vient de `birth` quand il existe (regle 16, ADR 0063). */
      age: z.number().int().nonnegative().optional(),
      given_name: z.string().optional(),
      family_name: z.string().optional(),
      /** Naissance au calendrier du monde (V3.1-48) : l'age est DERIVE de cette date et de la date du jour en jeu (`ageAt`). */
      birth: zGameDate.optional(),
      /** Mort au calendrier du monde (V3.1-74, ADR 0063) : « défunt » = `death` renseigné, jamais un booléen à part (règle 16). */
      death: zGameDate.optional(),
      /** V5-25 (`specs/regles-sans-classes.md` §5) : sans classe, ce qu'on est de naissance. Les dons et les tares portés, ceux du sang et du sort compris ; `of`, ce qu'il a fallu nommer. */
      gifts: z.array(z.object({ key: z.string().min(1).max(120), of: z.string().min(1).max(120).optional() })).max(30).optional(),
      /** V5-25 : qui l'a élevée, et de quelle origine ; un foyer, ou deux à la suite. `by` : leurs pages. Ses heures, elles, sont dans l'état de jeu. */
      upbringing: z
        .object({
          homes: z.array(z.object({ home: z.enum(FOYERS), origin: z.string().min(1).max(120), by: z.array(zBlockReference).max(4).optional() })).min(1).max(2),
          literate: z.boolean(),
        })
        .optional(),
    })
    .strict(),
);
export type CharacterBlockData = z.infer<typeof zCharacterBlockData>;
