import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { competencesDeLAtelier, composerDApresLaPhrase, paroleDeRecherche } from "@/src/core/rules/atelierDeMagie";
import { POUVOIR_FR } from "@/src/i18n/atelierMagieFr";
import { RECETTES_FR, refusDeDecouverteFr } from "@/src/i18n/recettesFr";
import { getOrInitializeRuntimeState, type CharacterActionContext } from "@/src/server/services/characterActions";
import type { TourDeFabrication } from "@/src/server/services/fabrication";
import { decouvrirUnSort } from "@/src/server/services/recettes";
import { dire } from "@/src/server/services/recueilDesFaits";

type TypedClient = SupabaseClient<Database>;
const note = (texte: string): string => dire({ sorte: "note", texte });

/**
 * V5-33 — « je compose un sort pour voir à travers sa cape », dans le fil du
 * solo : le même lexique que l'atelier propose la composition, et le même
 * service la tente. `null` : la phrase n'en parle pas, ou la magie vient des
 * règles. Coût (docs/QUOTAS.md) : rien sinon ; l'état, puis une découverte.
 */
export async function tourDeRecherche(supabase: TypedClient, p: { ctx: CharacterActionContext; texte: string; campaignId: string; callerId: string }): Promise<TourDeFabrication | null> {
  const c = p.ctx.competences;
  const parole = c?.magie ? paroleDeRecherche(p.texte) : null;
  if (!c || !parole) return null;
  const { state } = await getOrInitializeRuntimeState(supabase, p.ctx, { persist: false });
  const composition = composerDApresLaPhrase(competencesDeLAtelier(c.catalogue, c.lecteur.propres, state.practice?.mixes ?? []), parole.voulu);
  if (!composition) return { minutes: null, jours: 0, faits: [note(RECETTES_FR.pasCompris)] };
  const element = c.catalogue.find((x) => x.key === composition.elements[0])?.name ?? "";
  const r = await decouvrirUnSort(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, callerId: p.callerId, locale: "fr", composition, nom: parole.nom ?? RECETTES_FR.nomParDefaut(POUVOIR_FR[composition.pouvoir], element) });
  if (!r.ok) return { minutes: null, jours: 0, faits: [note(refusDeDecouverteFr(r.refus))] };
  return { minutes: r.minutes, jours: 0, faits: [...r.faits, RECETTES_FR.temps(r.minutes / 60)].map(note) };
}
