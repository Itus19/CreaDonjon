import { z } from "zod";
import donnees from "../../../data/srd/actions-2024.json";
import { ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";
import { COVER_LEVELS, type CoverLevel } from "../worldgen/spacePlan";

/**
 * V4-90 — Les chiffres et les tables du SRD 5.2.1 pour les actions qui
 * restent (Se cacher, Influence, Étude, Utilisation, l'interaction gratuite)
 * et les usages des outils, lus dans `data/srd/actions-2024.json` et jamais
 * écrits ici. Validé au chargement, comme `servicesSrd.ts` : un chiffre mal
 * saisi casse les tests, pas une partie.
 *
 * Module PUR : un import de données, aucune lecture réseau.
 */

const zSkill = z.enum(SKILLS as unknown as [Skill, ...Skill[]]);
const zAbility = z.enum(ABILITIES as unknown as [Ability, ...Ability[]]);
const zCover = z.enum(COVER_LEVELS);

const zActions = z.object({
  seCacher: z.object({ dd: z.number().int().positive(), competence: zSkill, abrisSuffisants: z.array(zCover).min(1) }),
  influencer: z.object({
    ddMin: z.number().int().positive(),
    competences: z.array(zSkill).min(1),
    dressageSur: z.array(z.string().min(1)).min(1),
    attenteApresEchecHeures: z.number().int().positive(),
    /** V4-183 : tromper ou persuader demande une créature qui comprend (table « Influence Checks »). */
    comprendreRequis: z.array(zSkill),
  }),
  etudier: z.object({ domaines: z.array(z.object({ competence: zSkill, types: z.array(z.string().min(1)) })).min(1) }),
  /** V4-185 : revêtir ou ôter une armure prend des minutes ; un bouclier, l'action Utiliser (SRD 5.2.1, « Armor »). */
  armures: z.object({
    minutesPourEnfiler: z.object({ Light: z.number().int().positive(), Medium: z.number().int().positive(), Heavy: z.number().int().positive() }),
    minutesPourRetirer: z.object({ Light: z.number().int().positive(), Medium: z.number().int().positive(), Heavy: z.number().int().positive() }),
    bouclierEnAction: z.boolean(),
  }),
  interaction: z.object({ gratuitesParTour: z.number().int().min(0) }),
  outils: z
    .array(
      z.object({
        cle: z.string().min(1),
        nom: z.string().min(1),
        caracteristique: zAbility,
        usages: z.array(z.object({ cle: z.string().min(1), nom: z.string().min(1), dd: z.number().int().positive(), caracteristique: zAbility, competence: zSkill.optional() })).min(1),
      })
    )
    .min(1),
});

export type ActionsSrd = z.infer<typeof zActions>;
export type OutilSrd = ActionsSrd["outils"][number];
export type UsageDOutil = OutilSrd["usages"][number];

export function lireActionsSrd(brut: unknown): ActionsSrd {
  return zActions.parse(brut);
}

/** Les tables, lues une fois au chargement du module. */
export const ACTIONS_SRD: ActionsSrd = lireActionsSrd(donnees);

/** Le DD de Se cacher (SRD : 15). */
export const DD_SE_CACHER_SRD = ACTIONS_SRD.seCacher.dd;
/** Les abris qui suffisent à se cacher : trois quarts ou total. */
export const ABRIS_POUR_SE_CACHER: readonly CoverLevel[] = ACTIONS_SRD.seCacher.abrisSuffisants;

/** Un outil par sa clé (`thieves-tools`) ; `null` : pas un outil du SRD. */
export function outilSrd(cle: string): OutilSrd | null {
  return ACTIONS_SRD.outils.find((o) => o.cle === cle) ?? null;
}
