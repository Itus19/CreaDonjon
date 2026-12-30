import "server-only";
import { echeancesALaTable } from "@/src/server/services/mortsAnimesALaTable";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  CARACS,
  EFFETS_DE_PEUR_EN_PLUS,
  MINUTES_PAR_JOUR,
  REMEDES,
  avancerApresLesReposEnAttente,
  consequenceVide,
  contagionDuSrd,
  dejaAtteint,
  effrayer,
  exposerALaContagion,
  exposerAuPoison,
  fusionner,
  grandStress,
  minuteDeJeu,
  poisonDuSrd,
  type Consequence,
  type MomentDAffliction,
} from "@/src/core/rules/afflictions";
import { advanceSceneTime } from "@/src/core/rules/scene";
import { faitDeMalediction, maledictionDuSrd, poserUneMalediction, tenirUnObjetMaudit, zMaledictionPosee } from "@/src/core/rules/maledictions";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { isCampaignGm } from "@/src/server/repos/campaigns";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { convalescenceEnBase, MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { avancerLesAfflictionsEnBase, effetsDesPorteurs, epuisementDuPorteur, jetsDesPorteurs, jouerLaConsequence, natureDuPorteur, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import { getCampaign } from "@/src/server/services/campaigns";
import { serverRng } from "@/src/server/services/rng";
import { effetDUneDose, substanceDuMonde } from "@/src/server/services/substances";

/**
 * V4-94 — ce que le MJ fait des afflictions à la table (option C de Gab) : le
 * même geste depuis les « Gestes du MJ » d'une créature en combat et depuis la
 * page « Afflictions » des Outils du MJ, pour plusieurs personnes ou hors
 * combat. Le MJ choisit ; le moteur lance les dés (règle 8) et écrit.
 */

type TypedClient = SupabaseClient<Database>;

const zCle = z.string().min(1).max(80);
export const zGesteDAffliction = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("poison"), cle: zCle, dd: z.number().int().min(1).max(30).optional(), aSonInsu: z.boolean().optional(), dosePartielle: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal("contagion"), cle: zCle, aSonInsu: z.boolean().optional(), parPropagation: z.boolean().optional() }).strict(),
  // V4-218 : une dose d'une substance du catalogue ; ce qu'elle fait vient des règles du monde.
  z.object({ kind: z.literal("substance"), cle: zCle }).strict(),
  z.object({ kind: z.literal("peur"), dd: z.number().int().min(1).max(30), source: z.string().trim().min(1).max(80), enPlus: z.array(z.enum(EFFETS_DE_PEUR_EN_PLUS)).max(3).optional() }).strict(),
  z
    .object({
      kind: z.literal("stress"),
      dd: z.number().int().min(1).max(30),
      source: z.string().trim().min(1).max(80),
      des: z.number().int().min(1).max(20),
      caracteristique: z.enum(CARACS).optional(),
      moitieSiReussi: z.boolean().optional(),
    })
    .strict(),
  z.object({ kind: z.literal("remede"), remede: z.enum(REMEDES) }).strict(),
  z.object({ kind: z.literal("secouer") }).strict(),
  z.object({ kind: z.literal("convalescence") }).strict(),
  z.object({ kind: z.literal("jour") }).strict(),
  // V4-95 (esquisse D) : une malédiction du SRD (`cle`) ou écrite par le MJ (`def`), posée sur les cibles ; ou levée (fin de récit).
  z.object({ kind: z.literal("malediction"), cle: zCle.optional(), def: zMaledictionPosee.optional() }).strict().refine((g) => (g.cle === undefined) !== (g.def === undefined), { message: "Une malédiction du SRD ou une écrite, pas les deux." }),
  z.object({ kind: z.literal("lever_malediction"), instanceId: z.string().uuid() }).strict(),
  // V4-95 (« Compléter d'abord ») : un monstre sans fiche du wiki tient un objet maudit (il n'a pas de sac où le mettre).
  z.object({ kind: z.literal("objet_maudit"), cle: zCle }).strict(),
]);
export type GesteDAffliction = z.infer<typeof zGesteDAffliction>;
export const zCorpsDAffliction = z.object({ cibles: z.array(z.string().min(1).max(80)).max(40), geste: zGesteDAffliction }).strict();

/** Une affliction en cours, telle que le MJ la lit (il voit tout, même ce qu'ignore le porteur). */
export interface AfflictionLue {
  instanceId: string;
  nom: string;
  famille: string;
  aSonInsu: boolean;
  dormante: boolean;
  reussites: number | null;
  pourFinir: number | null;
  epuisement: number | null;
  etats: string[];
}
export interface PorteurLu {
  cle: string;
  nom: string;
  enCombat: boolean;
  afflictions: AfflictionLue[];
}
export interface VueDesAfflictions {
  porteurs: PorteurLu[];
  /** La minute de jeu de la scène, si la campagne en a une. */
  maintenant: number | null;
}

const nomReel = (e: ActiveDurableEffect): string => {
  const cle = e.affliction?.cle ?? "";
  return poisonDuSrd(cle)?.nom ?? contagionDuSrd(cle)?.nom ?? e.label;
};

function lire(e: ActiveDurableEffect): AfflictionLue {
  const a = e.affliction!;
  return {
    instanceId: e.instanceId,
    nom: a.ignore ? `${nomReel(e)} (à son insu)` : e.label,
    famille: a.famille,
    aSonInsu: a.ignore === true,
    dormante: a.dormante === true,
    reussites: a.dependance?.installee?.reussites ?? a.reussites ?? null,
    pourFinir: a.dependance?.installee ? a.dependance.regle.reussites : (a.repetition?.pourFinir ?? null),
    epuisement: a.dependance?.epuisement ?? a.epuisement ?? null,
    etats: e.conditions,
  };
}

function lireMalediction(e: ActiveDurableEffect): AfflictionLue {
  return { instanceId: e.instanceId, nom: e.label, famille: "malediction", aSonInsu: false, dormante: false, reussites: null, pourFinir: null, epuisement: null, etats: e.conditions };
}

/** La vue du MJ : les porteurs de la campagne, leurs afflictions, les listes du SRD. Trois lectures (personnages, combat, effets) et la scène. */
export async function vueDesAfflictions(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<VueDesAfflictions | "forbidden"> {
  if (!(await isCampaignGm(supabase, { campaignId: p.campaignId, userId: p.userId }))) return "forbidden";
  const [{ porteurs }, scene] = await Promise.all([porteursDeLaCampagne(supabase, p.campaignId), getSceneState(supabase, p.campaignId)]);
  const effets = porteurs.length > 0 ? await effetsDesPorteurs(supabase, p.campaignId, porteurs) : [];
  return {
    porteurs: porteurs.map((x) => ({
      cle: x.cle,
      nom: x.nom,
      enCombat: x.participant !== null,
      afflictions: [
        ...effets.filter((e) => e.bearer === x.cle && e.affliction && !e.affliction.cle.startsWith("immunite:") && e.affliction.famille !== "enduit").map(lire),
        // V4-95 : ses malédictions, que le MJ peut lever (fin de récit).
        ...effets.filter((e) => e.bearer === x.cle && e.malediction).map(lireMalediction),
      ],
    })),
    maintenant: scene ? minuteDeJeu(scene.time) : null,
  };
}

/**
 * Joue le geste du MJ sur les porteurs choisis (`cibles` : leurs clés). « Un
 * jour passe » avance l'horloge de la scène d'un jour et fait suivre les
 * afflictions de tous (jets de 24 heures, aube, minuit, incubation).
 */
export async function jouerLAffliction(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; cibles: readonly string[]; geste: GesteDAffliction },
): Promise<{ faits: string[] } | "forbidden" | "not_found" | { erreur: string }> {
  if (!(await isCampaignGm(supabase, { campaignId: p.campaignId, userId: p.userId }))) return "forbidden";
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const scene = await getSceneState(supabase, p.campaignId);
  const maintenant = scene ? minuteDeJeu(scene.time) : 0;
  const g = p.geste;

  if (g.kind === "jour") {
    if (!scene) return { erreur: "La campagne n'a pas encore d'horloge de scène." };
    const apres = advanceSceneTime(scene, MINUTES_PAR_JOUR);
    await putSceneState(supabase, { campaignId: p.campaignId, state: apres, updatedBy: p.userId });
    const faits = await avancerLesAfflictionsEnBase(supabase, { campaignId: p.campaignId, callerId: p.userId, moment: { kind: "temps", jusqua: maintenant + MINUTES_PAR_JOUR }, note: "Un jour passe : poisons et maladies", moteur: MOTEUR_DES_AFFLICTIONS });
    // V4-195 (Animation des morts) : l'emprise de 24 heures des morts-vivants animés à la table prend fin.
    const pjs = (await porteursDeLaCampagne(supabase, p.campaignId)).porteurs.filter((x) => x.estPj && x.entityId);
    for (const x of pjs) faits.push(...(await echeancesALaTable(supabase, { campaignId: p.campaignId, entityId: x.entityId!, entityName: x.nom, callerIsGm: true, callerId: p.userId, scene: apres })));
    return { faits: ["Un jour passe.", ...faits] };
  }

  if (g.kind === "lever_malediction") {
    const porteurs = (await porteursDeLaCampagne(supabase, p.campaignId)).porteurs.filter((x) => p.cibles.includes(x.cle));
    const effets = await effetsDesPorteurs(supabase, p.campaignId, porteurs);
    const e = effets.find((x) => x.instanceId === g.instanceId && x.malediction !== undefined);
    if (!e) return { erreur: "Malédiction introuvable." };
    const qui = porteurs.find((x) => x.cle === e.bearer)?.nom ?? "La créature";
    const faits = await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.userId, combatId: null, porteurs, consequence: { ...consequenceVide(), retirer: [e.instanceId], faits: [`${qui} est libéré·e de ${e.label}.`] }, avant: effets, note: "Malédiction levée", moteur: MOTEUR_DES_AFFLICTIONS });
    return { faits };
  }

  if (g.kind === "convalescence") {
    if (p.cibles.length === 0) return { erreur: "Choisissez au moins une personne." };
    const faits = await convalescenceEnBase(supabase, { campaignId: p.campaignId, callerId: p.userId, porteurs: p.cibles });
    return { faits: faits.length > 0 ? faits : ["Personne n'a de contagion à combattre."] };
  }

  const { porteurs: tous, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const porteurs = tous.filter((x) => p.cibles.includes(x.cle));
  if (porteurs.length === 0) return { erreur: "Choisissez au moins une personne." };
  const effets = await effetsDesPorteurs(supabase, p.campaignId, porteurs);
  const jets = await jetsDesPorteurs(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteurs, moteur: MOTEUR_DES_AFFLICTIONS });
  // Le round de pose n'est lu par aucune fin d'affliction (elles comptent en minutes ou par jet de fin de tour).
  const round = null;

  const substance = g.kind === "substance" ? await substanceDuMonde(supabase, campagne.worldId, g.cle) : null;
  if (substance && "erreur" in substance) return substance;
  let c: Consequence = consequenceVide();
  let note = "Afflictions";
  const dejaDit: string[] = [];
  for (const x of porteurs) {
    const pose = { porteur: x.cle, source: x.cle, qui: x.nom, round, maintenant };
    const siens = effets.filter((e) => e.bearer === x.cle);
    const j = jets.get(x.cle)!;
    if (g.kind === "poison") {
      const brut = poisonDuSrd(g.cle);
      if (!brut) return { erreur: "Poison inconnu." };
      const poison = g.dd && brut.sauvegarde ? { ...brut, sauvegarde: { ...brut.sauvegarde, dd: g.dd } } : brut;
      note = `Poison : ${poison.nom}`;
      c = fusionner(c, exposerAuPoison(poison, { ...pose, aSonInsu: g.aSonInsu === true, dosePartielle: g.dosePartielle === true }, j));
    } else if (g.kind === "contagion") {
      const contagion = contagionDuSrd(g.cle);
      if (!contagion) return { erreur: "Contagion inconnue." };
      note = `Contagion : ${contagion.nom}`;
      const nature = await natureDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: x, moteur: MOTEUR_DES_AFFLICTIONS });
      c = fusionner(c, exposerALaContagion(contagion, { ...pose, aSonInsu: g.aSonInsu === true, ...nature, dejaAtteinte: dejaAtteint(siens, x.cle, contagion.cle), parPropagation: g.parPropagation === true }, j));
    } else if (substance) {
      note = `Une dose : ${substance.nom}`;
      const r = await effetDUneDose(supabase, { campaignId: p.campaignId, callerId: p.userId, combatId, porteur: x, effets: siens, jets: j, maintenant, substance });
      dejaDit.push(`${x.nom} prend une dose de « ${substance.nom} ».`, ...r.faits);
      c = fusionner(c, r.consequence);
    } else if (g.kind === "peur") {
      note = `Peur : ${g.source}`;
      c = fusionner(c, effrayer({ ...pose, dd: g.dd, nomDeLaSource: g.source, ...(g.enPlus ? { enPlus: g.enPlus } : {}) }, j));
    } else if (g.kind === "stress") {
      note = `Grand stress : ${g.source}`;
      c = fusionner(
        c,
        grandStress({ ...pose, dd: g.dd, nomDeLaSource: g.source, degats: { nombre: g.des, faces: 6, type: "psychic" }, ...(g.caracteristique ? { caracteristique: g.caracteristique } : {}), ...(g.moitieSiReussi ? { moitieSiReussi: true } : {}) }, j),
      );
    } else if (g.kind === "malediction") {
      const def = g.def ?? (g.cle ? maledictionDuSrd(g.cle) : null);
      if (!def) return { erreur: "Malédiction inconnue." };
      note = `Malédiction : ${def.nom}`;
      const expo = def.exposition ? j.sauvegarde(def.exposition.ability, "normal") : null;
      if (def.exposition && expo !== null && expo >= def.exposition.dc) {
        c = fusionner(c, { ...consequenceVide(), faits: [`${x.nom} résiste à ${def.nom} (${expo} contre DD ${def.exposition.dc}).`] });
      } else {
        const effet = poserUneMalediction(def, { porteur: x.cle, source: p.userId, id: crypto.randomUUID(), ...(g.cle ? { cle: g.cle } : {}) });
        c = fusionner(c, { ...consequenceVide(), poser: [{ ...effet, ruleKey: g.cle ?? "malediction" }], faits: [faitDeMalediction(x.nom, effet)] });
      }
    } else if (g.kind === "objet_maudit") {
      note = "Objet maudit tenu";
      if (x.entityId || !x.participant) {
        c = fusionner(c, { ...consequenceVide(), faits: [`${x.nom} a une fiche : l'objet maudit se met dans son sac, et la malédiction se pose quand il s'y lie.`] });
        continue;
      }
      const tenu = tenirUnObjetMaudit(g.cle, { porteur: x.cle, source: p.userId, tirage: serverRng.nextInt(3) });
      if (!tenu) return { erreur: "Objet maudit inconnu." };
      c = fusionner(c, { ...consequenceVide(), poser: [{ ...tenu.effet, ruleKey: g.cle }], faits: [`${x.nom} tient l'objet maudit : ${tenu.fait}.`] });
    } else {
      const moment: MomentDAffliction = g.kind === "remede" ? { kind: "remede", porteur: x.cle, remede: g.remede, maintenant } : { kind: "secoue", porteur: x.cle };
      note = g.kind === "remede" ? "Remède" : "On secoue le dormeur";
      const niveau = await epuisementDuPorteur(supabase, { campaignId: p.campaignId, porteur: x, effets: siens });
      c = fusionner(c, avancerApresLesReposEnAttente(siens, moment, x.cle, j, { qui: () => x.nom, epuisement: () => niveau }));
    }
  }
  if (c.faits.length === 0 && c.poser.length === 0 && c.remplacer.length === 0 && c.retirer.length === 0) return { faits: dejaDit.length > 0 ? dejaDit : ["Rien ne change."] };
  const faits = await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.userId, combatId, porteurs, consequence: c, avant: effets, note, moteur: MOTEUR_DES_AFFLICTIONS });
  return { faits: [...dejaDit, ...faits] };
}
