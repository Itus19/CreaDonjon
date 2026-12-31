import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { droitsDuRang, droitsDansLaVille, RANGS, type JeuDeRangs, type Rang } from "@/src/core/rules/rangs";
import { marcheDeLaLoyaute, type Compagnie, type Membre } from "@/src/core/rules/compagnie";
import { afficheDeLaQuete, auRegistre, type AuRegistre } from "@/src/core/rules/registreDeGuilde";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { corpsPermis } from "@/src/core/worldgen/guilde";
import { formatCpFr } from "@/src/i18n/fr";
import { DROIT_FR, ONGLET_FR, partageEnMots, STATUT_FR, type PhraseDeGuilde, type VueDeLaGuilde } from "@/src/i18n/guildeFr";
import { GUILDE_FR, nomDuRang } from "@/src/i18n/tableauFr";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listJournalDesQuetes } from "@/src/server/repos/sessions";
import { guildeDuMonde, maisonDeLaVille } from "@/src/server/services/droitsDeGuilde";
import { panneauIci } from "@/src/server/services/quetesDuTour";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { journal, lireLesQuetes } from "@/src/server/services/soloQuests";
import { laMaisonIci, panneauSansMaison, type MaisonIci } from "@/src/server/services/tableauDeGuilde";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-355 (`specs/societes.md` §11.10) — l'onglet « Guilde » : la plaque, les
 * quêtes prises au tableau, la compagnie, ce qu'on peut faire ici. `null` :
 * rien de tel, ni maison ici, ni plaque, ni compagnie ; dans un monde sans
 * guilde, l'onglet n'existe donc pas. Un panneau qui se cache n'est jamais dit
 * à qui n'a pas de plaque (règle 5) ; la loyauté sort en mots, jamais en chiffre.
 *
 * Coût (docs/QUOTAS.md) : à l'ouverture du volet seulement. La scène, la
 * séance, le journal des quêtes, les réglages du monde, le nom de la ville si
 * la guilde y est ; les quêtes du monde pour qui a une plaque.
 */
export async function lireTaGuilde(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<VueDeLaGuilde | null> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return null;
  const monde = await guildeDuMonde(supabase, qui.worldId);
  const compagnie = scene.compagnies?.[qui.entityId] ?? null;
  if ((monde.cran === "none") && !compagnie) return null;
  const [maison, sans, events] = await Promise.all([
    laMaisonIci(supabase, scene, qui.worldId),
    panneauSansMaison(supabase, scene, qui.worldId),
    getOrOpenSessionForCampaign(supabase, p.campaignId).then((s) => listJournalDesQuetes(supabase, s)).then(journal),
  ]);
  const registre = monde.cran === "none" ? null : auRegistre(events, qui.entityId);
  const inscrit = registre !== null && registre.maison !== null;
  const louage = sans?.genre === "louage" ? sans : null;
  if (!maison && !louage && !inscrit && !compagnie) return null;

  const [quetes, tableauIci] = await Promise.all([inscrit ? lireLesQuetes(supabase, qui.worldId) : [], maison || louage ? panneauIci(supabase, scene) : false]);
  const jour = scene.time.day;
  const enVille = villeDeLaScene(scene) !== null;
  return {
    plaque: registre && inscrit ? laPlaque(registre, { maison, rangs: monde.rangs, chacuneSeule: monde.cran !== null && !corpsPermis(monde.cran) }) : null,
    ici: maison ? ONGLET_FR.ici(maison.maison.nom, STATUT_FR[statutDe(maison)]) : louage ? ONGLET_FR.louage : inscrit && sans?.genre === "cache" ? GUILDE_FR.interdite : null,
    quetes: quetes.flatMap((q) => {
      const affiche = q.data.state === "in_progress" ? afficheDeLaQuete(events, q.bloc.id) : null;
      return affiche ? [{ rang: mot(affiche.rank, monde.rangs), titre: q.titre, reste: affiche.until === undefined ? ONGLET_FR.sansDelai : GUILDE_FR.reste(affiche.until - jour) }] : [];
    }),
    compagnie: compagnie && laCompagnie(compagnie, { rangs: monde.rangs, jour, enVille, inscrit }),
    gestes: lesGestes({ maison, tableauIci, inscrit, compagnie }),
  };
}

const mot = (rang: Rang, rangs: JeuDeRangs) => nomDuRang(RANGS[rang]!.cle, rangs);
const statutDe = (m: MaisonIci) => maisonDeLaVille(m.ville)?.status ?? "tolerated";

function laPlaque(r: AuRegistre, p: { maison: MaisonIci | null; rangs: JeuDeRangs; chacuneSeule: boolean }): VueDeLaGuilde["plaque"] {
  const suivant = RANGS[r.rang + 1];
  const epreuve = r.epreuveOuverte === null ? null : RANGS[r.epreuveOuverte]!;
  const droits = p.maison ? droitsDansLaVille({ rang: r.rang, inscrit: r.maison!.cityId, cityId: p.maison.maison.cityId, statut: statutDe(p.maison), chacuneSeule: p.chacuneSeule }) : droitsDuRang(r.rang, "tolerated");
  return {
    rang: mot(r.rang, p.rangs),
    maison: ONGLET_FR.maison(r.maison!.nom),
    points: r.points,
    seuil: suivant?.seuil ?? null,
    suivant: suivant && suivant.seuil !== null ? mot((r.rang + 1) as Rang, p.rangs) : null,
    note: r.aLEpreuve ? ONGLET_FR.aLEpreuve : epreuve?.epreuve ? ONGLET_FR.epreuve[epreuve.epreuve](nomDuRang(epreuve.cle, p.rangs)) : null,
    ouvre: droits.flatMap((d) => DROIT_FR[d] ?? []),
  };
}

function laCompagnie(c: Compagnie, p: { rangs: JeuDeRangs; jour: number; enVille: boolean; inscrit: boolean }): NonNullable<VueDeLaGuilde["compagnie"]> {
  const meneur = c.membres.find((m) => m.entityId === c.mene);
  const geste = (m: Membre): PhraseDeGuilde | null =>
    !p.enVille ? null : m.place === "in_town" ? { cle: "reprendre", phrase: ONGLET_FR.phrases.reprendre(m.nom) } : m === meneur ? null : { cle: "laisser", phrase: ONGLET_FR.phrases.laisser(m.nom) };
  return {
    nom: c.nom,
    meneur: meneur ? ONGLET_FR.meneur(meneur.nom) : null,
    partage: ONGLET_FR.partage(partageEnMots(c.partage)),
    caisse: ONGLET_FR.caisse(formatCpFr(c.caisseCp)),
    cotisation: p.inscrit ? ONGLET_FR.cotisation(c.cotisation - p.jour) : ONGLET_FR.sansCotisation,
    membres: c.membres.map((m) => ({ nom: m.nom, rang: mot(m.rang, p.rangs), humeur: ONGLET_FR.humeur[marcheDeLaLoyaute(m.loyaute)], place: ONGLET_FR.place[m.place], geste: geste(m) })),
  };
}

function lesGestes(p: { maison: MaisonIci | null; tableauIci: boolean; inscrit: boolean; compagnie: Compagnie | null }): PhraseDeGuilde[] {
  const comptoir = p.maison !== null && p.maison.maison.forme !== "board";
  const mene = p.compagnie === null || p.compagnie.mene === null;
  const { phrases } = ONGLET_FR;
  return [
    ...(comptoir && !p.inscrit ? [{ cle: "inscrire" as const, phrase: phrases.inscrire }] : []),
    ...(p.tableauIci ? [{ cle: "tableau" as const, phrase: phrases.tableau }] : []),
    ...(p.compagnie === null && (p.maison !== null || p.inscrit) ? [{ cle: "fonder" as const, phrase: phrases.fonder }] : []),
    ...(comptoir && mene && p.compagnie?.annonce?.cityId !== p.maison?.maison.cityId ? [{ cle: "annonce" as const, phrase: phrases.annonce }] : []),
    ...(p.maison ? [{ cle: "voir" as const, phrase: phrases.voir }] : []),
    ...(p.compagnie ? [{ cle: "quitter" as const, phrase: phrases.quitter }] : []),
  ];
}

