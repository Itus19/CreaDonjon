import { ciblesDeLaSuite, proposalsAfterSpell, type CastSpellInfo, type CreatureAPortee } from "@/src/core/rules/afterSpell";
import type { ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { activerRegle } from "@/lib/ui/activationApi";
import { sortieSansDes, type SuiteDeJet } from "@/lib/ui/outilDes";

/**
 * V3.1-205 (solution A) — après « Lancer » un sort, le résultat de l'outil de
 * dés propose l'utilisation que ce sort déclenche (Magie envoûtante : « aussitôt
 * après avoir lancé un sort d'Enchantement ou d'Illusion par un emplacement »).
 * « Utiliser » passe par la route d'activation, comme au clic : le serveur
 * vérifie et dépense ; « Passer » ne fait rien. La première proposition seule :
 * la bande n'a qu'un geste. V4-197 (Foulée des fées) : plusieurs suites se
 * choisissent en pastilles, la première cochée d'avance.
 */
export function suiteApresSort(p: {
  features: readonly { key: string; label: string; activation?: ActivationBlockData }[];
  sort: CastSpellInfo;
  entityId: string;
  campaignId: string | null;
  textes: { libelle: (action: string, aptitude: string) => string; passer: string; passe: string; utilisee: string; erreur: string; moi?: string };
  /**
   * V4-197 (Coupe de vie, esquisse A) : en combat, les créatures du combat, la ligne de la lanceuse et la cible du sort.
   * Une suite qui vise une créature les propose en pastilles sous la bande, la cible du sort cochée d'avance.
   */
  cibles?: { creatures: readonly CreatureAPortee[]; acteurId: string | null; parDefaut: string | null };
  apres: () => void;
}): SuiteDeJet | undefined {
  if (p.campaignId === null) return undefined;
  const propositions = proposalsAfterSpell(p.features, p.sort);
  const proposition = propositions[0];
  if (!proposition) return undefined;
  const campaignId = p.campaignId;
  // V4-197 (Foulée des fées) : plusieurs suites, choisies en pastilles ; les cibles suivent la première qui vise une créature.
  const visante = propositions.find((x) => x.cible) ?? null;
  const visee = visante?.cible && p.cibles ? { ...visante.cible, ...p.cibles } : null;
  const choix = visee ? ciblesDeLaSuite(visee.creatures, visee.acteurId, visee.porteeM).map((c) => ({ id: c.id, libelle: c.id === visee.acteurId ? (p.textes.moi ?? c.label) : c.label })) : [];
  const parDefaut = visee && choix.some((c) => c.id === visee.parDefaut) ? visee.parDefaut : (choix[0]?.id ?? null);
  const options = propositions.length > 1 ? propositions.map((x, i) => ({ id: String(i), libelle: x.label, bouton: p.textes.libelle(x.label, x.featureLabel), vise: x.cible !== undefined })) : null;
  // La lanceuse visée : rien à transmettre quand l'activation se vise elle-même faute de cible.
  const ciblesDuServeur = (x: typeof proposition, cible: string | undefined) => (!visee || !cible || !x.cible ? [] : cible === visee.acteurId && x.cible.soiFauteDeCible ? [] : [cible]);
  const featureLabel = proposition.featureLabel;
  return {
    libelle: p.textes.libelle(proposition.label, proposition.featureLabel),
    ...(choix.length > 1 ? { cibles: { choix, parDefaut } } : {}),
    ...(options ? { options: { choix: options, parDefaut: "0" } } : {}),
    lancer: async (c) => {
      const choisie = propositions[Number(c?.option ?? "0")] ?? proposition;
      const r = await activerRegle(
        p.entityId,
        { campaignId, ruleKey: choisie.ruleKey, activationId: choisie.activationId, variantId: null, targetParticipantIds: ciblesDuServeur(choisie, c?.cible ?? parDefaut ?? undefined), ...(p.sort.slotLevel > 0 ? { apresUnSort: { niveau: p.sort.slotLevel } } : {}) },
        p.textes.erreur
      );
      p.apres();
      return sortieSansDes(choisie.featureLabel, r.changes.length > 0 ? r.changes.join(" ; ") : p.textes.utilisee);
    },
    refus: { libelle: p.textes.passer, sortie: sortieSansDes(featureLabel, p.textes.passe) },
  };
}
