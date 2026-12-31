import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/types/database";
import { compteDeSaison, graineDeSaison, type CompteDeSaison, type Talent } from "@/src/core/fonctions/comptes";
import { declinSansPersonne } from "@/src/core/fonctions/deleguer";
import { FONCTIONS, OBJETS, type Fonction, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { faitDeFonction, idDeFonction, PORTEES, prendre, rangDeSaison, rattraper, rendre } from "@/src/core/fonctions/registre";
import { troupeauxDIci } from "@/src/core/fonctions/elever";
import { placesPourTravailler } from "@/src/core/fonctions/posseder";
import { villeDesFonctions } from "@/src/core/fonctions/ville";
import { QUARTIERS } from "@/src/core/economie/logement";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { apresLeVoisin, voisinParti } from "@/src/core/rules/viesDesGens";
import { voisinDe, type FaitDuVoisin } from "@/src/core/fonctions/tenir";
import { deriveSeed } from "@/src/core/worldgen/seed";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { cumuler, faitsEnAttente } from "@/src/core/worldgen/history/sim/faits";
import { DELEGATION_FR } from "@/src/i18n/delegationFr";
import { phraseDesSaisons, REFUS_DE_DONNER_FR, titreDeFonction } from "@/src/i18n/fonctionsFr";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getCampaign } from "@/src/server/services/campaigns";
import { nomDIci, saisonsDUnBien } from "@/src/server/services/biens";
import { marcheDeLaScene, saisonsDUnCommerce } from "@/src/server/services/commerceDuPersonnage";
import { parSonDelegue, type SaisonsVecues } from "@/src/server/services/delegation";
import { amitiesDesGens, saisonsDUneEquipe } from "@/src/server/services/emploi";
import { paysDeLaScene, saisonsDUnTroupeau } from "@/src/server/services/troupeauDuPersonnage";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { appartenanceDuPersonnage } from "@/src/server/services/devoirs";
import { bouger, lireLaBourse } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-293 (`specs/societes.md` §12.2, ADR 0213) — ce que le personnage tient,
 * côté serveur. Les saisons passées se comptent à minuit, quand il est dans la
 * ville de la fonction ; ailleurs, elles attendent son retour. Tout vit dans la
 * scène : « Annuler ce tour » le défait. Le MJ humain donne ou retire une
 * fonction à la main, sans que la loi du lieu l'arrête.
 *
 * Coût (docs/QUOTAS.md) : rien pour qui ne tient rien ici. Sinon une lecture du
 * calendrier par jour de jeu passé en ville ; au changement de saison, la
 * bourse (deux lectures) et une écriture.
 */

const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement } : null;
};

interface Qui {
  campaignId: string;
  worldId: string;
  pcEntityId: string;
  callerId: string;
}

/** Les saisons à compter dans la ville où il est. `ruines` (V4-301) : les personnes dont son commerce a fait fermer le leur. */
export async function vivreDeSesFonctions(supabase: TypedClient, p: Qui & { scene: SceneState }): Promise<{ scene: SceneState; faits: string[]; ruines: string[] }> {
  const { scene, pcEntityId: pc } = p;
  const rien = { scene, faits: [], ruines: [] };
  const ici = pageDIci(scene);
  const logis = scene.logis?.[pc];
  // V4-294 : la maison où il loge, ou celle qui l'attend, est un bien comme un autre.
  const chezLui = ici !== null && ((logis?.toit === "own" && logis.cityId === ici.cityId) || (logis?.biens?.some((b) => b.cityId === ici.cityId) ?? false));
  if (!ici || scene.activeCombatId || (!chezLui && !(scene.fonctions?.[pc] ?? []).some((t) => t.fonction.cityId === ici.cityId))) return rien;
  const calendrier = await getCalendar(supabase, p.worldId);
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  if (!quand) return rien;
  const saison = rangDeSaison(quand);
  const tenues = tenuesAccordees(scene, pc, saison);
  if (!tenues.some((t) => t.fonction.cityId === ici.cityId && t.aCompter < saison)) {
    const change = JSON.stringify(tenues) !== JSON.stringify(scene.fonctions?.[pc] ?? []);
    return change ? { ...rien, scene: poserLesTenues(scene, pc, tenues) } : rien;
  }

  const depart = await lireLaBourse(supabase, p);
  const ville = villeDesFonctions(ici.ville);
  let bourse = depart;
  const dits: string[] = [];
  const partis: FonctionTenue[] = [];
  const desNotres = !ville.occupee || (await appartenanceDuPersonnage(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville })).appartenance === "ours";
  const amities = await amitiesDesGens(supabase, p, tenues.filter((t) => t.fonction.cityId === ici.cityId));
  const places = placesPourTravailler(tenues, ici.cityId);
  // V4-295 : un commerce et l'équipe qui y travaille se comptent ensemble ; ce qu'elle fait se vend là.
  const trouve = tenues.find((t) => t.commerce && !t.usurpee && t.fonction.cityId === ici.cityId);
  // V4-301 : qui tenait celui d'en face n'est plus là, quelqu'un d'autre l'a repris.
  const repris = trouve?.commerce && voisinParti(scene, trouve.commerce.voisin) ? voisinDe(deriveSeed(trouve.commerce.voisin.seed, "reprise"), (g) => nomDIci(ici.ville, g)) : null;
  const commerce = trouve && repris ? { ...trouve, commerce: { ...trouve.commerce!, voisin: repris } } : trouve;
  const sesGens = commerce && places > 0 ? tenues.find((t) => t.employes && !t.usurpee && t.fonction.cityId === ici.cityId) : undefined;
  const marche = commerce && places > 0 && commerce.aCompter < saison ? await marcheDeLaScene(supabase, p.worldId, scene) : null;
  // V4-385 : ses bêtes, et le pays où elles paissent.
  const betes = troupeauxDIci(tenues, ici.cityId);
  const pays = betes.some((t) => t.aCompter < saison) ? await paysDeLaScene(supabase, p.worldId, scene, calendrier) : null;
  // V4-297 : ce qu'il a confié tourne sans lui, et la personne rend ses comptes.
  const pourTous = { ville: ici.ville, vies: scene.vies, amities };
  const compter = (t: FonctionTenue, vivre: (jusqua: number, gere: Talent | undefined) => SaisonsVecues): FonctionTenue[] => {
    const r = parSonDelegue(t, { ...pourTous, saison, bourseCp: bourse }, vivre);
    bourse += r.bourseCp;
    dits.push(...r.faits);
    return r.tenue ? [r.tenue] : [];
  };
  let gensDuCommerce: FonctionTenue | null = null;
  const enFace: FaitDuVoisin[] = [];
  const tenu = commerce
    ? compter(commerce, (jusqua, gere) => {
        const r = saisonsDUnCommerce(commerce, sesGens ?? null, { ...pourTous, saison: jusqua, bourseCp: bourse, v: ville, places, marche, ...(gere ? { gere } : {}) });
        gensDuCommerce = r.equipe;
        enFace.push(...(r.voisin ?? []));
        return r;
      })
    : [];
  const suite = tenues.flatMap((t): FonctionTenue[] => {
    if (t.fonction.cityId !== ici.cityId) return [t];
    if (t.usurpee) return [{ ...t, aCompter: Math.max(t.aCompter, saison) }];
    if (t === trouve) return tenu;
    if (t === sesGens) return gensDuCommerce ? [gensDuCommerce] : [];
    if (pays && betes.includes(t)) {
      const reste = compter(t, (jusqua, gere) => saisonsDUnTroupeau(t, { saison: jusqua, bourseCp: bourse, ville: ici.ville, v: ville, desNotres, tenues, pays, ...(gere ? { gere } : {}) }));
      if (reste.length === 0) partis.push(t);
      return reste;
    }
    if (t.fonction.genre === "owner") {
      const reste = compter(t, (jusqua, gere) => saisonsDUnBien(t, { saison: jusqua, bourseCp: bourse, ville: ici.ville, v: ville, desNotres, ...(gere ? { gere } : {}) }));
      if (reste.length === 0) partis.push(t);
      return reste;
    }
    if (t.employes) return compter(t, (jusqua, gere) => saisonsDUneEquipe(t, { ...pourTous, saison: jusqua, bourseCp: bourse, v: ville, places, gere: gere !== undefined }));
    // Sans personne pour la tenir, une charge ou un corps ne l'attend pas toujours.
    const declin = t.delegue ? null : declinSansPersonne(t.fonction, saison - t.aCompter - 1, ville.selection);
    if (declin) {
      dits.push(DELEGATION_FR.decline(declin, t.fonction.nom));
      return [];
    }
    return compter(t, (jusqua, gere) => {
      const r = rattraper(t, { saison: jusqua, bourseCp: bourse, ville, graine: ici.ville.seed, talent: gere ?? "fair", ...(gere ? { gere: true } : {}) });
      return { ...r, faits: r.comptes.length > 0 ? [phraseDesSaisons(r.tenue, r.comptes, r.bourseCp)] : [] };
    });
  });
  // La bourse n'a pas pu bouger : rien n'est compté, le prochain minuit rattrapera.
  if (!(await bouger(supabase, p, bourse - depart))) return rien;
  const apres = poserLesTenues(scene, pc, suite, partis);
  // V4-301 : ce qui arrive au commerce d'en face arrive à la personne qui le tient.
  const fermes = enFace.filter((f) => f.id && f.quoi === "ferme");
  const id = commerce?.commerce?.voisin.id;
  const prix = tenu[0]?.commerce?.voisin;
  const ferme = fermes.length > 0 ? (fermes[0]!.parToi ? ("you" as const) : ("hard_times" as const)) : null;
  const vies = id && scene.vies && (ferme || prix?.id === id) ? apresLeVoisin(scene.vies, id, { saison, prix: prix?.prix ?? "usual", ferme }) : null;
  return {
    scene: vies ? { ...apres, vies } : apres,
    faits: dits.map((texte) => dire({ sorte: "note", texte })),
    ruines: fermes.flatMap((f) => (f.parToi && f.id ? [f.id] : [])),
  };
}

// ——— Le MJ humain ———————————————————————————————————————————————————————————————

const zDon = z
  .object({
    kind: z.literal("donner"),
    pcEntityId: z.string().uuid(),
    genre: z.enum(FONCTIONS),
    objet: z.string().min(1).max(20),
    nom: z.string().trim().min(1).max(120),
    quartier: z.enum(QUARTIERS).default("market"),
    gens: z.number().int().min(0).max(10_000_000).default(0),
  })
  .strict()
  .refine((d) => (OBJETS[d.genre] as readonly string[]).includes(d.objet), { message: "ce genre de fonction ne tient pas cela" });
export const zGesteDeFonction = z.union([
  zDon,
  z.object({ kind: z.literal("retirer"), pcEntityId: z.string().uuid(), id: z.string().min(1).max(160) }).strict(),
  z.object({ kind: z.literal("compter"), pcEntityId: z.string().uuid() }).strict(),
]);
export type GesteDeFonction = z.infer<typeof zGesteDeFonction>;

export interface FonctionVue {
  id: string;
  genre: Fonction["genre"];
  objet: string;
  nom: string;
  gens: number;
  decisions: Record<string, string>;
  duCp: number;
  coffreCp: number;
  /** Le compte de la saison en cours, si la scène est dans la ville de la fonction : ce qu'elle rendra si rien ne change. */
  compte: CompteDeSaison | null;
}
export interface VueDesFonctions {
  ville: boolean;
  personnes: { id: string; nom: string; fonctions: FonctionVue[] }[];
}

async function lesPersonnages(supabase: TypedClient, campaignId: string): Promise<{ id: string; nom: string }[]> {
  const ids = (await listCampaignCharacters(supabase, campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id);
  const fiches = ids.length > 0 ? await listEntitiesByIds(supabase, ids) : [];
  return ids.map((id) => ({ id, nom: fiches.find((f) => f.id === id)?.name ?? "Le personnage" }));
}

/** Ce que tient chaque personnage de la table ; pour le MJ seul. Lu à l'ouverture et après un geste, jamais en sondage. */
export async function fonctionsDeLaTable(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<VueDesFonctions | "forbidden" | "not_found"> {
  if (!(await isCampaignGm(supabase, p))) return "forbidden";
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const [scene, personnes] = await Promise.all([getSceneState(supabase, p.campaignId), lesPersonnages(supabase, p.campaignId)]);
  const ici = scene && pageDIci(scene);
  const vue = (t: FonctionTenue): FonctionVue => {
    const { id, genre, objet, nom, gens, decisions, cityId } = t.fonction;
    // V4-295 : le compte d'un commerce dépend de la rue et de ses gens ; il se lit dans l'atelier de la fiche.
    const compte = ici && cityId === ici.cityId && !t.commerce ? compteDeSaison(t.fonction, { talent: "fair", absence: 0 }, villeDesFonctions(ici.ville), graineDeSaison(ici.ville.seed, t.fonction, t.aCompter)) : null;
    return { id, genre, objet, nom, gens, decisions, duCp: t.duCp, coffreCp: t.coffreCp, compte };
  };
  return { ville: Boolean(ici), personnes: personnes.map((x) => ({ ...x, fonctions: (scene?.fonctions?.[x.id] ?? []).map(vue) })) };
}

/** Donner, retirer, ou compter les saisons passées : le geste du MJ humain. */
export async function jouerUneFonction(supabase: TypedClient, p: { campaignId: string; userId: string; geste: GesteDeFonction }): Promise<{ faits: string[] } | "forbidden" | "not_found" | { erreur: string }> {
  if (!(await isCampaignGm(supabase, p))) return "forbidden";
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const [scene, personnes] = await Promise.all([getSceneState(supabase, p.campaignId), lesPersonnages(supabase, p.campaignId)]);
  const non = (r: keyof typeof REFUS_DE_DONNER_FR) => ({ erreur: REFUS_DE_DONNER_FR[r] });
  const g = p.geste;
  const qui = personnes.find((x) => x.id === g.pcEntityId);
  if (!scene) return non("sans_scene");
  if (!qui) return non("sans_personnage");
  const garder = (s: SceneState) => putSceneState(supabase, { campaignId: p.campaignId, state: s, updatedBy: p.userId });
  const ici = pageDIci(scene);

  if (g.kind === "compter") {
    const r = await vivreDeSesFonctions(supabase, { scene, campaignId: p.campaignId, worldId: campagne.worldId, pcEntityId: qui.id, callerId: p.userId });
    if (r.scene !== scene) await garder(r.scene);
    return { faits: r.faits };
  }

  const tenues = scene.fonctions?.[qui.id] ?? [];
  const quand = saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, campagne.worldId));
  if (!quand) return non("sans_calendrier");
  let f: Fonction;
  let suite: FonctionTenue[];
  if (g.kind === "donner") {
    if (!ici) return non("sans_ville");
    f = { id: idDeFonction(g.genre, randomUUID()), genre: g.genre, objet: g.objet, nom: g.nom, cityId: ici.cityId, quartier: g.quartier, gens: g.gens, decisions: {} };
    const r = prendre(tenues, f, rangDeSaison(quand));
    if (typeof r === "string") return non(r);
    suite = r;
  } else {
    const t = tenues.find((x) => x.fonction.id === g.id);
    if (!t) return non("inconnue");
    f = t.fonction;
    suite = rendre(tenues, g.id);
  }
  const quoi = g.kind === "donner" ? "fonction_prise" : "fonction_perdue";
  const titre = titreDeFonction(quoi, qui.nom, f);
  let apres = poserLesTenues(scene, qui.id, suite, g.kind === "retirer" ? tenues.filter((x) => x.fonction.id === g.id) : []);
  // L'histoire connaît la ville par son site sur la carte ; une ville faite à la main n'en a pas. Sous une charge de ville, il n'y a rien à lui dire.
  const siteId = ici?.cityId === f.cityId ? ici.ville.siteId : undefined;
  if (siteId && PORTEES[f.genre] > 0) apres = { ...apres, faitsQuiPesent: cumuler(faitsEnAttente(scene.faitsQuiPesent ?? [], quand.annee - 2), faitDeFonction(quoi, f, titre, { quand, ville: siteId, source: "personnage" })) };
  await garder(apres);
  return { faits: [`${titre}.`] };
}
