import "server-only";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { DeedGravity, DeedKind } from "@/src/core/reputation/natures";
import { affaireDeContrebande, affaireDuDelit, avancerLAffaire, fugitifReconnu, demandeLaLoi, phraseDeLExigence, quitterLaVille, reponseALaGarde, repondreALaGarde, retenirLAffaire, saisitLaContrebande, sansLAffaire, suiteDeLaLoi, type Affaire } from "@/src/core/reputation/justice";
import { totalValueCp } from "@/src/core/rules/currency";
import type { SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie } from "@/src/core/rules/sceneLife";
import { phraseDeLEdit, type PolitiqueDuLieu } from "@/src/core/economie/politiques";
import { politiquesDeLaVille } from "@/src/core/schemas/blocks/settlement";
import { delitsDeLaVille, facetteDeLoi, loiDeLaVille, phraseDesPeines, type Delit, type LoiDeLaVille } from "@/src/core/worldgen/loi";
import { chanceDEtrePris } from "@/src/core/economie/marcheNoir";
import { repressionDuMarche } from "@/src/core/worldgen/enversEnVille";
import { TRACE_FR } from "@/src/i18n/marcheNoirFr";
import { lotsInterdits, saisirDesLots } from "@/src/server/services/contrebande";
import { ecrireHautsFaits, type ScenaDuHautFait } from "@/src/server/services/hautsFaits";
import { apprendreLesEdits } from "@/src/server/services/comptoir";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { rendLesFugitifs, type DiplomatiePresente } from "@/src/core/worldgen/diplomatieEnVille";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/** Un haut fait du personnage, tel qu'il vient d'être écrit, et combien de personnes l'ont vu. */
export interface ActeVu {
  kind: DeedKind;
  gravity: DeedGravity;
  temoins: number;
  /** V4-271 : à qui il l'a fait, quand on le sait : nuire à son hôte se juge à part. */
  victimId?: string | null;
}

interface QuiEtOu {
  campaignId: string;
  pcEntityId: string;
  sessionEventId: string | null;
}

/** La ville où la scène se tient et sa loi ; `null` en route, ou dans un lieu sans ville à fiche. */
function villeDeLaLoi(scene: SceneState): { cityId: string; loi: LoiDeLaVille; politiques: readonly PolitiqueDuLieu[]; seed: number; diplomatie: DiplomatiePresente | undefined } | null {
  const life = scene.life;
  if (!life?.cityId || life.locationId !== scene.locationId) return null;
  return { cityId: life.cityId, loi: loiDeLaVille(life.settlement, regimeDeLaVie(life)), politiques: politiquesDeLaVille(life.settlement), seed: life.settlement.seed, diplomatie: life.settlement.history_present?.diplomacy };
}

async function apprendre(supabase: TypedClient, p: QuiEtOu, cityId: string, delits: readonly Delit[]): Promise<Delit[]> {
  try {
    const { revealed } = await revealFacets(supabase, { campaignId: p.campaignId, entityId: cityId, facets: delits.map(facetteDeLoi), sourceEventId: p.sessionEventId });
    return delits.filter((d) => revealed.includes(facetteDeLoi(d)));
  } catch (e) {
    // La loi s'applique quand même ; elle manquera seulement à la page de la ville, jusqu'à la prochaine fois.
    console.error("Loi de la ville non retenue", cityId, e);
    return [];
  }
}

/** V4-279 : l'affaire retient de quel État elle est ; sans pactes, rien. */
const chezLui = (a: Affaire, d: DiplomatiePresente | undefined): Affaire => (d?.state ? { ...a, etat: d.state.id } : a);

const avecJustice = (scene: SceneState, justice: SceneState["justice"]): SceneState => {
  if (justice === scene.justice) return scene;
  const { justice: _avant, ...reste } = scene;
  void _avant;
  return justice ? { ...reste, justice } : reste;
};

/**
 * V4-47 (specs/vie-du-monde.md §18) — La loi du lieu répond aux actes que des
 * témoins ont vus. Le serveur lance le dé, le moteur décide (règle 8) : la
 * garde ne vient pas, ou une affaire s'ouvre, qu'elle posera au personnage dès
 * que le combat est fini.
 *
 * Coût (docs/QUOTAS.md) : rien sans délit vu ; sinon, quand la garde vient,
 * une lecture et au plus une écriture de facette. L'appelant écrit la scène.
 */
export async function jugerLesActes(supabase: TypedClient, p: QuiEtOu & { scene: SceneState; actes: readonly ActeVu[] }): Promise<SceneState> {
  let { scene } = p;
  const ici = p.actes.length > 0 ? villeDeLaLoi(scene) : null;
  if (!ici) return scene;
  const heure = scene.time.day * 24 + scene.time.hour;
  const vie = scene.trainDeVie?.[p.pcEntityId];
  const palier = vie?.vecu ?? vie?.palier;
  for (const acte of p.actes) {
    const suite = suiteDeLaLoi(ici.loi, { kind: acte.kind, gravite: acte.gravity, temoins: acte.temoins, heure, lieuId: scene.locationId, ...(palier ? { palier } : {}) }, serverRng.nextInt(1_000) / 1_000);
    if (suite.issue === "rien") continue;
    scene = avecJustice(scene, retenirLAffaire(scene.justice, ici.cityId, chezLui(suite.affaire, ici.diplomatie)));
    await apprendre(supabase, p, ici.cityId, [suite.affaire.delit]);
  }
  return scene;
}

/** Le palier de vie qu'on voit au personnage : certaines villes n'en jugent pas les riches. */
const palierVu = (scene: SceneState, pcEntityId: string) => {
  const vie = scene.trainDeVie?.[pcEntityId];
  return vie?.vecu ?? vie?.palier;
};
/** Au-delà, ce n'est plus un petit arrangement. */
const LOTS_D_UN_TRAFIC = 5;

/**
 * V4-339 (`specs/societes.md` §6.9) — le personnage est pris dans un lieu de
 * l'ombre, ou à couvrir quelqu'un : la garde vient selon la loi du lieu, et il
 * apprend cette loi à ses dépens. `poursuivi: false` : on l'a vu, et la ville
 * ne punit pas ce délit. Coût : une écriture de facette quand il est poursuivi.
 */
export async function prisDansLOmbre(supabase: TypedClient, p: QuiEtOu & { scene: SceneState; delit: Delit; grave: boolean }): Promise<{ scene: SceneState; poursuivi: boolean }> {
  const ici = villeDeLaLoi(p.scene);
  const palier = palierVu(p.scene, p.pcEntityId);
  const affaire = ici && affaireDuDelit(ici.loi, p.delit, { gravite: p.grave ? "notable" : "mineur", heure: p.scene.time.day * 24 + p.scene.time.hour, lieuId: p.scene.locationId, ...(palier ? { palier } : {}) });
  if (!ici || !affaire) return { scene: p.scene, poursuivi: false };
  await apprendre(supabase, p, ici.cityId, [p.delit]);
  return { scene: avecJustice(p.scene, retenirLAffaire(p.scene.justice, ici.cityId, affaire)), poursuivi: true };
}

/** Ce qu'on retient d'un trafic découvert : le haut fait, et la loi de la ville apprise à ses dépens. */
async function laisserUneTrace(supabase: TypedClient, p: { ou: ScenaDuHautFait; cityId: string; lots: number; phrase: string; poursuivi: boolean }): Promise<void> {
  const gravity: DeedGravity = p.lots >= LOTS_D_UN_TRAFIC ? "notable" : "mineur";
  // Une seule nature en base pour la fraude et la contrebande : la phrase dit laquelle.
  await ecrireHautsFaits(supabase, { ...p.ou, anonymousWitnesses: p.ou.anonymousWitnesses + 1 }, [{ kind: "escroquerie", gravity, victimId: null, victimeTemoin: false, phrase: p.phrase }]);
  if (p.poursuivi) await apprendre(supabase, { campaignId: p.ou.campaignId, pcEntityId: p.ou.pcEntityId, sessionEventId: p.ou.sessionEventId }, p.cityId, ["smuggling"]);
}

/**
 * V4-88 (specs/economie-des-denrees.md §6.3) — Le personnage vient d'acheter
 * ou de vendre au marché noir : le serveur lance le risque d'être vu. Pris, il
 * laisse une trace dans la réputation, et la garde vient selon la loi du lieu.
 *
 * Coût (docs/QUOTAS.md) : rien si personne n'a vu ; sinon une écriture de haut
 * fait et une de facette. L'appelant écrit la scène.
 */
export async function risqueDuTrafic(supabase: TypedClient, p: { ou: ScenaDuHautFait; scene: SceneState; lots: number }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, lots } = p;
  const ici = villeDeLaLoi(scene);
  if (!ici || !scene.life || serverRng.nextInt(1_000) / 1_000 >= chanceDEtrePris({ repression: repressionDuMarche(scene.life.settlement, ici.loi.zele), lots })) return { scene, faits: [] };
  const palier = palierVu(scene, p.ou.pcEntityId);
  const affaire = affaireDeContrebande(ici.loi, { gravite: lots >= LOTS_D_UN_TRAFIC ? "notable" : "mineur", heure: p.ou.hour, lieuId: scene.locationId, surPlace: false, ...(palier ? { palier } : {}) });
  await laisserUneTrace(supabase, { ou: p.ou, cityId: ici.cityId, lots, phrase: TRACE_FR.trafic, poursuivi: affaire !== null });
  if (!affaire) return { scene, faits: [dire({ sorte: "trafic_vu_sans_suite" })] };
  return { scene: avecJustice(scene, retenirLAffaire(scene.justice, ici.cityId, chezLui(affaire, ici.diplomatie))), faits: [dire({ sorte: "trafic_vu_denonce" })] };
}

/**
 * V4-88 — La garde a trouvé de la contrebande à la porte de cette ville, où la
 * scène va se poser : elle attend la réponse du personnage sur place.
 */
export async function prisALaPorte(supabase: TypedClient, p: { ou: ScenaDuHautFait; scene: SceneState; cityId: string; loi: LoiDeLaVille; lots: number }): Promise<{ scene: SceneState; faits: string[] }> {
  const palier = palierVu(p.scene, p.ou.pcEntityId);
  const affaire = affaireDeContrebande(p.loi, { gravite: p.lots >= LOTS_D_UN_TRAFIC ? "notable" : "mineur", heure: p.ou.hour, lieuId: p.cityId, surPlace: true, ...(palier ? { palier } : {}) });
  await laisserUneTrace(supabase, { ou: { ...p.ou, placeId: p.cityId }, cityId: p.cityId, lots: p.lots, phrase: TRACE_FR.porte, poursuivi: affaire !== null });
  if (!affaire) return { scene: p.scene, faits: [] };
  const justice = retenirLAffaire(p.scene.justice, p.cityId, affaire);
  const retenue = justice[p.cityId];
  return { scene: avecJustice(p.scene, justice), faits: retenue?.statut === "posee" ? [phraseDeLExigence(retenue)] : [] };
}

/**
 * V4-47 — Ce que la justice fait de ce tour : le personnage répond à la garde
 * (payer, la soudoyer, se rendre, partir, se dérober), ou son affaire suit
 * son cours ; et s'il demande la loi du lieu, il l'apprend.
 *
 * Coût : rien sans affaire ni question. Payer lit l'inventaire et la monnaie,
 * puis débite ; demander la loi lit et écrit les facettes de la ville.
 */
export async function suivreLaJustice(supabase: TypedClient, p: QuiEtOu & { scene: SceneState; texte: string; callerId: string }): Promise<{ scene: SceneState; faits: string[] }> {
  let { scene } = p;
  const faits: string[] = [];
  const ici = villeDeLaLoi(scene);
  if (!ici || scene.activeCombatId) return { scene, faits };
  const heure = scene.time.day * 24 + scene.time.hour;

  // Les affaires des autres villes : il en est parti.
  const ailleurs = Object.entries(scene.justice ?? {}).filter(([id]) => id !== ici.cityId);
  const quittees = ailleurs.map(([id, a]) => [id, quitterLaVille(a, heure)] as const);
  if (quittees.some(([, a], i) => a !== ailleurs[i]![1])) scene = avecJustice(scene, { ...scene.justice, ...Object.fromEntries(quittees) });

  // V4-279 : banni ou recherché dans un pays à qui celui-ci rend ses fugitifs.
  const { diplomatie } = ici;
  const rendu = diplomatie ? fugitifReconnu(scene.justice, { cityId: ici.cityId, loi: ici.loi, heure, lieuId: scene.locationId, seed: ici.seed, rend: (etat) => rendLesFugitifs(diplomatie, etat) }) : null;
  if (rendu) return { scene: avecJustice(scene, rendu.justice), faits: [rendu.fait] };

  const affaire = scene.justice?.[ici.cityId];
  if (affaire) {
    const suite = (await repondre(supabase, p, ici, affaire, scene.locationId, heure)) ?? avancerLAffaire(affaire, { loi: ici.loi, heure, lieuId: scene.locationId, seed: ici.seed });
    if (suite) {
      scene = avecJustice(scene, suite.affaire ? { ...scene.justice, [ici.cityId]: suite.affaire } : sansLAffaire(scene.justice, ici.cityId));
      faits.push(suite.fait);
    }
  }

  if (demandeLaLoi(p.texte)) {
    const nouveaux = await apprendre(supabase, p, ici.cityId, delitsDeLaVille(ici.loi));
    if (nouveaux.length > 0) faits.push(dire({ sorte: "loi_expliquee", texte: phraseDesPeines(ici.loi.peines) }));
    // V4-87 : la loi dit aussi ce que l'État règle du commerce.
    const edits = await apprendreLesEdits(supabase, { campaignId: p.campaignId, cityId: ici.cityId, politiques: ici.politiques, sourceEventId: p.sessionEventId });
    if (edits.length > 0) faits.push(dire({ sorte: "edits_expliques", texte: edits.map(phraseDeLEdit).join(" ") }));
  }
  return { scene, faits };
}

/** La réponse du personnage à une garde qui l'attend, dans le lieu où elle l'attend ; `null` : il parlemente. */
async function repondre(supabase: TypedClient, p: QuiEtOu & { texte: string; callerId: string }, ici: { loi: LoiDeLaVille; politiques: readonly PolitiqueDuLieu[] }, affaire: Affaire, lieuId: string, heure: number): Promise<{ affaire: Affaire | null; fait: string } | null> {
  if (affaire.statut !== "posee" || affaire.lieuId !== lieuId) return null;
  const reponse = reponseALaGarde(p.texte);
  if (!reponse) return null;
  const [inventaire, system] = await Promise.all([readInventorySnapshot(supabase, p.pcEntityId), readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId })]);
  const suite = repondreALaGarde(ici.loi, affaire, reponse, { bourseCp: inventaire ? totalValueCp(inventaire.currency, system) : 0, heure });
  if (suite.debitCp > 0) {
    const ecrit = await changeCurrency(supabase, { entityId: p.pcEntityId, delta: { cp: -suite.debitCp }, actorUserId: p.callerId, system });
    if ("error" in ecrit) {
      console.error("Justice : la bourse n'a pas pu être débitée", p.pcEntityId, ecrit.error);
      return null;
    }
  }
  // V4-88 : la contrebande change de mains quand la garde en a fini avec lui, jamais s'il l'a achetée ou s'est enfui.
  if (inventaire && saisitLaContrebande(affaire, reponse, suite.affaire)) {
    const saisis = await saisirDesLots(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId, callerId: p.callerId, lots: lotsInterdits(inventaire.items, ici.politiques) });
    if (saisis.length > 0) return { ...suite, fait: `${suite.fait} ${dire({ sorte: "contrebande_saisie", texte: saisis.map((l) => l.label).join(", ") })}` };
  }
  return suite;
}
