import type { ChoixModele, FournisseurPourChoix } from "./providerChoice";

/**
 * V3.2-261 (ADR 0143 §4) — quel modèle encode le wiki pour la recherche.
 *
 * Un modèle de récit ne sait pas encoder, et l'inverse. Plutôt qu'un second
 * choix à l'écran (qui demande ses esquisses), le modèle d'embedding se
 * reconnaît à son nom dans la liste des modèles déjà déclarés : `bge-m3`,
 * `text-embedding-3-small`, `mistral-embed`, `multilingual-e5-large`… Le
 * fournisseur du couple qui sert au récit passe en premier, puis les autres
 * dans l'ordre de la liste. Aucun : pas de recherche sémantique, la recherche
 * plein texte prend le relais.
 */
const NOM_DE_MODELE_D_EMBEDDING = /(embed|bge|(^|[^a-z])e5([^a-z]|$)|gte|minilm)/i;

export function estModeleEmbedding(model: string): boolean {
  return NOM_DE_MODELE_D_EMBEDDING.test(model);
}

export function choixEmbedding(fournisseurs: readonly FournisseurPourChoix[], choixRecit: ChoixModele | null): ChoixModele | null {
  const ordre = [
    ...fournisseurs.filter((f) => f.id === choixRecit?.providerId),
    ...fournisseurs.filter((f) => f.id !== choixRecit?.providerId),
  ];
  for (const f of ordre) {
    const model = f.models.find(estModeleEmbedding);
    if (model) return { providerId: f.id, model };
  }
  return null;
}
