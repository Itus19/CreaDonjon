/**
 * Appels réseau de la préparation des sorts du grimoire (V3.2-219), sortis du
 * composant : aucun effet de montage ici (cliquet du câblage, docs/CABLAGE.md §6).
 */

export interface CorpsPreparation {
  campaignId: string | null;
  /** La liste complète des sorts du grimoire préparés (jamais un delta). */
  prepared: string[];
  /** Un sort mineur remplacé par un autre de la liste du magicien, une fois par repos long. */
  cantripSwap: { from: string; to: string } | null;
}

/** Envoie la préparation. Rend le message d'erreur du serveur (chaîne vide s'il n'en donne pas), ou `null` si tout va bien. */
export async function preparerSorts(entityId: string, corps: CorpsPreparation): Promise<string | null> {
  const res = await fetch(`/api/entities/${entityId}/actions/prepare-spells`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  if (res.ok) return null;
  const err = (await res.json().catch(() => null)) as { error?: unknown } | null;
  return typeof err?.error === "string" ? err.error : "";
}

/** Relit le bloc `spellcasting` de l'entité (la route a changé sa donnée et sa version). `null` : bloc absent. */
export async function relireBlocIncantation(entityId: string): Promise<{ id: string; data: unknown; version: number } | null> {
  const res = await fetch(`/api/entities/${entityId}/blocks`);
  if (!res.ok) throw new Error(`blocs : ${res.status}`);
  const blocs = (await res.json()) as { id: string; blockType: string; data: unknown; version: number }[];
  const bloc = blocs.find((b) => b.blockType === "spellcasting");
  return bloc ? { id: bloc.id, data: bloc.data, version: bloc.version } : null;
}
