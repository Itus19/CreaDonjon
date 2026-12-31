import { z } from "zod";
import { SeededRng } from "../dice/rng";
import type { CranDeViolence } from "../campaigns/recit";
import { normalizeForMatching } from "../linker/normalize";
import { deriveSeed } from "../worldgen/seed";
import { ATTEINTES, CORPS_SANS_ZONE, NOMS_DES_ZONES, PLAIES, VERBES_DE_PLAIE } from "@/src/i18n/plume/violenceFr";
import type { FaitNarrable, Ref } from "./fait";

/**
 * V4-390 — Où un coup porte, d'après la forme de la créature et le type des dégâts. La zone est du récit : aucune
 * règle n'en découle. Elle ne se stocke pas (règle 16), elle se recalcule du fait, à graine fixe. Module PUR.
 */
export const FORMES_DU_CORPS = ["humain", "quadrupede", "aile", "oiseau", "serpent", "poisson", "insecte", "vase", "inconnue"] as const;
export type FormeDuCorps = (typeof FORMES_DU_CORPS)[number];
export const ZONES_DU_CORPS = ["crane", "tete", "gorge", "cou", "poitrine", "poitrail", "ventre", "abdomen", "flanc", "echine", "epaule", "bras", "jambe", "patte", "aile", "queue", "corps"] as const;
export type ZoneDuCorps = (typeof ZONES_DU_CORPS)[number];
export type TypeDArme = "slashing" | "piercing" | "bludgeoning";
export const estUneArme = (type: string): type is TypeDArme => type === "slashing" || type === "piercing" || type === "bludgeoning";

/** Ce que la plume sait du corps touché. */
export interface CorpsTouche {
  forme: FormeDuCorps;
  saigne: boolean;
}

type Zones = Readonly<Record<TypeDArme, readonly ZoneDuCorps[]>>;
/** `mortel` : le coup qui abat, jamais la même zone pour une lame et pour une masse ; `grave` : celui qui laisse debout. */
export const ZONES_TOUCHEES: Readonly<Record<FormeDuCorps, { mortel: Zones; grave: Zones } | null>> = {
  humain: {
    mortel: { slashing: ["gorge", "ventre"], piercing: ["gorge", "poitrine", "ventre"], bludgeoning: ["crane", "poitrine"] },
    grave: { slashing: ["epaule", "bras", "jambe", "flanc"], piercing: ["epaule", "bras", "jambe", "flanc"], bludgeoning: ["epaule", "bras", "jambe", "flanc"] },
  },
  quadrupede: {
    mortel: { slashing: ["gorge", "ventre"], piercing: ["gorge", "poitrail", "flanc"], bludgeoning: ["crane", "echine"] },
    grave: { slashing: ["patte", "flanc", "epaule"], piercing: ["patte", "flanc", "epaule"], bludgeoning: ["patte", "flanc", "epaule"] },
  },
  aile: {
    mortel: { slashing: ["gorge", "ventre"], piercing: ["gorge", "poitrail", "flanc"], bludgeoning: ["crane", "echine"] },
    grave: { slashing: ["patte", "flanc", "aile"], piercing: ["patte", "flanc", "aile"], bludgeoning: ["patte", "flanc", "aile"] },
  },
  oiseau: {
    mortel: { slashing: ["cou", "ventre"], piercing: ["cou", "ventre"], bludgeoning: ["tete"] },
    grave: { slashing: ["aile", "patte"], piercing: ["aile", "patte"], bludgeoning: ["aile"] },
  },
  serpent: { mortel: { slashing: ["corps"], piercing: ["tete", "corps"], bludgeoning: ["tete"] }, grave: { slashing: ["corps", "queue"], piercing: ["corps", "queue"], bludgeoning: ["corps", "queue"] } },
  poisson: { mortel: { slashing: ["ventre"], piercing: ["ventre", "flanc"], bludgeoning: ["tete"] }, grave: { slashing: ["flanc", "queue"], piercing: ["flanc", "queue"], bludgeoning: ["flanc", "queue"] } },
  insecte: { mortel: { slashing: ["abdomen"], piercing: ["abdomen", "tete"], bludgeoning: ["tete"] }, grave: { slashing: ["patte"], piercing: ["patte", "abdomen"], bludgeoning: ["patte"] } },
  // Une vase n'a ni gorge ni ventre ; une forme qu'on ne sait pas lire ne s'invente pas.
  vase: null,
  inconnue: null,
};

// --- la forme, lue sur la fiche -----------------------------------------------------

/** Le nom d'abord (clé du ruleset ou nom français), du plus précis au plus large. */
const PAR_NOM: readonly (readonly [RegExp, FormeDuCorps])[] = [
  [/\b(?:nuee|swarm|essaim|hydre|hydra|kraken|pieuvre|poulpe|octopus|crabe?|centaure?|merfolk|triton|sirene|merrow|lamia|lamie|marilith|drider|otyugh|roper)\b/, "inconnue"],
  [/\b(?:serpent|snake|vipere|viper|couleuvre|constrictor|boa|naga|couatl|behir|purple worm|ver pourpre)\b/, "serpent"],
  [/\b(?:requin|shark|poisson|piranha|hippocampe|sea horse|orque|killer whale|baleine|brochet)\b/, "poisson"],
  [/\b(?:araignee|spider|scorpion|mille pattes|centipede|guepe|wasp|mouche|fly|scarabee|beetle|ankheg|remorhaz|rust monster|oxydeur)\b/, "insecte"],
  [/\b(?:ours hibou|hibours|owlbear|loup|wolf|worg|dog|chien|molosse|hound|warhorse|cheval|horse|minotaur skeleton)\b(?!.*garou)/, "quadrupede"],
  [/\b(?:griffon|hippogriffe?|pegase|pegasus|manticore|chimere|chimera|sphinx|gynosphinx|androsphinx|wiverne|wyvern|vouivre)\b/, "aile"],
  [/\b(?:aigle|eagle|faucon|hawk|hibou|chouette|owl|corbeau|raven|vautour|vulture|roc|stirge|stryge|cockatrice|cocatrix|axe beak|bec de hache|chauve souris|bat|pteranodon)\b/, "oiseau"],
  [/\b(?:singe|gorille|ape|baboon|babouin|squelette|skeleton|zombie|goule|ghoul|ghast|bleme|wight|necrophage|vampire|momie|mummy|liche?|gobelin|goblin|hobgobelin|hobgoblin|gobelours|bugbear|gnoll|kobold|satyre?|dryade?|guenaude|hag|medusa|meduse|doppelganger|metamorphe|minotaure?|werebear|wereboar|wererat|weretiger|werewolf|garou|lycanthrope|incubus|succubus|incube|succube|deva|planetar|solar|sahuagin|rakshasa|oni)\b/, "humain"],
];
const PAR_TYPE: Readonly<Record<string, FormeDuCorps>> = { humanoid: "humain", giant: "humain", beast: "quadrupede", dragon: "aile", ooze: "vase" };
/** Les créatures de chair saignent : les autres (mort-vivant, artificiel, élémentaire, plante, vase) non, et un type inconnu ne se devine pas. */
const DE_CHAIR: ReadonlySet<string> = new Set(["beast", "humanoid", "giant", "monstrosity", "dragon"]);

export const corpsDeChair = (type: string | null): boolean => type !== null && DE_CHAIR.has(type);

/** `type` : le type de créature du SRD, `null` quand rien ne le dit ; `noms` : le nom, la clé de la fiche. */
export function corpsDeLaCreature(c: { type: string | null; noms: readonly (string | null)[] }): CorpsTouche {
  const saigne = corpsDeChair(c.type);
  if (c.type === "ooze") return { forme: "vase", saigne };
  // Un golem de chair ou un feu qui marche n'ont pas de gorge à trancher.
  if (c.type === "construct" || c.type === "elemental" || c.type === "plant") return { forme: "inconnue", saigne };
  // Une personne peut s'appeler Loup ou Faucon : son type l'emporte sur son nom.
  if (c.type === "humanoid" || c.type === "giant") {
    const marin = c.noms.some((n) => n !== null && /\b(?:merfolk|triton|sirene)\b/.test(mots(n)));
    return { forme: marin ? "inconnue" : "humain", saigne };
  }
  const nom = c.noms.flatMap((n) => (n ? [mots(n)] : [])).join(" ; ");
  const lue = PAR_NOM.find(([r]) => r.test(nom))?.[1];
  // Sans type ni nom connu, rien ne se devine.
  return { forme: lue ?? (c.type ? (PAR_TYPE[c.type] ?? "inconnue") : "inconnue"), saigne };
}
const mots = (s: string) => normalizeForMatching(s).replace(/[^a-z]+/g, " ");

/** Le corps du personnage. */
export const CORPS_HUMAIN: CorpsTouche = { forme: "humain", saigne: true };

// --- le coup ------------------------------------------------------------------------

/** La même zone pour le même coup, où qu'on la demande : au récit, puis sur le corps laissé là. */
export function zoneDuCoup(f: Pick<FaitNarrable, "moyen" | "mesures" | "cible">, forme: FormeDuCorps, mortel: boolean): ZoneDuCorps | null {
  const type = f.moyen?.cle ?? "";
  if (!estUneArme(type)) return null;
  const zones = ZONES_TOUCHEES[forme]?.[mortel ? "mortel" : "grave"][type] ?? [];
  if (zones.length === 0) return null;
  const rng = new SeededRng(deriveSeed(0, "zone", f.cible?.nom ?? "", f.moyen?.nom ?? "", f.mesures?.total ?? 0, f.mesures?.de ?? 0));
  return zones[rng.nextInt(zones.length)]!;
}

/** Ce que fait le coup là où il porte, après son pronom : « tranche la gorge ». `null` : au cran sobre, ou sans zone. */
export function atteinteDite(type: string, zone: ZoneDuCorps | null, cran: CranDeViolence): string | null {
  if (cran === "modest" || zone === null || !estUneArme(type)) return null;
  return (cran === "raw" ? ATTEINTES[type][zone] : undefined) ?? `${VERBES_DE_PLAIE[type].verbe} ${NOMS_DES_ZONES[zone].le}`;
}

/** Ce qu'on voit de la plaie : « la gorge tranchée ». `null` : au cran sobre, ou quand le moteur ne sait pas ce qui a blessé. */
export function plaieDite(type: string, zone: ZoneDuCorps | null, cran: CranDeViolence): string | null {
  if (cran === "modest") return null;
  if (zone === null || !estUneArme(type)) return CORPS_SANS_ZONE[type]?.[cran] ?? null;
  return (cran === "raw" ? PLAIES[type][zone] : undefined) ?? `${VERBES_DE_PLAIE[type].plaie} ${NOMS_DES_ZONES[zone].a}`;
}

// --- ce que le combat laisse ----------------------------------------------------------

/** Une blessure grave, ou un corps, là où le combat l'a laissé. Un fait de la scène, pas un calcul. */
export const zBlessureLaissee = z.object({
  /** L'entité ; pour une créature sans page, sa ligne de combat ; pour un corps du lieu, son rang. */
  id: z.string().min(1).max(80),
  /** Absent : personne que le personnage connaisse. */
  nom: z.string().min(1).max(160).optional(),
  mort: z.boolean(),
  type: z.string().max(20),
  saigne: z.literal(true).optional(),
  zone: z.enum(ZONES_DU_CORPS).nullable(),
  locationId: z.string().min(1).max(64),
  room: z.string().max(80).nullable(),
  jour: z.number().int(),
});
export type BlessureLaissee = z.infer<typeof zBlessureLaissee>;
export const BLESSURES_MAX = 24;
/** Au-delà, il n'en reste rien à décrire. */
const JOURS_D_UN_CORPS = 40;

/** Ce que ce combat laisse à chacun : la zone du dernier coup pour qui est mort, du dernier coup grave pour qui vit. */
export function blessuresDuCombat(p: {
  faits: readonly FaitNarrable[];
  gens: readonly { ref: Ref; id: string; mort: boolean; corps: CorpsTouche }[];
  ici: { locationId: string; room: string | null; jour: number };
}): BlessureLaissee[] {
  return p.gens.flatMap(({ ref: r, id, mort, corps }): BlessureLaissee[] => {
    const portes = p.faits.filter((f) => (f.sorte === "coup" ? f.issue === "reussite" || f.issue === "critique" : f.sorte === "sauvegarde_au_sort" && (f.mesures?.degats ?? 0) > 0) && f.cible?.id === r.id);
    const f = mort ? portes.at(-1) : portes.findLast((x) => (x.mesures?.part_pv ?? 0) >= GRAVE);
    if (!f && !mort) return [];
    const type = f?.moyen?.cle ?? "";
    return [{ id: id.slice(0, 80), nom: r.nom.slice(0, 160), mort, type: type.slice(0, 20), ...(corps.saigne ? { saigne: true as const } : {}), zone: f ? zoneDuCoup(f, corps.forme, mort) : null, ...p.ici }];
  });
}
/** La part des points de vie à partir de laquelle un coup est grave (`situationDuFait`). */
const GRAVE = 0.25;

/** Les anciennes qui comptent encore, puis les neuves : une blessure par personne, la dernière. */
export function garderLesBlessures(avant: readonly BlessureLaissee[], neuves: readonly BlessureLaissee[], jour: number): BlessureLaissee[] {
  const remplacees = new Set(neuves.map((b) => b.id));
  return [...avant.filter((b) => !remplacees.has(b.id) && jour - b.jour <= JOURS_D_UN_CORPS), ...neuves].slice(-BLESSURES_MAX);
}

/** Qui revit n'est plus un corps. */
export const sansLeCorpsDe = (blessures: readonly BlessureLaissee[] | undefined, id: unknown): BlessureLaissee[] | undefined => {
  const reste = (blessures ?? []).filter((b) => b.id !== id);
  return reste.length > 0 ? reste : undefined;
};

/** Les corps que l'on trouve ici. En ville, on les emporte dans la journée. */
export function corpsIci(blessures: readonly BlessureLaissee[], ici: { locationId: string; room: string | null; jour: number; enVille: boolean }): BlessureLaissee[] {
  return blessures.filter((b) => b.mort && b.locationId === ici.locationId && b.room === ici.room && ici.jour - b.jour <= (ici.enVille ? 0 : JOURS_D_UN_CORPS));
}

export const depuisQuand = (jours: number): "frais" | "jours" | "longtemps" => (jours <= 0 ? "frais" : jours <= 7 ? "jours" : "longtemps");

/** Ce qu'un occupant laisse sur ceux qu'il tue (V4-43). */
const TUE_PAR: Readonly<Record<string, readonly string[]>> = { morts: ["bludgeoning", "slashing", "necrotic"], monstres: ["slashing", "piercing"], vases: ["acid"], brigands: ["slashing", "piercing"] };

/** Un lieu tenu par quelque chose garde parfois un mort : une chance sur deux, à graine fixe. */
export function mortDuLieu(p: { graine: number; lieuId: string; occupant: string; locationId: string; jour: number }): BlessureLaissee | null {
  const types = TUE_PAR[p.occupant];
  const rng = new SeededRng(deriveSeed(p.graine, "mort-du-lieu", p.lieuId));
  if (!types || rng.nextInt(2) === 0) return null;
  const type = types[rng.nextInt(types.length)]!;
  const zones = estUneArme(type) ? ZONES_TOUCHEES.humain!.mortel[type] : [];
  return { id: `mort:${p.lieuId}`.slice(0, 80), mort: true, saigne: true, type, zone: zones.length > 0 ? zones[rng.nextInt(zones.length)]! : null, locationId: p.locationId, room: null, jour: p.jour - 2 - rng.nextInt(25) };
}
