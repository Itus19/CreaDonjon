import type { PastilleDeJet } from "@/lib/ui/outilDes";

/**
 * V4-138 — la part pure des trois écrans du Pacte de la chaîne et du grimoire :
 * le familier qui attaque (esquisse 1A), la page des noms (2A) et la Perception
 * transférée (3A). Aucun réseau, aucun libellé : l'appelant traduit.
 */

// ---- le familier piloté ------------------------------------------------------------

/** Ce que la route de la créature pilotée dit d'un familier (`FamilierDuPacte`, côté serveur). */
export interface FamilierDuPacte {
  maitre: string;
  pacte: boolean;
  engagement: boolean;
  /** V4-197 : le compagnon primitif d'un rôdeur (ses ordres se paient pareil, sans Réaction) ; `force` : ses dégâts de force au choix. */
  compagnon?: { force: boolean; /** V4-197 (Coordination facilitée) : l'action commune qu'elle prend par son action Bonus, et la ligne de son maître (Aider). */ commune?: { maitreId: string } };
}

export type PaiementFamilier = "attaque" | "bonus";
export type TypeFamilier = "radiant" | "necrotic" | "force";

/** Les choix d'une attaque du familier : `type` à `null` garde les dégâts d'origine. */
export interface ChoixFamilier {
  paiement: PaiementFamilier;
  type: TypeFamilier | null;
}

/** Le choix par défaut : céder une attaque du maître, dégâts d'origine. */
export const CHOIX_FAMILIER_PAR_DEFAUT: ChoixFamilier = { paiement: "attaque", type: null };

/** Un familier sans le Pacte de la chaîne n'attaque pas : ses attaques sont grisées. */
export function familierPeutAttaquer(familier: FamilierDuPacte | undefined): boolean {
  return familier === undefined || familier.pacte;
}

/** Les paiements proposés : l'action Bonus du maître seulement avec l'Engagement du maître des chaînes. */
export function paiementsProposes(familier: FamilierDuPacte): PaiementFamilier[] {
  return familier.engagement ? ["attaque", "bonus"] : ["attaque"];
}

/** Les types proposés : `null` (d'origine) toujours, radiants et nécrotiques avec l'Engagement. */
export function typesProposes(familier: FamilierDuPacte): (TypeFamilier | null)[] {
  if (familier.compagnon) return familier.compagnon.force ? [null, "force"] : [null];
  return familier.engagement ? [null, "radiant", "necrotic"] : [null];
}

/** Un choix gardé n'est valable que s'il reste proposé (l'Engagement a pu disparaître entre deux lectures). */
export function choixValide(familier: FamilierDuPacte, choix: ChoixFamilier): ChoixFamilier {
  return {
    paiement: paiementsProposes(familier).includes(choix.paiement) ? choix.paiement : "attaque",
    type: typesProposes(familier).includes(choix.type) ? choix.type : null,
  };
}

/** L'action envoyée au serveur : sans familier, l'action de monstre reste telle quelle ; sinon `familier` s'y ajoute (rien pour « dégâts d'origine »). */
export function actionDeMonstre(nom: string, familier: FamilierDuPacte | undefined, choix: ChoixFamilier) {
  if (!familier || !familier.pacte) return { kind: "monster_action" as const, name: nom };
  const c = choixValide(familier, choix);
  return { kind: "monster_action" as const, name: nom, familier: { paiement: c.paiement, ...(c.type ? { type: c.type } : {}) } };
}

// ---- la page des noms --------------------------------------------------------------

export interface NomInscrit {
  id: string;
  name: string;
}

export interface EtatPageDesNoms {
  noms: NomInscrit[];
  places: number;
  disponible: boolean;
  candidats: NomInscrit[];
}

/** Reste-t-il une place, et la liste des candidats est-elle non vide ? */
export function peutInscrire(etat: EtatPageDesNoms): boolean {
  return etat.noms.length < etat.places && etat.candidats.some((c) => !etat.noms.some((n) => n.id === c.id));
}

/** Les candidats qui ne sont pas déjà inscrits. */
export function candidatsLibres(etat: EtatPageDesNoms): NomInscrit[] {
  return etat.candidats.filter((c) => !etat.noms.some((n) => n.id === c.id));
}

// ---- la Perception transférée ------------------------------------------------------

export interface LienDePerception {
  participantId: string;
  label: string;
}

/** La clé qui commande la relecture du lien : le round et le tour ; sans changement, rien ne se relit. */
export function cleDeRelecture(round: number | null, turnIndex: number | null): string {
  return `${round ?? "-"}:${turnIndex ?? "-"}`;
}

export const PREFIXE_DEPUIS = "depuis:";
export const PASTILLE_DEPUIS_MOI = "depuis:moi";

/** La rangée « Depuis : {personnage} / {lié} » de l'outil de dés ; vide sans lien. Une seule pastille cochée à la fois (même groupe). */
export function pastillesDepuis(lien: LienDePerception | null, nomPersonnage: string, titre: string): PastilleDeJet[] {
  if (!lien) return [];
  return [
    { id: PASTILLE_DEPUIS_MOI, libelle: nomPersonnage, groupe: "depuis", titreGroupe: titre },
    { id: `${PREFIXE_DEPUIS}${lien.participantId}`, libelle: lien.label, groupe: "depuis" },
  ];
}

/** La ligne choisie parmi les pastilles cochées ; `undefined` : le sort part du personnage. */
export function depuisCoche(cochees: readonly string[] | undefined): string | undefined {
  const c = cochees?.find((id) => id.startsWith(PREFIXE_DEPUIS) && id !== PASTILLE_DEPUIS_MOI);
  return c ? c.slice(PREFIXE_DEPUIS.length) : undefined;
}

/** Le bandeau de l'écran de combat ; `null` sans lien. */
export function texteBandeauPerception(lien: LienDePerception | null, modele: (label: string) => string): string | null {
  return lien ? modele(lien.label) : null;
}

/** La fiche porte-t-elle cette manifestation occulte ? Les choix la rangent sous `warlock-eldritch-invocations.i<n>`. */
export function aLaManifestation(choix: Readonly<Record<string, unknown>> | undefined, cle: string): boolean {
  if (!choix) return false;
  return Object.entries(choix).some(([k, v]) => k.startsWith("warlock-eldritch-invocations.") && Array.isArray(v) && v.includes(cle));
}
