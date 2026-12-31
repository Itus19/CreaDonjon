import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ecartsDe, niveauIci, sallesVisitees } from "@/src/core/rules/donjonsEtat";
import { lbToKg } from "@/src/core/rules/encumbrance";
import { enMinutesDuMonde } from "@/src/core/rules/mortsAnimes";
import type { SceneState } from "@/src/core/rules/scene";
import { sorteDeVivre } from "@/src/core/rules/survival";
import { avecLesEcarts, niveauDe, type Niveau } from "@/src/core/worldgen/history/donjons/niveau";
import { regletteDe } from "@/src/core/worldgen/history/donjons/reglette";
import { piecesDuNiveau } from "@/src/i18n/donjonsFr";
import { gestesDuNiveau, regletteEnMots, usureEnMots, type VueDuDonjon } from "@/src/i18n/vueDuDonjonFr";
import { ouvrirLeNiveau, quiDescend, salleIci, visiteesDe, vueDIci } from "@/src/server/services/donjon";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-359 — ce que l'onglet Plan dit d'un lieu profond. Hors d'un tel lieu,
 * `null` sans aucune lecture. Dedans, une ouverture du plan relit la carte, les
 * menaces, les fiches et le bloc « Donjon », comme un pas (docs/QUOTAS.md).
 *
 * Règle absolue 5 : le niveau entier reste ici ; n'en sortent que les mots de
 * `vueDuDonjonFr.ts` et de `vueDeLEnigme`.
 */
export async function lireLeDonjon(supabase: SupabaseClient<Database>, p: { campaignId: string; userId: string; pcId: string; scene: SceneState; fiche: CharacterActionContext }): Promise<VueDuDonjon | null> {
  const { scene, fiche } = p;
  const ici = niveauIci(scene);
  if (!ici) return null;
  const qui = quiDescend({ campaignId: p.campaignId, callerId: p.userId, entityId: p.pcId, locale: "fr" }, fiche, scene);
  const o = await ouvrirLeNiveau(supabase, qui, scene, ici);
  if (!o) return null;

  const sources = { world: o.carte.map.world, resume: o.resume };
  const tires = new Map<number, Niveau | null>();
  const niveauAu = (rang: number): Niveau | null => {
    if (!tires.has(rang)) tires.set(rang, niveauDe(o.lieu, rang, sources));
    return tires.get(rang)!;
  };
  const nomsAu = (rang: number): string[] => piecesDuNiveau(avecLesEcarts(niveauAu(rang)!, ecartsDe(scene.donjons, ici.lieuId, rang))).map((r) => r.name);
  const duMj = ici.written === true;
  const salle = salleIci(o, scene);
  const items = fiche.inventoryData?.items ?? [];
  const enigme = !duMj && salle !== null && o.vivant.enigme?.salle === o.vivant.niveau.salles[salle]!.id ? vueDIci(qui, o, scene, items) : null;
  const { salle: _salle, ...montree } = enigme ?? { salle: "" };
  void _salle;
  const repos = scene.lastLongRestEnd?.[p.pcId];
  const { encumbrance, light } = fiche.sheet;
  return {
    lieu: o.lieu.name,
    niveaux: regletteEnMots(regletteDe({ visites: scene.donjons?.[ici.lieuId] ?? {}, ici: ici.rang, niveauAu, escalierDuMj: duMj && !o.vivant.niveau.fond }), nomsAu),
    gestes: scene.activeCombatId ? [] : gestesDuNiveau({ niveau: o.vivant.niveau, ici: salle, visitees: visiteesDe(o, scene), noms: o.salles.map((s) => s.name), duMj }),
    usure: usureEnMots({
      effets: fiche.activeEffects.filter((e) => e.bearer === p.pcId),
      eclaire: light !== null,
      rations: items.reduce((n, i) => n + (sorteDeVivre("label" in i ? i.label : i.ref.kind === "rule" ? i.ref.key : "") === "ration" ? i.qty : 0), 0),
      debout: repos ? Math.max(0, Math.floor((enMinutesDuMonde(scene.time) - enMinutesDuMonde(repos)) / 60)) : null,
      sac: { porteKg: lbToKg(encumbrance.carried), maxKg: lbToKg(encumbrance.capacity) },
    }),
    enigme: enigme ? (montree as Omit<typeof enigme, "salle">) : null,
  };
}
