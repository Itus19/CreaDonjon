/**
 * V4-95 (esquisse A) — les porteurs du Bouclier d'attraction des projectiles maudit dans le combat en cours (tous pour le MJ, son personnage pour une joueuse), pour la
 * pastille de l'outil de dés. Une lecture à l'ouverture d'une attaque, gardée 30 secondes par combat : ouvrir
 * plusieurs attaques d'affilée ne relit pas. Une erreur de lecture rend une liste vide (la pastille manque, le
 * serveur avertit encore le MJ au résultat du tir) et se dit en console.
 */
export interface PorteurDuBouclierUi {
  id: string;
  label: string;
}

const GARDE_MS = 30_000;
const cache = new Map<string, { quand: number; porteurs: Promise<PorteurDuBouclierUi[]> }>();

export function porteursDuBouclierDuCombat(campaignId: string, combatId: string): Promise<PorteurDuBouclierUi[]> {
  const deja = cache.get(combatId);
  if (deja && Date.now() - deja.quand < GARDE_MS) return deja.porteurs;
  const porteurs = fetch(`/api/campaigns/${campaignId}/combats/active/boucliers-maudits`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`boucliers-maudits : ${res.status}`);
      const corps = (await res.json()) as { porteurs?: unknown };
      return Array.isArray(corps.porteurs)
        ? corps.porteurs.flatMap((x: unknown) => {
            const o = x as { id?: unknown; label?: unknown };
            return typeof o.id === "string" && typeof o.label === "string" ? [{ id: o.id, label: o.label }] : [];
          })
        : [];
    })
    .catch((err: unknown) => {
      console.error("Porteurs du bouclier maudit illisibles", err);
      cache.delete(combatId);
      return [];
    });
  cache.set(combatId, { quand: Date.now(), porteurs });
  return porteurs;
}
