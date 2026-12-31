import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { politiquesPoseesIci } from "@/src/core/economie/comptoir";
import type { Marche } from "@/src/core/economie/prix";
import type { CompteDeSaison, Talent } from "@/src/core/fonctions/comptes";
import { cranDe, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { placesPourTravailler, reprendre } from "@/src/core/fonctions/posseder";
import { prendre, rangDeSaison, rendre } from "@/src/core/fonctions/registre";
import {
  commerceDIci, corpsQuiTient, coutDInstallation, coutDOutillage, fonctionDeCommerce, METIERS, metiersPossibles, ouvrir, panneDeMatiere, paroleDeCommerce, reglerLeCommerce, vivreUnCommerce, voisinDe, type FaitDuVoisin,
} from "@/src/core/fonctions/tenir";
import { villeDesFonctions, type VilleDesFonctions } from "@/src/core/fonctions/ville";
import { saisonDeLaSimulation, villeDeLaScene as siteDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { voisinConnu } from "@/src/core/rules/viesDesGens";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { ViesSuivies } from "@/src/core/worldgen/filDeVieEtat";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { refusDeLaLoi } from "@/src/i18n/biensFr";
import { COMMERCE_FR, libelleDOuverture, phraseDOuverture, PHRASE_DE_COMMERCE, phrasesDuCommerce, texteAOuvrir, texteDuCommerce, type LigneDeCommerce } from "@/src/i18n/commerceFr";
import { DELEGATION_FR } from "@/src/i18n/delegationFr";
import { phraseDeLArret, phraseDesDemandes, phraseDesFormes, phrasesDesDeparts } from "@/src/i18n/emploiFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loiDuLieu, nomDIci } from "@/src/server/services/biens";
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
 * V4-295 (`specs/societes.md` §12.2, §12.9) — le commerce du personnage, côté
 * serveur. Les règles sont dans `core/fonctions/tenir.ts`, l'état dans le
 * registre de la scène : « Annuler ce tour » le remet.
 *
 * Coût (docs/QUOTAS.md) : une phrase qui n'en parle pas ne lit rien. Sinon le
 * calendrier, la bourse, et la version de la carte du monde (une lecture
 * légère, le calcul est gardé en mémoire). À la saison, cette même lecture,
 * seulement pour qui tient un commerce ici.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData; v: VilleDesFonctions } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement, v: villeDesFonctions(scene.life.settlement) } : null;
};

/** Le marché de la ville de la scène ; `null` : une ville sans carte, tout y est au prix ordinaire. */
export async function marcheDeLaScene(supabase: TypedClient, worldId: string, scene: SceneState): Promise<Marche | null> {
  const siteId = siteDeLaScene(scene);
  const marches = siteId ? await marchesDe(supabase, worldId) : null;
  return siteId && marches ? commerceVuDIci(marches, scene, siteId).marche(siteId, politiquesPoseesIci(scene)) : null;
}

/** Les murs où ouvrir : une échoppe à soi, ici, ni louée ni occupée. */
const mursLibres = (tenues: readonly FonctionTenue[], cityId: string) =>
  tenues.find((t) => t.fonction.genre === "owner" && t.fonction.objet === "shop" && t.fonction.cityId === cityId && !t.occupee && !t.usurpee && cranDe(t.fonction, "use") !== "let");

/** Les saisons passées d'un commerce et de l'équipe qui y travaille, et ce qu'il y a à en dire. */
export function saisonsDUnCommerce(
  t: FonctionTenue,
  equipe: FonctionTenue | null,
  p: { saison: number; bourseCp: number; ville: SettlementBlockData; v: VilleDesFonctions; places: number; marche: Marche | null; vies: ViesSuivies | undefined; amities: ReadonlyMap<string, number>; gere?: Talent },
): { tenue: FonctionTenue | null; equipe: FonctionTenue | null; bourseCp: number; faits: string[]; comptes: CompteDeSaison[]; voisin?: FaitDuVoisin[] } {
  const metier = t.commerce!.metier;
  const r = vivreUnCommerce(t, equipe, { saison: p.saison, bourseCp: p.bourseCp, ville: p.v, page: p.ville, marche: p.marche, graine: p.ville.seed, places: p.places, vies: new Map((p.vies?.gens ?? []).map((v) => [v.id, v])), amities: p.amities, nom: (g) => nomDIci(p.ville, g), ...(p.gere ? { gere: p.gere } : {}) });
  if (r.tenue === null && !r.seul) return { tenue: null, equipe, bourseCp: 0, faits: [COMMERCE_FR.fermeSansMurs(metier)], comptes: [] };
  if (r.saisons.length === 0) return { tenue: t, equipe, bourseCp: 0, faits: [], comptes: [] };
  const demandes = phraseDesDemandes(r.equipe?.employes ?? []);
  return {
    tenue: r.tenue,
    equipe: r.equipe,
    bourseCp: r.bourseCp,
    comptes: r.saisons.map((s) => s.compte),
    voisin: r.voisin,
    faits: [
      ...phrasesDuCommerce(metier, r, p.marche?.[METIERS[metier].matiere]),
      ...phrasesDesDeparts(r.gens.partis),
      ...(r.gens.formes.length > 0 ? [phraseDesFormes(r.gens.formes)] : []),
      ...(r.gens.arrets > 0 ? [phraseDeLArret(r.gens.arrets)] : []),
      ...(demandes ? [demandes] : []),
      ...(r.seul ? [DELEGATION_FR.decline("closed", t.fonction.nom)] : []),
    ],
  };
}

/** Ouvrir un commerce dans ses murs, en régler les prix et les réserves, l'outiller, le fermer. */
export async function repondreDeSonCommerce(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string; outils: readonly string[] }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const rien: Suite = { scene, faits: [] };
  const parole = scene.activeCombatId ? null : paroleDeCommerce(p.texte);
  const ici = parole && pageDIci(scene);
  if (!parole || !ici || !ici.v.services) return rien;
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });
  const siennes = scene.fonctions?.[pc] ?? [];
  const tenu = commerceDIci(siennes, ici.cityId);

  if (parole.geste !== "ouvrir") {
    if (!tenu) return mursLibres(siennes, ici.cityId) ? seulement(COMMERCE_FR.aucun) : rien;
    const metier = tenu.commerce!.metier;
    if (parole.geste === "fermer") {
      // La réserve part à moitié prix, et ce qui est dû se paie : fermer n'efface pas une dette.
      const cp = Math.round(tenu.commerce!.reserveCp / 2) - tenu.duCp;
      if (cp < 0 && (await lireLaBourse(supabase, p)) < -cp) return seulement(COMMERCE_FR.devantDesDettes(-cp));
      if (!(await bouger(supabase, p, cp))) return rien;
      return { scene: poserLesTenues(scene, pc, rendre(siennes, tenu.fonction.id)), faits: [note(COMMERCE_FR.ferme(metier, cp))] };
    }
    const prix = parole.geste === "baisser" || parole.geste === "monter" || parole.geste === "usuel";
    if (prix && corpsQuiTient(metier, ici.v)) return seulement(COMMERCE_FR.corps);
    const n = reglerLeCommerce(tenu, parole.geste);
    if (!n) return seulement(COMMERCE_FR.dejaCela);
    const poser = (texte: string): Suite => ({ scene: poserLesTenues(scene, pc, siennes.map((t) => (t === tenu ? n : t))), faits: [note(texte)] });
    if (parole.geste !== "outiller") return poser(prix ? COMMERCE_FR.prix(cranDe(n.fonction, "price")) : COMMERCE_FR.reserves(cranDe(n.fonction, "stock")));
    const cp = coutDOutillage(ici.v);
    if ((await lireLaBourse(supabase, p)) < cp) return seulement(COMMERCE_FR.outilsTropChers(cp));
    return (await bouger(supabase, p, -cp)) ? poser(COMMERCE_FR.outils(cp)) : rien;
  }

  const quand = saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, p.worldId));
  if (!quand) return rien;
  const saison = rangDeSaison(quand);
  const tenues = tenuesAccordees(scene, pc, saison);
  if (tenu) return seulement(COMMERCE_FR.unSeul);
  const murs = mursLibres(tenues, ici.cityId);
  if (!murs) return seulement(COMMERCE_FR.sansMurs);
  const { metier } = parole;
  const [manque, marche, bourse] = await Promise.all([
    loiDuLieu(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, { genre: "keeper", objet: METIERS[metier].objet }),
    marcheDeLaScene(supabase, p.worldId, scene),
    lireLaBourse(supabase, p),
  ]);
  if (manque) return seulement(refusDeLaLoi(manque));
  const panne = panneDeMatiere(metier, marche);
  if (panne) return seulement(COMMERCE_FR.sansMatiere(metier, panne, marche?.[METIERS[metier].matiere]));
  const cp = coutDInstallation(ici.v);
  if (bourse < cp) return seulement(COMMERCE_FR.tropCher(metier, cp));
  const f = fonctionDeCommerce(metier, murs.fonction, COMMERCE_FR.nom(metier));
  const prises = prendre(tenues, f, saison);
  if (typeof prises === "string") return rien;
  if (!(await bouger(supabase, p, -cp))) return rien;
  // V4-301 : en face, c'est quelqu'un qu'il connaît, quand cette personne tient la même affaire ici.
  const enFace = deriveSeed(ici.ville.seed, "voisin", f.id, metier);
  const commerce = ouvrir(metier, p.outils, voisinConnu(scene, ici.cityId, METIERS[metier].objet, enFace) ?? voisinDe(enFace, (g) => nomDIci(ici.ville, g)));
  const suite = prises.map((t) => (t.fonction.id === f.id ? { ...t, commerce } : t === murs ? reprendre(t, "live") : t));
  return { scene: poserLesTenues(scene, pc, suite), faits: [note(COMMERCE_FR.ouvre(commerce, cp))] };
}

/** Trois métiers au plus : les siens, puis les plus rentables ici. */
const PROPOSES = 3;

/**
 * « Ton commerce », dans l'atelier de la fiche (V4-212), pour la personne qui
 * joue. Lu à l'ouverture de l'onglet, jamais en sondage. Coût : la partie ; en
 * solo, la scène, et là où il a des murs ou un commerce, la version de la carte
 * et l'appartenance ; les noms des autres villes.
 */
export async function lireTonCommerce(supabase: TypedClient, p: { campaignId: string; userId: string; entityId: string; outils: readonly string[] }): Promise<LigneDeCommerce[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui || qui.entityId !== p.entityId) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const tenues = tenuesAccordees(scene, qui.entityId, 0);
  const lieu = pageDIci(scene);
  const ici = lieu?.v.services ? lieu : null;
  const ailleurs = tenues.filter((t) => t.commerce && t.fonction.cityId !== ici?.cityId);
  const noms = ailleurs.length > 0 ? await listEntitiesByIds(supabase, ailleurs.map((t) => t.fonction.cityId)) : [];
  const auLoin = ailleurs.map((t): LigneDeCommerce => ({ id: t.fonction.id, ville: noms.find((n) => n.id === t.fonction.cityId)?.name ?? "Quelque part", texte: `${t.fonction.nom}.`, gestes: [] }));
  if (!ici) return auLoin;

  const t = commerceDIci(tenues, ici.cityId);
  if (t) {
    const c = t.commerce!;
    const marche = await marcheDeLaScene(supabase, qui.worldId, scene);
    const corps = corpsQuiTient(c.metier, ici.v);
    const regles = (["baisser", "monter", "usuel", "stocker", "alleger", "outiller"] as const).filter((g) => !(corps && (g === "baisser" || g === "monter" || g === "usuel")) && reglerLeCommerce(t, g));
    // « Revenir aux prix d'usage » et « baisser » (ou « monter ») d'un cran font alors la même chose.
    const gestes = regles.filter((g) => g !== "usuel");
    const mains = tenues.find((x) => x.employes && x.fonction.cityId === ici.cityId)?.employes?.length ?? 0;
    const texte = texteDuCommerce(c, { mains, corps, prix: cranDe(t.fonction, "price"), reserves: cranDe(t.fonction, "stock"), panne: panneDeMatiere(c.metier, marche), matiere: marche?.[METIERS[c.metier].matiere], duCp: t.duCp });
    return [{ id: t.fonction.id, texte, gestes: [...gestes, "fermer" as const].map((cle) => ({ cle, phrase: PHRASE_DE_COMMERCE[cle] })) }, ...auLoin];
  }
  if (placesPourTravailler(tenues, ici.cityId) === 0) return auLoin;
  const marche = await marcheDeLaScene(supabase, qui.worldId, scene);
  const possibles = metiersPossibles(p.outils, marche);
  const objets = [...new Set(possibles.map((m) => METIERS[m].objet))];
  const permis = new Map(await Promise.all(objets.map(async (o) => [o, (await loiDuLieu(supabase, scene, { pc: qui.entityId, cityId: ici.cityId, ville: ici.ville }, { genre: "keeper", objet: o })) === null] as const)));
  const offerts = possibles.filter((m) => permis.get(METIERS[m].objet)).slice(0, PROPOSES);
  if (offerts.length === 0) return auLoin;
  const sien = (outils: readonly string[]) => outils.some((o) => p.outils.includes(o));
  return [{ texte: texteAOuvrir(coutDInstallation(ici.v)), gestes: offerts.map((m) => ({ cle: "ouvrir" as const, libelle: libelleDOuverture(m, sien(METIERS[m].outils)), phrase: phraseDOuverture(m) })) }, ...auLoin];
}
