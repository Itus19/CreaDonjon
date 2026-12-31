import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { politiquesPoseesIci } from "@/src/core/economie/comptoir";
import { horsDesEtals, type Marche } from "@/src/core/economie/prix";
import { especeProche, especesDuPays, LOT } from "@/src/core/economie/troupeau";
import type { EspeceDeTroupeau, Troupeau } from "@/src/core/economie/troupeauEtat";
import type { CompteDeSaison, Talent } from "@/src/core/fonctions/comptes";
import {
  ajouterDesBetes, avecSesBetes, BETES_DU_MONDE, fonctionDeTroupeau, gestesDuTroupeau, paroleDeTroupeau, paysDuTroupeau, prixDesBetes, reglerLeTroupeau, troupeauDontIlParle, troupeauxDIci, vendreDesBetes, vivreUnTroupeau,
  type BeteDuMonde,
} from "@/src/core/fonctions/elever";
import type { FonctionTenue } from "@/src/core/fonctions/fonction";
import { prendre, rangDeSaison, rendre } from "@/src/core/fonctions/registre";
import { villeDesFonctions, type VilleDesFonctions } from "@/src/core/fonctions/ville";
import { ANIMALS } from "@/src/core/nature/catalogue";
import { contreeDuSite, dateDeNature, niveauDeReserve, NIVEAUX_DE_RESERVE } from "@/src/core/nature/reserve";
import { saisonDeLaSimulation, villeDeLaScene as siteDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { natureDuPresent, terreDuPresent } from "@/src/core/worldgen/history/present";
import { refusDeLaLoi, type LigneDeBien } from "@/src/i18n/biensFr";
import { phraseDesSaisons } from "@/src/i18n/fonctionsFr";
import { nomDuTroupeau, phraseDAchatDeTroupeau, phraseDesBetes, phraseDeTroupeau, sorteDuTroupeau, texteDuTroupeau, texteDuTroupeauAVendre, TROUPEAU_FR } from "@/src/i18n/troupeauFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loiDuLieu } from "@/src/server/services/biens";
import { commerceVuDIci } from "@/src/server/services/comptoir";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { marchesDe } from "@/src/server/services/marche";
import { dire } from "@/src/server/services/recueilDesFaits";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-385 (`specs/societes.md` §5.9) — le troupeau du personnage, côté serveur.
 * La règle est dans `core/economie/troupeau.ts` et `core/fonctions/elever.ts`,
 * l'état dans le registre de la scène : « Annuler ce tour » le remet.
 *
 * Coût (docs/QUOTAS.md) : une phrase qui n'en parle pas ne lit rien. Sinon le
 * calendrier, la bourse, et la version de la carte du monde (une lecture
 * légère, le calcul est gardé en mémoire). À la saison, cette même lecture,
 * seulement pour qui tient un troupeau ici.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData; v: VilleDesFonctions } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement, v: villeDesFonctions(scene.life.settlement) } : null;
};

export interface PaysDeLaScene {
  marche: Marche | null;
  /** Le cran de la réserve de prédateurs, de 0 à 4 ; 2, l'ordinaire, sans carte. */
  predateurs: number;
  graineDuMonde: number;
}
const SANS_CARTE: PaysDeLaScene = { marche: null, predateurs: 2, graineDuMonde: 0 };

/** Ce que la carte du monde dit du pays : le prix des bêtes et du grain, et ce qui y rôde. */
export async function paysDeLaScene(supabase: TypedClient, worldId: string, scene: SceneState, calendrier: CalendarConfig): Promise<PaysDeLaScene> {
  const siteId = siteDeLaScene(scene);
  const marches = siteId ? await marchesDe(supabase, worldId) : null;
  const site = marches?.world.sites.find((s) => s.id === siteId);
  if (!siteId || !marches || !site) return SANS_CARTE;
  const contree = contreeDuSite(site, { histoire: natureDuPresent(marches.history, siteId), terre: terreDuPresent(marches.history, siteId) });
  const niveau = niveauDeReserve(contree, dateDeNature(scene.time.day, calendrier, contree.climat.latitude), "predators");
  return { marche: commerceVuDIci(marches, scene, siteId).marche(siteId, politiquesPoseesIci(scene)), predateurs: NIVEAUX_DE_RESERVE.indexOf(niveau), graineDuMonde: marches.world.seed };
}

/** Les saisons passées d'un troupeau, et ce qu'il y a à en dire. */
export function saisonsDUnTroupeau(
  t: FonctionTenue,
  p: { saison: number; bourseCp: number; ville: SettlementBlockData; v: VilleDesFonctions; desNotres: boolean; tenues: readonly FonctionTenue[]; pays: PaysDeLaScene; gere?: Talent },
): { tenue: FonctionTenue | null; bourseCp: number; faits: string[]; comptes: CompteDeSaison[] } {
  const avec = avecSesBetes(t, p.ville);
  const r = vivreUnTroupeau(avec, {
    saison: p.saison, bourseCp: p.bourseCp, ville: p.v, graine: p.ville.seed, talent: p.gere ?? "fair", ...(p.gere ? { gere: true } : {}), desNotres: p.desNotres, marche: p.pays.marche,
    pays: paysDuTroupeau(avec, p.tenues, { page: p.ville, v: p.v, predateurs: p.pays.predateurs }),
  });
  if (r.comptes.length === 0) return { tenue: t, bourseCp: 0, faits: [], comptes: [] };
  return { tenue: r.tenue, bourseCp: r.bourseCp, comptes: r.comptes, faits: [phraseDesSaisons(r.tenue ?? { ...avec, duCp: 0 }, r.comptes, r.bourseCp), phraseDesBetes(r, avec.troupeau!, avec.fonction.nom)] };
}

/** L'espèce dont elle vit, si on l'élève dans ce pays ; `null` : personne n'en a. */
function especeDIci(sorte: EspeceDeTroupeau | BeteDuMonde, ville: SettlementBlockData, graineDuMonde: number): Pick<Troupeau, "espece" | "bete"> | null {
  if (!(BETES_DU_MONDE as readonly string[]).includes(sorte)) return especesDuPays(ville.biome).includes(sorte as EspeceDeTroupeau) ? { espece: sorte as EspeceDeTroupeau } : null;
  const bete = ANIMALS.find((a) => a.key === sorte);
  return bete?.biomes.includes(ville.biome) ? { espece: especeProche(bete, graineDuMonde), bete: bete.key } : null;
}

/** Acheter des bêtes, en vendre, dire ce qu'on fait des petits et qui les garde. */
export async function repondreDeSonTroupeau(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const rien: Suite = { scene, faits: [] };
  const parole = scene.activeCombatId ? null : paroleDeTroupeau(p.texte);
  const ici = parole && pageDIci(scene);
  if (!parole || !ici || !ici.v.services) return rien;
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });
  const calendrier = await getCalendar(supabase, p.worldId);
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  if (!quand) return rien;
  const saison = rangDeSaison(quand);
  const tenues = tenuesAccordees(scene, pc, saison).map((t) => (troupeauxDIci([t], ici.cityId).length > 0 ? avecSesBetes(t, ici.ville) : t));
  const poser = (suite: readonly FonctionTenue[], texte: string): Suite => ({ scene: poserLesTenues(scene, pc, [...suite]), faits: [note(texte)] });

  if (parole.geste === "acheter") {
    const pays = await paysDeLaScene(supabase, p.worldId, scene, calendrier);
    const sorte = parole.sorte!;
    const espece = especeDIci(sorte, ici.ville, pays.graineDuMonde);
    if (!espece) return seulement(TROUPEAU_FR.pasIci(sorte));
    if (pays.marche && horsDesEtals(pays.marche.livestock)) return seulement(TROUPEAU_FR.penurie);
    const n = parole.combien ?? LOT[espece.espece];
    const cp = prixDesBetes(espece.espece, n, pays.marche);
    const [manque, bourse] = await Promise.all([loiDuLieu(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, { genre: "owner", objet: "herd" }), lireLaBourse(supabase, p)]);
    if (manque) return seulement(refusDeLaLoi(manque));
    if (bourse < cp) return seulement(TROUPEAU_FR.tropCher(n, sorte, cp));
    const deja = troupeauDontIlParle(tenues, ici.cityId, sorte);
    if (deja && deja !== "lequel") return (await bouger(supabase, p, -cp)) ? poser(tenues.map((t) => (t === deja ? ajouterDesBetes(t, n) : t)), TROUPEAU_FR.agrandit(n, sorte, cp)) : rien;
    const troupeau: Troupeau = { ...espece, adultes: n, jeunes: [] };
    const f = fonctionDeTroupeau(troupeau, ici.cityId, nomDuTroupeau(sorte));
    const prises = prendre(tenues, f, saison);
    if (typeof prises === "string") return seulement(TROUPEAU_FR.trop);
    return (await bouger(supabase, p, -cp)) ? poser(prises.map((t) => (t.fonction.id === f.id ? { ...t, troupeau } : t)), TROUPEAU_FR.achete(n, sorte, cp)) : rien;
  }

  const t = troupeauDontIlParle(tenues, ici.cityId, parole.sorte);
  if (t === null) return seulement(TROUPEAU_FR.aucun);
  if (t === "lequel") return seulement(TROUPEAU_FR.lequel);
  if (parole.geste === "vendre") {
    const r = vendreDesBetes(t, parole.combien ?? Number.MAX_SAFE_INTEGER, ici.v);
    if (!(await bouger(supabase, p, r.cp))) return rien;
    return poser(r.tenue ? tenues.map((x) => (x === t ? r.tenue! : x)) : rendre(tenues, t.fonction.id), TROUPEAU_FR.vendu(r.vendues, sorteDuTroupeau(t.troupeau!), r.cp, r.tenue ? 1 : 0));
  }
  const n = reglerLeTroupeau(t, parole.geste);
  return n ? poser(tenues.map((x) => (x === t ? n : x)), TROUPEAU_FR.regle(parole.geste)) : seulement(TROUPEAU_FR.dejaCela);
}

/** Deux offres au plus : la carte n'est pas une foire. */
const OFFRES = 2;

/**
 * Ses troupeaux, ici et ailleurs, et ceux qui se vendent ici dans ses moyens,
 * pour la carte « Ce que tu possèdes ». Lu au geste, jamais en sondage. Coût :
 * la partie et la scène ; dans une ville où les prix vivent, le calendrier, la
 * bourse, la version de la carte et l'appartenance ; les noms des autres villes.
 */
export async function lireTesTroupeaux(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeBien[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const pc = qui.entityId;
  const lieu = pageDIci(scene);
  const ici = lieu?.v.services ? lieu : null;
  const siens = tenuesAccordees(scene, pc, 0).filter((t) => t.fonction.objet === "herd" && !t.usurpee);
  const ailleurs = siens.filter((t) => t.troupeau && t.fonction.cityId !== ici?.cityId);
  const noms = ailleurs.length > 0 ? await listEntitiesByIds(supabase, [...new Set(ailleurs.map((t) => t.fonction.cityId))]) : [];
  const auLoin = ailleurs.map((t): LigneDeBien => ({ id: t.fonction.id, ville: noms.find((n) => n.id === t.fonction.cityId)?.name ?? "Quelque part", texte: texteDuTroupeau(t, t.troupeau!), gestes: [] }));
  if (!ici) return auLoin;
  const dIci = troupeauxDIci(siens, ici.cityId).map((t) => avecSesBetes(t, ici.ville));
  const lignes = dIci.map((t): LigneDeBien => ({ id: t.fonction.id, texte: texteDuTroupeau(t, t.troupeau!), gestes: gestesDuTroupeau(t).map((cle) => ({ cle, phrase: phraseDeTroupeau(cle, t.troupeau!, LOT[t.troupeau!.espece]) })) }));
  const [bourse, pays, manque] = await Promise.all([
    lireLaBourse(supabase, { campaignId: p.campaignId, pcEntityId: pc }),
    getCalendar(supabase, qui.worldId).then((c) => paysDeLaScene(supabase, qui.worldId, scene, c)),
    loiDuLieu(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, { genre: "owner", objet: "herd" }),
  ]);
  if (manque || (pays.marche && horsDesEtals(pays.marche.livestock))) return [...lignes, ...auLoin];
  const offres = especesDuPays(ici.ville.biome)
    .filter((e) => !dIci.some((t) => t.troupeau!.espece === e && !t.troupeau!.bete))
    .map((espece) => ({ espece, n: LOT[espece], cp: prixDesBetes(espece, LOT[espece], pays.marche) }))
    .filter((o) => o.cp <= bourse)
    .slice(0, OFFRES);
  return [...lignes, ...auLoin, ...offres.map((o): LigneDeBien => ({ texte: texteDuTroupeauAVendre(o.espece, o.n, o.cp), gestes: [{ cle: "acheter", phrase: phraseDAchatDeTroupeau(o.espece, o.n) }] }))];
}
