import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import {
  demandeDAttente,
  demandeDeChute,
  demandeDePret,
  demandeDeReaction,
  demandeDeSauvegarde,
  demandeDeVigilant,
  demandeDOpportunite,
  demandesDeFenetre,
  idDeLigneDeFenetre,
  REPONSE,
  type ComplementDeReaction,
  type ReponseChoisie,
  type TraducteurDeDemande,
  type VueDeLaDemande,
} from "./demande";
import { ErreurDeReponse, estUnRefusDejaRepondu } from "./demandesDeReponse";
import { declencherPret } from "./initiativeApi";
import type { OffreDuCombat } from "./offresOpportunite";
import type { ReactionDuCombat } from "./offresReaction";
import { repondreOpportuniteTable } from "./opportuniteTableApi";
import type { DemandeDeTable, SuiteDeReponse } from "./pileDeLaTable";
import { resoudreLaChute } from "./planCombatApi";
import type { PretDuCombat } from "./pretsTable";
import { lignesARepondre, type FenetreReaction, type QuiReagit } from "./reactions";
import { agirSurFenetre, type IssueReprise } from "./reactionsApi";
import { repondreReactionTable } from "./reactionTableApi";
import { corpsDeChute, corpsDeReaction, corpsDeSauvegarde, corpsDOpportunite, gesteDeFenetre, gesteDeVigilant } from "./reponsesDeDemande";
import { estUnTest, issueDepuisReponse, type DemandeSauvegarde } from "./sauvegardes";
import { repondreSauvegarde } from "./sauvegardesApi";
import { envoyerVigilantTable } from "./vigilantApi";

/**
 * V4-203 — chaque question de la table, prête pour la pile : sa vue (`demande.ts`), l'appel de SA route, inchangée,
 * et ce que la réponse donne à lire. Le même code sert à la joueuse et au MJ ; `vue` change la phrase, et qui est
 * nommé quand l'autre côté a répondu le premier. Les appels ne partent que d'une réponse, jamais d'un chargement.
 */
export interface Contexte {
  campaignId: string;
  vue: VueDeLaDemande;
  t: TraducteurDeDemande;
  /** Relire ce que la réponse a changé ; appelé aussi quand l'autre côté a répondu le premier. */
  apres?: (() => unknown) | undefined;
}
export interface ContexteDeCombat extends Contexte {
  combatId: string;
}

/** Ce que la personne qui répond doit savoir de l'autre côté. `pj` : la question est aussi sur un téléphone. */
function deuxCotes({ vue, t }: Contexte, qui: string, pj: boolean): Pick<DemandeDeTable, "dejaRepondu" | "note"> {
  if (vue === "joueuse") return { dejaRepondu: t("dejaRepondu.mj") };
  return { dejaRepondu: t("dejaRepondu.joueuse", { nom: qui }), ...(pj ? { note: t("notes.memeFenetre", { nom: qui }) } : {}) };
}

async function puisRelire<T>(c: Contexte, appel: Promise<T>): Promise<T> {
  try {
    const rendu = await appel;
    c.apres?.();
    return rendu;
  } catch (e) {
    if (e instanceof ErreurDeReponse && estUnRefusDejaRepondu(e.statut)) c.apres?.();
    throw e;
  }
}

/** Les faits d'un geste joué par le MJ ; la joueuse les lit dans le journal, comme avant. */
const suiteDesFaits = (c: Contexte, faits: readonly string[]): SuiteDeReponse | null => (c.vue === "mj" && faits.length > 0 ? { titre: faits[0]!, lignes: faits.slice(1) } : null);

export function tableSauvegarde(c: Contexte, d: DemandeSauvegarde, qui: string | null, onAnnonces: (annonces: AnnonceDeDeplacement[], combatId: string | null) => void): DemandeDeTable {
  const { t } = c;
  return {
    vue: demandeDeSauvegarde(d, qui, t),
    ...deuxCotes(c, qui ?? t("quelquUn"), d.target_user_id !== null),
    envoyer: async (r) => {
      const res = await repondreSauvegarde(c.campaignId, d.id, corpsDeSauvegarde(r), t("erreurs.reponse"));
      if (!res.ok) {
        if (res.dejaRepondu) c.apres?.();
        throw res.dejaRepondu ? new ErreurDeReponse(res.erreur, 409) : new Error(res.erreur);
      }
      c.apres?.();
      const { reponse } = res;
      if (reponse.annonces?.length) onAnnonces(reponse.annonces, d.combat_id);
      // V3.1-163 : une fenêtre de réaction s'est ouverte sur ce jet ; le serveur n'a encore rien tranché.
      if (reponse.rollWindowId) return { titre: t("suites.attenteReactions"), lignes: [d.label] };
      // De qui il s'agit : le MJ répond pour dix monstres d'affilée.
      const sujet = qui ? t("genreEtQui", { genre: qui, qui: d.label }) : d.label;
      const { total, dc, reussie } = issueDepuisReponse(reponse, d.dc);
      const cle = estUnTest(d) ? (reussie ? "testReussi" : "testRate") : reussie ? "sauvegardeReussie" : "sauvegardeRatee";
      return { titre: t(`suites.${cle}`, { total, dd: dc }), lignes: [sujet, ...reponse.changes], ton: reussie ? "reussite" : "echec" };
    },
  };
}

/** Ce qu'une reprise a appliqué, tel que le serveur l'a tranché. */
export function suiteDeReprise(label: string, reprise: IssueReprise, t: TraducteurDeDemande): SuiteDeReponse {
  const { test } = reprise;
  const verdict = test ? [t(test.verdict === "success" ? "suites.jetReussi" : test.verdict === "fail" ? "suites.jetRate" : "suites.jetSansVerdict", { what: test.what, total: test.total })] : [];
  return { titre: t("suites.jet"), lignes: [label, ...verdict, ...reprise.phrases] };
}

/** Un jet en suspens : une demande par ligne à moi ; le MJ qui n'en a plus garde « Continuer sans attendre ». */
export function tableFenetre(c: Contexte, f: FenetreReaction, moi: QuiReagit, onReprise: (fenetreId: string) => void): DemandeDeTable[] {
  const { t } = c;
  const envoyer = (ligne: number | null) => async (r: ReponseChoisie) => {
    const res = await agirSurFenetre(c.campaignId, f.id, gesteDeFenetre(r, ligne), t("erreurs.reponse"));
    if (!res.ok) throw new Error(res.erreur);
    if (!res.reponse.reprise) return null;
    onReprise(f.id);
    return suiteDeReprise(f.label, res.reponse.reprise, t);
  };
  const dejaRepondu = t("dejaRepondu.fenetre");
  const lignes = lignesARepondre([f], moi);
  if (lignes.length === 0) return moi.isMj ? [{ vue: demandeDAttente(f, t), dejaRepondu, envoyer: envoyer(null) }] : [];
  const vues = demandesDeFenetre(f, moi, t);
  return lignes.flatMap(({ index }) => {
    const vue = vues.find((v) => v.id === idDeLigneDeFenetre(f.id, index));
    return vue ? [{ vue, dejaRepondu, envoyer: envoyer(index) }] : [];
  });
}

export function tableOpportunite(c: ContexteDeCombat, o: OffreDuCombat, pj: boolean): DemandeDeTable {
  return {
    vue: demandeDOpportunite(o, c.vue, c.t),
    ...deuxCotes(c, o.attaquant, pj),
    envoyer: async (r) => suiteDesFaits(c, await puisRelire(c, repondreOpportuniteTable(c.campaignId, c.combatId, { reactorId: o.reactorId, moverId: o.moverId, ...corpsDOpportunite(r) }, c.t("erreurs.reponse")))),
  };
}

/** `complement` : `undefined` tant qu'il se lit ; `{}` quand il n'y a rien à lire. */
export function tableReaction(c: ContexteDeCombat, x: ReactionDuCombat, pj: boolean, complement: ComplementDeReaction | undefined): DemandeDeTable {
  return {
    vue: demandeDeReaction(x, c.vue, complement ?? {}, c.t),
    ...deuxCotes(c, x.reacteur, pj),
    enLecture: complement === undefined,
    envoyer: async (r) => suiteDesFaits(c, await puisRelire(c, repondreReactionTable(c.campaignId, c.combatId, { reactorId: x.reactorId, sourceId: x.sourceId, regle: x.regle, ...corpsDeReaction(r) }, c.t("erreurs.reponse")))),
  };
}

/** Seul le MJ déclenche une action préparée ; la garder n'écrit rien, le rappel se range pour ce tour. */
export function tablePret(c: ContexteDeCombat, p: PretDuCombat, cible: { id: string; label: string }, onGarder: () => void): DemandeDeTable {
  return {
    vue: demandeDePret(p, cible.label, c.t),
    dejaRepondu: c.t("dejaRepondu.pret", { nom: p.holder }),
    note: c.t("notes.pret"),
    envoyer: async (r) => {
      if (r.cle !== REPONSE.agir) {
        onGarder();
        return null;
      }
      return suiteDesFaits(c, (await puisRelire(c, declencherPret(c.campaignId, c.combatId, { participantId: p.holderId, cibleId: cible.id }, c.t("erreurs.pret")))).faits);
    },
  };
}

export interface ChuteEnAttente {
  id: string;
  label: string;
  metres: number;
  des: number;
}

export function tableChute(c: ContexteDeCombat, chute: ChuteEnAttente, pj: boolean): DemandeDeTable {
  const { t } = c;
  return {
    vue: demandeDeChute(chute, c.vue, t),
    ...deuxCotes(c, chute.label, pj),
    envoyer: async (r) => {
      const corps = corpsDeChute(r);
      const { total } = await puisRelire(c, resoudreLaChute(c.campaignId, c.combatId, chute.id, corps, t("erreurs.chute")));
      return { titre: corps.resolution === "poser" ? t("suites.pose", { nom: chute.label }) : t("suites.tombe", { nom: chute.label, total }) };
    },
  };
}

export function tableVigilant(c: ContexteDeCombat, v: Parameters<typeof demandeDeVigilant>[0], qui: string | null): DemandeDeTable | null {
  const vue = demandeDeVigilant(v, qui, c.vue, c.t);
  if (!vue) return null;
  return {
    vue,
    ...deuxCotes(c, qui ?? c.t("quelquUn"), false),
    envoyer: async (r) => {
      const geste = gesteDeVigilant(v, r);
      if (geste) await puisRelire(c, envoyerVigilantTable(c.campaignId, c.combatId, geste, c.t("erreurs.vigilant")));
      return null;
    },
  };
}
