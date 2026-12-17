import { z } from "zod";
import donnees from "../../../data/srd/pieges-2024.json";
import { ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";
import { TAILLES } from "./tailles";
import { parseFormula } from "../formula/parser";

/**
 * V4-96 — Les pièges d'exemple du SRD 5.2.1 (« Traps », « Pièges »), lus
 * dans `data/srd/pieges-2024.json` et jamais écrits ici. Validés au
 * chargement, comme `actionsSrd.ts` : un chiffre mal saisi casse les tests,
 * pas une partie. Chaque formule passe par le parser fermé dès la lecture.
 *
 * Module PUR : un import de données, aucune lecture réseau.
 */

const zSkill = z.enum(SKILLS as unknown as [Skill, ...Skill[]]);
const zAbility = z.enum(ABILITIES as unknown as [Ability, ...Ability[]]);
const zFormule = z
  .string()
  .min(1)
  .refine((s) => {
    try {
      parseFormula(s);
      return true;
    } catch {
      // catch-attendu : une formule illisible refuse la donnée ; la raison est le message du refus.
      return false;
    }
  }, "formule illisible");

/** Ce qui déclenche le piège : un fil tendu, une dalle de pression, le couvercle d'une fosse (le sol), ou la serrure d'un objet. */
export const DECLENCHEURS = ["fil", "dalle", "couvercle", "serrure"] as const;
export type Declencheur = (typeof DECLENCHEURS)[number];

/** Ce qu'il faut remarquer, et comment : l'action (Chercher ou Étudier), la compétence et le DD. */
const zDetection = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,20}$/),
  action: z.enum(["chercher", "etudier"]),
  competence: zSkill,
  dd: z.number().int().min(1).max(40),
  quoi: z.string().min(1),
});

/**
 * Comment on neutralise ce qu'on a remarqué (`requiert` : l'id d'une détection) :
 * sans test (`auto`), avec un objet du sac (`objet`, sa clé SRD), par un sort
 * (`sort`, sa clé), ou par un test (`test`) dont l'échec peut déclencher le piège.
 */
const zNeutralisation = z.discriminatedUnion("facon", [
  z.object({ id: z.string().min(1), facon: z.literal("auto"), requiert: z.string().min(1), texte: z.string().min(1) }),
  z.object({ id: z.string().min(1), facon: z.literal("objet"), requiert: z.string().min(1), objet: z.string().min(1), texte: z.string().min(1) }),
  z.object({ id: z.string().min(1), facon: z.literal("sort"), requiert: z.string().min(1), sort: z.string().min(1), texte: z.string().min(1) }),
  z.object({
    id: z.string().min(1),
    facon: z.literal("test"),
    requiert: z.string().min(1),
    competence: zSkill,
    dd: z.number().int().min(1).max(40),
    echecDeclenche: z.boolean(),
    texte: z.string().min(1),
  }),
]);

const zEtatDuPiege = z.object({
  /** La clé d'un état du SRD (`poisoned`, `restrained`, `prone`). */
  cle: z.string().min(1),
  /** Une durée chiffrée ; absente avec `jusquA` absent : l'état reste jusqu'à ce qu'une règle le retire (À terre). */
  duree: z.object({ unit: z.enum(["round", "minute", "hour", "day"]), amount: z.number().positive() }).optional(),
  /** `liberation` : jusqu'à ce que la créature s'en libère (le filet : `liberation` du palier). */
  jusquA: z.literal("liberation").optional(),
});

const zPalier = z.object({
  niveaux: z.tuple([z.number().int().min(1).max(20), z.number().int().min(1).max(20)]),
  gravite: z.enum(["problematique", "meurtrier"]),
  /** `null` : pas de sauvegarde, l'effet s'applique (la chute dans la fosse). */
  sauvegarde: z.object({ carac: zAbility, dd: z.number().int().min(1).max(40), reussiteDesLaTaille: z.enum(TAILLES).optional() }).nullable(),
  moitieSurReussite: z.boolean(),
  /** `fois` : le nombre de coups, lancé (1d3 fléchettes de 1d6 chacune). */
  degats: z.array(z.object({ formule: zFormule, fois: zFormule.optional(), type: z.string().min(1) })),
  etats: z.array(zEtatDuPiege).optional(),
  liberation: z.object({ competence: zSkill, dd: z.number().int().min(1).max(40) }).optional(),
  zone: z.object({ forme: z.enum(["cone", "line", "sphere", "cube"]), metres: z.number().positive() }).optional(),
  profondeurMetres: z.number().positive().optional(),
});

const zPiege = z.object({
  cle: z.string().regex(/^[a-z0-9-]{1,40}$/),
  nom: z.string().min(1),
  nomSrd: z.string().min(1),
  nomEn: z.string().min(1),
  declencheur: z.enum(DECLENCHEURS),
  declencheurTexte: z.string().min(1),
  /** `sol` : une pièce ou un passage ; `objet` : un objet nommé (le coffre, la porte). */
  sur: z.enum(["sol", "objet"]),
  /** `null` : inerte après s'être déclenché ; sinon il se réarme au début du tour suivant, `max` fois au plus (`null` : sans limite). */
  reArme: z.object({ max: z.number().int().positive().nullable() }).nullable(),
  detection: z.array(zDetection).min(1),
  neutralisation: z.array(zNeutralisation).min(1),
  /** Ce qui l'évite sans le désarmer (la bonne clef, le sort Déblocage), en mots. */
  evitement: z.array(z.string().min(1)),
  /** Ce qui reste après (les débris, le couvercle ouvert), en mots, pour la narration. */
  apres: z.string().min(1).nullable(),
  /**
   * Un piège qui continue après s'être déclenché (la pierre qui roule) : il avance de `metresParTour`
   * à chaque round jusqu'à un mur, et frappe chaque créature sur son chemin (le MJ les désigne).
   * `ralentir` : le test qui le freine d'autant de mètres. Facultatif.
   */
  course: z
    .object({ metresParTour: z.number().positive(), ralentir: z.object({ competence: zSkill, dd: z.number().int().min(1).max(40), metres: z.number().positive() }).nullable() })
    .optional(),
  paliers: z.array(zPalier).min(1),
});

export type PiegeSrd = z.infer<typeof zPiege>;
export type PalierDePiege = z.infer<typeof zPalier>;
export type DetectionDePiege = z.infer<typeof zDetection>;
export type NeutralisationDePiege = z.infer<typeof zNeutralisation>;

const zPieges = z
  .object({ pieges: z.array(zPiege).min(1) })
  .superRefine((d, ctx) => {
    for (const p of d.pieges) {
      const ids = new Set(p.detection.map((x) => x.id));
      for (const n of p.neutralisation) if (!ids.has(n.requiert)) ctx.addIssue({ code: "custom", message: `${p.cle} : la neutralisation ${n.id} requiert une détection inconnue (${n.requiert})` });
      for (const palier of p.paliers) {
        if (palier.niveaux[0] > palier.niveaux[1]) ctx.addIssue({ code: "custom", message: `${p.cle} : tranche de niveaux à l'envers` });
        if (palier.etats?.some((e) => e.jusquA === "liberation") && !palier.liberation) ctx.addIssue({ code: "custom", message: `${p.cle} : un état jusqu'à libération sans test de libération` });
      }
    }
  });

export function lirePiegesSrd(brut: unknown): PiegeSrd[] {
  return zPieges.parse(brut).pieges;
}

/** Les pièges, lus une fois au chargement du module. */
export const PIEGES_SRD: readonly PiegeSrd[] = lirePiegesSrd(donnees);

export function piegeSrd(cle: string): PiegeSrd | null {
  return PIEGES_SRD.find((p) => p.cle === cle) ?? null;
}
