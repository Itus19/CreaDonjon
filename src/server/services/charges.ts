import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { aVoirDe, compteConfie, ecranDe, villeSansRisque, type Ecran, type RaisonDeVoir } from "@/src/core/fonctions/charges";
import { compteDeSaison, type Caisse, type CompteDeSaison, type Ligne } from "@/src/core/fonctions/comptes";
import { avecSesBetes, troupeauxDIci } from "@/src/core/fonctions/elever";
import { vivreUneEquipe } from "@/src/core/fonctions/employer";
import type { Consigne, FonctionTenue } from "@/src/core/fonctions/fonction";
import { placesPourTravailler } from "@/src/core/fonctions/posseder";
import { rangDeSaison } from "@/src/core/fonctions/registre";
import { villeDesFonctions } from "@/src/core/fonctions/ville";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { deriveSeed } from "@/src/core/worldgen/seed";
import type { LigneDeBien } from "@/src/i18n/biensFr";
import type { LigneDeCommerce } from "@/src/i18n/commerceFr";
import type { LigneDeDelegation } from "@/src/i18n/delegationFr";
import type { LigneDEmploi } from "@/src/i18n/emploiFr";
import { formatCpFr } from "@/src/i18n/fr";
import { lignesDesReglages, type LigneDeGouvernement } from "@/src/i18n/gouvernementFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { lireCeQueTuPossedes, saisonsDUnBien } from "@/src/server/services/biens";
import { lireTonCommerce, marcheDeLaScene, saisonsDUnCommerce } from "@/src/server/services/commerceDuPersonnage";
import { lireCeQueTuConfies } from "@/src/server/services/delegation";
import { lireTesGens } from "@/src/server/services/emploi";
import { lireCeQueTuGouvernes } from "@/src/server/services/gouverner";
import { tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { lireTesTroupeaux, paysDeLaScene, saisonsDUnTroupeau } from "@/src/server/services/troupeauDuPersonnage";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-299 (`specs/societes.md` §12.15) — « Mes charges » : une carte par
 * fonction tenue, avec la saison en cours telle qu'elle finira si rien
 * n'arrive, ce qui attend une décision, et les gestes que chaque système
 * propose déjà. Aucun montant ne se calcule ailleurs que dans le moteur, et
 * rien n'annonce ce qui viendra : le compte se fait sans incident, sur une
 * autre graine que la vraie (règle 5).
 *
 * Coût (docs/QUOTAS.md) : lu à l'ouverture du volet, et après un tour s'il est
 * resté ouvert ; jamais en sondage. Seules les lectures des fonctions tenues se
 * font : deux à quatre requêtes par genre de fonction, une dizaine pour qui
 * tient de tout. Rien pour qui ne tient rien : l'entrée n'existe pas.
 */

export interface LigneMontree {
  quoi: Ligne;
  montant: string;
}
export interface VueDeCharge {
  id: string;
  ecran: Ecran;
  nom: string;
  ville: string;
  /** Il est dans la ville : ses comptes se lisent, ses décisions se prennent. */
  ici: boolean;
  delegue: { nom: string; consigne: Consigne } | null;
  membres: number | null;
  /** `null` : loin, prise par quelqu'un d'autre, ou dans une ville dont on ne sait pas les prix. */
  compte: { recettes: LigneMontree[]; couts: LigneMontree[]; solde: string; perte: boolean; caisse: Caisse } | null;
  /** Ce qu'il doit, et ce que garde le coffre d'un corps. */
  du: string | null;
  coffre: string | null;
  aVoir: RaisonDeVoir[];
  biens: LigneDeBien[];
  commerce: LigneDeCommerce[];
  gens: LigneDEmploi[];
  gouverne: LigneDeGouvernement[];
  confies: LigneDeDelegation[];
}

/** Tient-il quelque chose ? Tout ce que la page en sait : l'entrée « Mes charges » existe, ou non. */
export const tientQuelqueChose = (scene: SceneState, pc: string): boolean => tenuesAccordees(scene, pc, 0).length > 0;

export interface Ici {
  cityId: string;
  ville: SettlementBlockData;
}

/**
 * De quoi compter la saison en cours de chaque fonction d'ici, si rien n'arrive.
 * Les lectures se font une fois ; le calcul rendu se refait autant qu'on veut,
 * avec d'autres réglages (V4-300 : l'effet attendu d'une décision). `null` : la
 * date du monde ne se lit pas.
 */
export async function preparerLesComptes(supabase: TypedClient, worldId: string, scene: SceneState, ici: Ici, siennes: readonly FonctionTenue[]): Promise<{ saison: number; compter: (toutes: readonly FonctionTenue[]) => Map<string, CompteDeSaison> } | null> {
  const calendrier = await getCalendar(supabase, worldId);
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  if (!quand) return null;
  const saison = rangDeSaison(quand);
  const v = villeSansRisque(villeDesFonctions(ici.ville));
  const ville = { ...ici.ville, seed: deriveSeed(ici.ville.seed, "compte attendu") };
  const places = placesPourTravailler(siennes, ici.cityId);
  const dIci = siennes.filter((t) => t.fonction.cityId === ici.cityId && !t.usurpee);
  const [marche, pays] = await Promise.all([dIci.some((t) => t.commerce) && places > 0 ? marcheDeLaScene(supabase, worldId, scene) : null, troupeauxDIci(dIci, ici.cityId).length > 0 ? paysDeLaScene(supabase, worldId, scene, calendrier) : null]);
  const compter = (toutes: readonly FonctionTenue[]) => {
    const out = new Map<string, CompteDeSaison>();
    const tenues = toutes.filter((t) => t.fonction.cityId === ici.cityId && !t.usurpee).map((t) => ({ ...t, aCompter: saison }));
    const commerce = tenues.find((t) => t.commerce);
    for (const t of tenues) {
      const gere = t.delegue ? { gere: t.delegue.talent } : {};
      const pour = { saison: saison + 1, bourseCp: 0, ville, v, ...gere };
      const equipe = { ...pour, page: ville, ville: v, graine: ville.seed, places, vies: new Map(), amities: new Map(), gere: t.delegue !== undefined };
      const c = t.commerce
        ? places > 0 ? saisonsDUnCommerce(t, tenues.find((x) => x.employes) ?? null, { ...pour, places, marche, vies: undefined, amities: new Map() }).comptes[0] : undefined
        : t.employes
          ? vivreUneEquipe(t, { ...equipe, ...(commerce ? { auCommerce: { absence: 0, venduCp: 0 } } : {}) }).comptes[0]
          : t.troupeau
            ? pays ? saisonsDUnTroupeau(avecSesBetes(t, ici.ville), { ...pour, desNotres: true, tenues: toutes, pays }).comptes[0] : undefined
            : t.fonction.genre === "owner"
              ? saisonsDUnBien(t, { ...pour, desNotres: true }).comptes[0]
              : compteDeSaison(t.fonction, { talent: t.delegue?.talent ?? "fair", absence: 0 }, v, ville.seed);
      if (c) out.set(t.fonction.id, t.delegue ? compteConfie(c, t.delegue) : c);
    }
    return out;
  };
  return { saison, compter };
}

const montrer = (l: CompteDeSaison["recettes"]): LigneMontree[] => l.map((x) => ({ quoi: x.quoi, montant: formatCpFr(x.cp) }));
const vue = (c: CompteDeSaison): NonNullable<VueDeCharge["compte"]> => ({ recettes: montrer(c.recettes), couts: montrer(c.couts), solde: formatCpFr(Math.abs(c.soldeCp)), perte: c.soldeCp < 0, caisse: c.caisse });

export async function lireTesCharges(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<{ charges: VueDeCharge[] } | { refus: "introuvable" | "interdit" }> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return qui;
  const scene = await getSceneState(supabase, p.campaignId);
  const tenues = scene ? tenuesAccordees(scene, qui.entityId, 0) : [];
  if (!scene || tenues.length === 0) return { charges: [] };
  const cityId = villeDeLaScene(scene);
  const ici: Ici | null = cityId && scene.life ? { cityId, ville: scene.life.settlement } : null;
  const a = (veut: (t: FonctionTenue) => unknown) => tenues.some(veut);
  const [villes, comptes, murs, betes, commerce, gens, gouverne, confies] = await Promise.all([
    listEntitiesByIds(supabase, [...new Set(tenues.map((t) => t.fonction.cityId))]),
    ici && a((t) => t.fonction.cityId === ici.cityId) ? preparerLesComptes(supabase, qui.worldId, scene, ici, tenues).then((c) => c?.compter(tenues)) : undefined,
    a((t) => t.fonction.genre === "owner" && !t.troupeau) ? lireCeQueTuPossedes(supabase, p) : [],
    a((t) => t.troupeau) ? lireTesTroupeaux(supabase, p) : [],
    a((t) => t.commerce) ? lireTonCommerce(supabase, { ...p, entityId: qui.entityId, outils: [] }) : [],
    a((t) => t.employes) ? lireTesGens(supabase, p) : [],
    a((t) => ecranDe(t) === "office") ? lireCeQueTuGouvernes(supabase, p) : [],
    lireCeQueTuConfies(supabase, p),
  ]);
  const biens = [...murs, ...betes];
  const charges = tenues.map((t): VueDeCharge => {
    const f = t.fonction;
    const dela = <L extends { id?: string }>(lignes: readonly L[]): L[] => lignes.filter((l) => l.id === f.id);
    const chezLui = f.cityId === ici?.cityId;
    const compte = comptes?.get(f.id);
    const siennes = f.genre === "company" || f.genre === "master" ? (chezLui && !t.usurpee ? lignesDesReglages(f) : []) : dela(gouverne);
    return {
      id: f.id,
      ecran: ecranDe(t),
      nom: f.nom,
      ville: villes.find((x) => x.id === f.cityId)?.name ?? "Quelque part",
      ici: chezLui,
      delegue: t.delegue ? { nom: t.delegue.nom, consigne: t.delegue.consigne } : null,
      membres: f.genre === "company" || f.genre === "master" ? f.gens : null,
      compte: compte ? vue(compte) : null,
      du: t.duCp > 0 ? formatCpFr(t.duCp) : null,
      coffre: t.coffreCp > 0 ? formatCpFr(t.coffreCp) : null,
      aVoir: aVoirDe(t, siennes.some((l) => l.gestes.some((g) => g.cle === "ceder"))),
      biens: dela(biens),
      commerce: dela(commerce),
      gens: dela(gens),
      gouverne: siennes,
      confies: dela(confies),
    };
  });
  // Ce qui attend d'abord, puis ce qui est ici.
  return { charges: charges.sort((x, y) => Number(y.aVoir.length > 0) - Number(x.aVoir.length > 0) || Number(y.ici) - Number(x.ici)) };
}
