import type { Skill } from "./abilities";
import { ACTIONS_SRD } from "./actionsSrd";
import { premiereTournure } from "./actionsCommunes";
import type { ButDeCombat, EtatDeCombat } from "./combatMinds";

/**
 * V4-90 — L'action Influence (SRD 5.2.1, glossaire « Influence ») en
 * fonctions PURES. Le moteur classe la demande d'après ce qu'il sait de la
 * créature (choix de l'auteur, option A, 13 décembre 2026) :
 *
 * - **Disposée** (la demande va dans le sens de ses désirs) : accordée, sans test.
 * - **Réticente** (la demande lui répugne, ou va contre ses intérêts) : refusée, sans test.
 * - **Hésitante** : un test, DD 15 ou sa valeur d'Intelligence si elle est
 *   plus haute ; avantage si elle est Amicale, désavantage si elle est Hostile.
 *
 * Ce qu'il sait : la demande, lue dans la phrase par un lexique fermé
 * (`lireDemande`, ADR 0145) ; son attitude (l'axe amitié de la psyché, ou
 * son camp en combat) ; en combat, son but et son état (ADR 0122). Rien
 * n'est recalculé ici : l'attitude vient de ce qui existe.
 */

/** Ce que la phrase demande, en liste fermée ; `null` (rien de reconnu) : la créature hésite. */
export const DEMANDES = ["renseigner", "laisser_passer", "service", "don", "cesser", "fuir", "se_rendre", "trahir"] as const;
export type Demande = (typeof DEMANDES)[number];

export type Disposition = "disposee" | "reticente" | "hesitante";
export type AttitudeDnd = "amicale" | "indifferente" | "hostile";

/** La bande « fort » de l'axe amitié (`bands.ts`, comme `combatMinds.ts`) : au-delà, Amicale ; en deçà de son opposé, Hostile. */
export const SEUIL_D_ATTITUDE = 34;

/**
 * L'attitude au sens des règles. En combat, le camp l'emporte : un ennemi
 * est Hostile, un allié Amical. Hors combat : l'axe amitié envers le
 * personnage ; inconnu, Indifférente.
 */
export function attitudeDnd(p: { amitie: number | null; camp?: "ennemi" | "allie" | null }): AttitudeDnd {
  if (p.camp === "ennemi") return "hostile";
  if (p.camp === "allie") return "amicale";
  if (p.amitie === null) return "indifferente";
  if (p.amitie >= SEUIL_D_ATTITUDE) return "amicale";
  if (p.amitie <= -SEUIL_D_ATTITUDE) return "hostile";
  return "indifferente";
}

/**
 * V4-195 (Agrandissement/rapetissement, Lévitation) — hors combat, qui consent à un sort qu'on lui pose : une
 * créature Amicale envers le lanceur ; une Indifférente ou une Hostile refuse et fait sa sauvegarde.
 */
export const ATTITUDES_QUI_CONSENTENT: readonly AttitudeDnd[] = ["amicale"];

export function consentAuSort(attitude: AttitudeDnd): boolean {
  return ATTITUDES_QUI_CONSENTENT.includes(attitude);
}

/** Les compétences des tests sociaux (Charisme) : celles que l'Avantage d'une source charmeuse touche. */
export const COMPETENCES_SOCIALES = ["deception", "intimidation", "performance", "persuasion"] as const;

/**
 * V4-195 (Charme-personne, état Charmé, brique `source_link.source_social_advantage`) — la créature charmée par
 * `sourceId` : sa source a l'Avantage aux tests sociaux contre elle. Lu sur ses effets posés (l'état et sa source).
 */
export function charmeeParLaSource(effets: readonly { conditions: readonly string[]; source: string }[], sourceId: string): boolean {
  return effets.some((e) => e.source === sourceId && e.conditions.includes("charmed"));
}

/** V4-195 : Tromperie, Intimidation, Représentation ou Persuasion. */
export function estUnTestSocial(skill: string): boolean {
  return (COMPETENCES_SOCIALES as readonly string[]).includes(skill);
}

/**
 * V4-195 (Charmé à la table, esquisse A) — les lignes du combat que `sourceId` a charmées, d'après les effets
 * déjà lus : les pastilles « Charmé par toi » de l'outil de dés. `porteur` : la clé de la ligne dans les effets.
 */
export function lignesCharmeesPar(
  effets: readonly { bearer: string; conditions: readonly string[]; source: string }[],
  lignes: readonly { id: string; label: string; porteur: string }[],
  sourceId: string
): { id: string; label: string }[] {
  return lignes.filter((l) => charmeeParLaSource(effets.filter((e) => e.bearer === l.porteur), sourceId)).map((l) => ({ id: l.id, label: l.label }));
}

export interface CreatureInfluencee {
  attitude: AttitudeDnd;
  /** En combat : son esprit (ADR 0122) ; hors combat, `null`. */
  combat: { but: ButDeCombat; etat: EtatDeCombat } | null;
}

const ARRETER_LE_COMBAT: readonly Demande[] = ["cesser", "fuir", "se_rendre"];

/**
 * Classer la demande. L'ordre compte :
 * 1. trahir les siens va toujours contre ses intérêts : réticente ;
 * 2. en combat, demander d'arrêter : qui fuit déjà ou s'est rendu y est
 *    disposé ; qui veut survivre est disposé à cesser ou fuir, hésite à se
 *    rendre ; qui veut vaincre refuse ; qui défend, arrête ou pille hésite ;
 * 3. une Hostile refuse un don ou un service ; une Amicale renseigne et
 *    laisse passer sans test ;
 * 4. sinon (ou demande non reconnue), elle hésite.
 */
export function classerDemande(demande: Demande | null, c: CreatureInfluencee): { disposition: Disposition; raison: string } {
  if (demande === "trahir") return { disposition: "reticente", raison: "trahir les siens va contre ses intérêts" };
  if (demande && ARRETER_LE_COMBAT.includes(demande) && c.combat) {
    const { but, etat } = c.combat;
    if (etat === "fuite" || etat === "rendu") return { disposition: "disposee", raison: etat === "fuite" ? "elle ne cherche plus qu'à fuir" : "elle s'est déjà rendue" };
    if (but === "survivre") return demande === "se_rendre" ? { disposition: "hesitante", raison: "elle veut survivre, mais se rendre l'expose" } : { disposition: "disposee", raison: "elle ne veut que survivre" };
    if (but === "vaincre") return { disposition: "reticente", raison: "elle se bat pour vaincre et son moral tient" };
    return { disposition: "hesitante", raison: "son moral tient, mais elle peut l'entendre" };
  }
  if (demande && ARRETER_LE_COMBAT.includes(demande) && !c.combat) {
    return c.attitude === "amicale" ? { disposition: "disposee", raison: "elle vous est favorable" } : { disposition: "hesitante", raison: "rien ne l'y pousse ni ne l'en empêche" };
  }
  if (c.attitude === "hostile" && (demande === "don" || demande === "service")) return { disposition: "reticente", raison: "elle vous est hostile" };
  if (c.attitude === "amicale" && (demande === "renseigner" || demande === "laisser_passer")) return { disposition: "disposee", raison: "elle vous est favorable et cela ne lui coûte rien" };
  return { disposition: "hesitante", raison: demande === null ? "la demande n'est pas claire pour elle" : "elle pèse le pour et le contre" };
}

/**
 * Le test d'une créature hésitante : DD 15, ou sa valeur d'Intelligence si
 * elle est plus haute (inconnue : 15) ; avantage si Amicale, désavantage si
 * Hostile.
 */
export function testDInfluence(p: { intelligence: number | null; attitude: AttitudeDnd }): { dd: number; avantage: "advantage" | "disadvantage" | "normal" } {
  const dd = Math.max(ACTIONS_SRD.influencer.ddMin, p.intelligence ?? 0);
  return { dd, avantage: p.attitude === "amicale" ? "advantage" : p.attitude === "hostile" ? "disadvantage" : "normal" };
}

/** Une compétence d'Influence ? Le Dressage seulement sur une Bête ou une Monstruosité (type inconnu : permis). */
export function estUneInfluence(skill: Skill, typeDeCreature: string | null): boolean {
  if (!ACTIONS_SRD.influencer.competences.includes(skill)) return false;
  if (skill === "animal_handling") return typeDeCreature === null || ACTIONS_SRD.influencer.dressageSur.includes(typeDeCreature);
  return true;
}

/** La demande, lue dans la phrase par le lexique fermé (`DEMANDES_FR`) ; `null` : rien de reconnu. */
export function lireDemande(texte: string, lexique: Readonly<Record<Demande, readonly string[]>>): Demande | null {
  return premiereTournure(texte, lexique, DEMANDES)?.cle ?? null;
}

/** La phrase de fait, en mots, quand il n'y a pas de test. */
export function faitSansTest(p: { qui: string; cible: string; disposition: Exclude<Disposition, "hesitante">; raison: string }): string {
  return p.disposition === "disposee" ? `${p.cible} accède à la demande de ${p.qui} sans se faire prier : ${p.raison}.` : `${p.cible} refuse net la demande de ${p.qui} : ${p.raison}. Aucun test n'y changerait rien.`;
}

// ---- V4-183 : la langue comprise -----------------------------------------------------

/** Tromper ou persuader demande une créature qui comprend (données du SRD) ; intimider, amuser ou amadouer une bête, non. */
export function influenceExigeDEtreCompris(skill: Skill): boolean {
  return ACTIONS_SRD.influencer.comprendreRequis.includes(skill);
}

const sansAccents = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * Les noms d'une langue, par clé : la clé du SRD (« deep-speech » lu « deep
 * speech »), son libellé dans la langue de l'interface, et les autres noms
 * français du SRD (« Commun des profondeurs »).
 */
export function nomsDesLangues(libelles: Readonly<Record<string, string>>): Record<string, string[]> {
  const noms: Record<string, string[]> = {};
  for (const [cle, libelle] of Object.entries(libelles)) noms[cle] = [cle.replace(/-/g, " "), libelle];
  noms["undercommon"] = [...(noms["undercommon"] ?? ["undercommon"]), "commun des profondeurs"];
  noms["deep-speech"] = [...(noms["deep-speech"] ?? ["deep speech"]), "langue des profondeurs"];
  return noms;
}

/** Les clés des langues que nomme une ligne « Langues », les noms les plus longs d'abord ; `"aucune"` : la ligne dit qu'elle n'en a pas. */
export function languesNommees(ligne: string, noms: Readonly<Record<string, readonly string[]>>): string[] | "aucune" {
  let texte = ` ${sansAccents(ligne).replace(/[,;()]/g, " ")} `;
  if (/^\s*(—|–|-|aucune?|none)\s*$/.test(texte) || /aucune langue|ne comprend aucune|no language/.test(texte)) return "aucune";
  const paires = Object.entries(noms)
    .flatMap(([cle, liste]) => liste.map((n) => ({ cle, nom: sansAccents(n) })))
    .sort((a, b) => b.nom.length - a.nom.length);
  const trouvees = new Set<string>();
  for (const { cle, nom } of paires) {
    const motif = new RegExp(`(^|[^a-z])${nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^a-z]|$)`, "g");
    if (motif.test(texte)) {
      trouvees.add(cle);
      texte = texte.replace(motif, "$1 ");
    }
  }
  return [...trouvees];
}

/**
 * La créature comprend-elle le personnage ? Lu dans la ligne « Langues » de
 * son bloc de stats. `true` : une langue commune, ou la télépathie ; `false` :
 * aucune langue (« — », « aucune »), ou aucune qu'il parle ; `null` : la ligne
 * est absente ou ne nomme aucune langue connue (on ne bloque pas). Les noms
 * les plus longs se lisent d'abord : « Sous-commun » n'est pas « Commun ».
 */
export function comprendLaPersonne(langues: string | null | undefined, clesDuPersonnage: readonly string[], noms: Readonly<Record<string, readonly string[]>>): boolean | null {
  if (!langues || langues.trim() === "") return null;
  if (/telepath/.test(sansAccents(langues))) return true;
  const trouvees = languesNommees(langues, noms);
  if (trouvees === "aucune") return false;
  return trouvees.length === 0 ? null : clesDuPersonnage.some((c) => trouvees.includes(c));
}

// ---- V4-183 : attendre après un échec ----------------------------------------------

export interface InfluenceRatee {
  /** L'entité de la créature. */
  cible: string;
  demande: Demande | null;
  skill: Skill;
  /** L'heure de jeu où l'on peut réessayer de la même manière. */
  jusqua: { day: number; hour: number; minute: number };
}

type Heure = { day: number; hour: number; minute: number };
const enMinutes = (t: Heure) => t.day * 1440 + t.hour * 60 + t.minute;
const deMinutes = (m: number): Heure => ({ day: Math.floor(m / 1440), hour: Math.floor((m % 1440) / 60), minute: m % 60 });
const memeManiere = (a: Pick<InfluenceRatee, "cible" | "demande" | "skill">, b: Pick<InfluenceRatee, "cible" | "demande" | "skill">) => a.cible === b.cible && a.demande === b.demande && a.skill === b.skill;

/** L'échec noté : la même demande, de la même manière (compétence), attend le délai des données ; les échus tombent ; 20 au plus. */
export function noterInfluenceRatee(ratees: readonly InfluenceRatee[], essai: Pick<InfluenceRatee, "cible" | "demande" | "skill">, maintenant: Heure): InfluenceRatee[] {
  const jusqua = deMinutes(enMinutes(maintenant) + ACTIONS_SRD.influencer.attenteApresEchecHeures * 60);
  const gardees = ratees.filter((r) => enMinutes(r.jusqua) > enMinutes(maintenant) && !memeManiere(r, essai));
  return [...gardees, { ...essai, jusqua }].slice(-20);
}

/** Un essai trop tôt : l'échec qui le bloque ; `null` : permis. */
export function influenceEnAttente(ratees: readonly InfluenceRatee[] | undefined, essai: Pick<InfluenceRatee, "cible" | "demande" | "skill">, maintenant: Heure): InfluenceRatee | null {
  return (ratees ?? []).find((r) => memeManiere(r, essai) && enMinutes(r.jusqua) > enMinutes(maintenant)) ?? null;
}

/**
 * V4-185 — à la table, l'échec d'une Influence se note sur le compte du tour
 * de qui a influencé (`turn_usage.once`) : la même créature, de la même
 * manière (compétence), ne se réessaie plus de tout le combat (un combat dure
 * bien moins que les 24 heures de la règle). La demande n'y est pas : à la
 * table, le MJ la dit de vive voix.
 */
export function cleDInfluenceRatee(cibleLigneId: string, skill: Skill): string {
  return `influence-ratee:${cibleLigneId}:${skill}`;
}
