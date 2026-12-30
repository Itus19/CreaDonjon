import "server-only";
import { fait, genreDeLaFiche, ref, type FaitNarrable } from "@/src/core/plume/fait";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { premiereTournure } from "@/src/core/rules/actionsCommunes";
import { consequenceVide } from "@/src/core/rules/afflictions";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { connuDuPiege, declenche, palierDuPiege, piegesDeLaPiece, tenterDeNeutraliser } from "@/src/core/rules/pieges";
import { piegeSrd, type NeutralisationDePiege } from "@/src/core/rules/piegesSrd";
import { pieceCourante } from "@/src/core/rules/scene";
import { OUVRIR_PROPREMENT_FR, PIEGES_FR } from "@/src/i18n/piegesFr";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { ecrireLePiege, frapperAvecLePiege, lireLeBlocDesPieges, subirUnPiege } from "@/src/server/services/pieges";
import { getCampaign } from "@/src/server/services/campaigns";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/** Quelle tournure tente quelle façon de neutraliser : un test (désarmer), un objet (caler), ou sans test (le fil, les orifices, le glyphe). */
const GESTE_DE_NEUTRALISATION = {
  desarmer: (n: NeutralisationDePiege) => n.facon === "test",
  caler: (n: NeutralisationDePiege) => n.facon === "objet",
  couper: (n: NeutralisationDePiege) => n.facon === "auto" && n.id === "couper",
  boucher: (n: NeutralisationDePiege) => n.facon === "auto" && n.id === "boucher",
  effacer: (n: NeutralisationDePiege) => n.facon === "auto" && n.id === "effacer",
} as const;

const zJetDuGeste = z.object({
  intent: z.object({ kind: z.literal("skill_check"), action_id: z.string() }),
  check: z.object({ total: z.number(), verdict: z.enum(["success", "fail"]).nullable() }),
});

function jetDuGeste(detail: unknown): { competence: string; total: number; verdict: "success" | "fail" | null } | null {
  const lu = zJetDuGeste.safeParse(detail);
  return lu.success ? { competence: lu.data.intent.action_id, total: lu.data.check.total, verdict: lu.data.check.verdict } : null;
}

function nommeLObjet(reste: string, objet: string): boolean {
  const mots = normalizeForMatching(objet).split(/\s+/).filter((m) => m.length >= 3);
  const r = ` ${normalizeForMatching(reste)} `;
  return mots.length > 0 && mots.some((m) => r.includes(` ${m} `) || r.includes(` ${m}s `));
}

/**
 * V4-96 — les pièges au tour solo, après le tour joué et avant la narration
 * (`apresTour.ts`). Le moteur lit les pièges de la pièce où se tient le
 * personnage et :
 * - le fait subir un piège au sol qu'il n'a pas remarqué, quand il vient
 *   d'entrer dans la pièce (`aBouge`) ;
 * - le fait subir le piège d'une serrure quand la phrase ouvre l'objet
 *   (« j'ouvre le coffre ») autrement qu'avec sa clef ou Déblocage ;
 * - tente de le neutraliser quand la phrase le dit (« je désarme l'aiguille »,
 *   « je cale une pointe de fer sous la dalle », « je coupe le fil ») : un test
 *   lancé ici (règle 8), un objet du sac, ou rien ;
 * - le libère d'un filet (« je me libère du filet ») par un test de Force
 *   (Athlétisme) au DD du piège.
 *
 * Désarmer un piège qu'on n'a pas remarqué, ou qu'il n'y en ait aucun,
 * donnent la même réponse ; les autres gestes (caler, couper…) ne disent
 * rien dans les deux cas. Rend les faits du tour (vide : rien à voir).
 * Coût (docs/QUOTAS.md) : la scène et le bloc « Pièges » du lieu (deux
 * lectures) ; s'il y a un piège dans la pièce, les facettes de la personne ;
 * la fiche du personnage et les écritures seulement quand un geste le touche.
 */
export async function piegesApresTour(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; entityId: string; text: string; eventId: string | null; aBouge: boolean; /** V4-242 : le détail du tour ; un jet déjà lancé pour ce geste sert, aucun second dé. */ detail?: unknown; /** V4-303 : les faits typés du tour s'y rangent. */ types?: FaitNarrable[] },
): Promise<string[]> {
  const types = p.types ?? [];
  const lePersonnage = (c: CharacterActionContext) => ref(c.entityId, c.entityName, { genre: genreDeLaFiche(c.characterData?.gender), estLePersonnage: true });
  const tournure = premiereTournure(p.text, PIEGES_FR, ["ouvrir", "desarmer", "caler", "couper", "boucher", "effacer", "liberer"]);
  if (!tournure && !p.aBouge) return [];
  const jet = jetDuGeste(p.detail);
  // V4-242 : forcer ou crocheter a échoué, l'objet reste fermé et son piège se tait.
  if (tournure?.cle === "ouvrir" && jet?.verdict === "fail") return [];
  // « Je désarme le piège » sans piège remarqué ici : la même réponse qu'il y ait un piège, un bloc, un lieu, ou rien.
  const rienANeutraliser = async (): Promise<string[]> => {
    if (tournure?.cle !== "desarmer") return [];
    const c = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, "fr");
    return c ? [fait(types, { sorte: "rien_a_desamorcer", acteur: lePersonnage(c) })] : [];
  };
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.locationId) return rienANeutraliser();
  const locationId = scene.locationId;
  const bloc = await lireLeBlocDesPieges(supabase, locationId);
  if (!bloc) return tournure?.cle === "liberer" ? [] : rienANeutraliser();
  const ici = piegesDeLaPiece(bloc.data, pieceCourante(scene));
  if (ici.length === 0 && tournure?.cle !== "liberer") return rienANeutraliser();

  const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [locationId], userId: p.callerId })).get(locationId) ?? new Set<string>();
  let ctx: CharacterActionContext | null = null;
  const fiche = async () => (ctx ??= await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, "fr"));
  const subir = async (i: (typeof ici)[number]) => {
    const c = await fiche();
    if (!c) return [];
    const faits = await subirUnPiege(supabase, { campaignId: p.campaignId, callerId: p.callerId, locationId, ctx: c, bloc, instance: i.instance, piege: i.piege, eventId: p.eventId });
    if (!i.piege.course) return faits;
    // La pierre qui roule balaie la pièce : chaque créature du combat en cours (là, avec le personnage) est sur son chemin,
    // puis elle s'arrête contre un mur. Le personnage, seul joué ici, ne la subit qu'une fois.
    const [{ porteurs }, campagne] = await Promise.all([porteursDeLaCampagne(supabase, p.campaignId), getCampaign(supabase, p.campaignId)]);
    for (const autre of porteurs) {
      if (autre.estPj || !autre.participant || !campagne) continue;
      faits.push(...(await frapperAvecLePiege(supabase, { campaignId: p.campaignId, callerId: p.callerId, instance: i.instance, piege: i.piege, victime: { kind: "ligne", ligne: autre.participant, worldId: campagne.worldId }, bloc })));
    }
    const apres = bloc.data.traps.find((t) => t.id === i.instance.id);
    if (apres) await ecrireLePiege(supabase, { bloc, instance: { ...apres, arrete: true }, callerId: p.callerId });
    faits.push(`${i.piege.nom} finit sa course contre un mur.`);
    return faits;
  };

  if (tournure?.cle === "liberer") {
    const c = await fiche();
    const prise = c?.activeEffects.find((e) => e.effectId.startsWith("piege-") && e.conditions.includes("restrained"));
    if (!c || !prise) return [];
    const cle = prise.effectId.replace(/^piege-/, "").replace(/-restrained$/, "");
    const piege = piegeSrd(cle);
    const instance = bloc.data.traps.find((t) => t.cle === cle);
    const liberation = piege && instance ? palierDuPiege(piege, instance.palier)?.liberation : (piege?.paliers[0]?.liberation ?? null);
    if (!piege || !liberation) return [];
    const total = jet?.competence === liberation.competence ? jet.total : serverRng.nextInt(20) + 1 + c.sheet.skills[liberation.competence].mod;
    const effort = {
      sorte: "degagement" as const, acteur: lePersonnage(c), cible: ref(piege.cle, piege.nom.toLowerCase()),
      moyen: { cle: liberation.competence, nom: "Force (Athlétisme)" }, mesures: { total, dd: liberation.dd },
    };
    if (total < liberation.dd) return [fait(types, { ...effort, issue: "echec" })];
    const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
    const pj = porteurs.find((x) => x.cle === c.entityId) ?? { cle: c.entityId, nom: c.entityName, entityId: c.entityId, participant: null, estPj: true };
    await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [pj], consequence: { ...consequenceVide(), retirer: [prise.instanceId] }, avant: [prise], note: piege.nom, moteur: MOTEUR_DES_AFFLICTIONS });
    return [fait(types, { ...effort, issue: "reussite" })];
  }

  if (tournure?.cle === "ouvrir") {
    const proprement = OUVRIR_PROPREMENT_FR.some((m) => normalizeForMatching(p.text).includes(normalizeForMatching(m)));
    const vise = ici.filter((i) => i.instance.objet !== null && nommeLObjet(tournure.reste, i.instance.objet));
    const faits: string[] = [];
    for (const i of vise) if (declenche(i.piege, i.instance, { kind: "ouvrir", proprement })) faits.push(...(await subir(i)));
    return faits;
  }

  if (tournure && tournure.cle in GESTE_DE_NEUTRALISATION) {
    const convient = GESTE_DE_NEUTRALISATION[tournure.cle as keyof typeof GESTE_DE_NEUTRALISATION];
    const c = await fiche();
    if (!c) return [];
    for (const i of ici) {
      if (i.instance.etat !== "arme") continue;
      const connu = connuDuPiege(i.instance.id, facettes);
      const n = i.piege.neutralisation.find((x) => convient(x) && connu.has(x.requiert));
      if (!n) continue;
      const objets = (c.inventoryData?.items ?? []).flatMap((it) => ("ref" in it && it.ref.kind === "rule" && it.qty > 0 ? [it.ref.key] : []));
      const total = n.facon !== "test" ? undefined : jet?.competence === n.competence ? jet.total : serverRng.nextInt(20) + 1 + c.sheet.skills[n.competence].mod;
      const issue = tenterDeNeutraliser(i.piege, n, { qui: lePersonnage(c), connu, objets, ...(total !== undefined ? { total } : {}) });
      if (issue.kind === "impossible") return [fait(types, { sorte: "desamorcage_vain", acteur: lePersonnage(c), texte: issue.raison })];
      if (issue.kind === "rate") return [fait(types, issue.fait)];
      if (issue.kind === "neutralise") {
        await ecrireLePiege(supabase, { bloc, instance: { ...i.instance, etat: "neutralise" }, callerId: p.callerId });
        return [fait(types, issue.fait)];
      }
      return [fait(types, issue.fait), ...(await subir(i))];
    }
    // Rien de remarqué à neutraliser ici : la même réponse qu'il y ait un piège ou non.
    return rienANeutraliser();
  }

  if (p.aBouge) {
    const faits: string[] = [];
    for (const i of ici) {
      if (i.piege.sur !== "sol") continue;
      if (declenche(i.piege, i.instance, { kind: "passer", connu: connuDuPiege(i.instance.id, facettes) })) faits.push(...(await subir(i)));
    }
    return faits;
  }
  return [];
}

