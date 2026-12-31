import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { gageDuJour } from "@/src/core/economie/services";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { canCastSpell } from "@/src/core/rules/castableSpells";
import { AMES_D_UN_INTERPRETE, comprisIci, joursDeLaLangue, langueEntreSoi, languesAChoisir, languesConnues, languesDeDepart, languesDIciAApprendre, languesTenues, langueNommee, paroleDesLangues, villeDite } from "@/src/core/rules/langues";
import type { LanguesDuPersonnage } from "@/src/core/rules/languesEtat";
import type { SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { rangDeCran } from "@/src/core/worldgen/coutumes";
import { coutumesVivantes } from "@/src/core/worldgen/coutumesEnVille";
import { jugementDeLaPratique } from "@/src/core/worldgen/jugementDesCoutumes";
import { comprend, parlersDIci } from "@/src/core/worldgen/parlers";
import { phraseDeLaCoutume } from "@/src/i18n/coutumesFr";
import { LANGUES_FR, lignesDesLangues, type LigneDeLangue } from "@/src/i18n/languesFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { bouger, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Fiche = Pick<CharacterActionContext, "sheet" | "spellcastingData" | "languages" | "speciesKey">;
type Suite = { scene: SceneState; faits: string[]; repondu: boolean };

/**
 * V4-375 (`specs/societes.md` §1.10) — les langues en jeu, côté serveur. Les
 * règles vivent dans `rules/langues.ts`, l'état dans la scène : « Annuler ce
 * tour » le remet. Rien n'arrive dans un monde où tout le monde se comprend.
 *
 * Coût (docs/QUOTAS.md) : aucune lecture ; la bourse quand il engage un interprète.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });

/** Ses langues, avec ce que sa fiche en dit aujourd'hui. */
function selonLaFiche(l: LanguesDuPersonnage, fiche: Fiche): LanguesDuPersonnage {
  const lance = (sort: string) => canCastSpell(fiche.spellcastingData?.known, fiche.sheet.grantedSpells, sort);
  const sort = lance("tongues") ? ("speaks" as const) : lance("comprehend-languages") ? ("understands" as const) : undefined;
  const { sort: _avant, ...reste } = l;
  void _avant;
  return { ...reste, regles: (fiche.languages ?? []).filter((x) => x !== "common").slice(0, 20), ...(sort ? { sort } : {}) };
}

export async function vivreSesLangues(supabase: TypedClient, p: QuiJoue & { scene: SceneState; fiche: Fiche; texte: string }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const cityId = villeDeLaScene(scene);
  const ville = scene.life?.settlement;
  const page = ville?.history_present?.languages;
  if (!cityId || !ville || !page || scene.activeCombatId) return { scene, faits: [], repondu: false };
  // Le réglage a changé en cours de partie : ses langues repartent de celui-ci.
  const connu = languesTenues(scene.langues?.[pc], page);
  const depart = connu ?? languesDeDepart(ville, p.fiche.speciesKey ?? null);
  if (!depart) return { scene, faits: [], repondu: false };
  const avec = (l: LanguesDuPersonnage): SceneState => ({ ...scene, langues: { ...(scene.langues ?? {}), [pc]: l } });
  let l = selonLaFiche(depart, p.fiche);
  const faits: string[] = [];
  if (!connu) faits.push(note(LANGUES_FR.depart(page.rules ? (languesConnues(avec(l), pc) ?? []) : [l.origine, ...(l.commerce && l.commerce.key !== l.origine.key ? [l.commerce] : [])])));

  // À l'arrivée, on dit une fois ce qu'on parle ici, et ce que la ville pense d'une langue d'ailleurs.
  if (!l.dites.includes(cityId)) {
    const compris = comprisIci(avec(l), pc);
    if (compris !== null && compris !== "fluent") {
      const cran = coutumesVivantes(ville) ? jugementDeLaPratique("foreign_tongue", ville) : null;
      faits.push(note(LANGUES_FR.ici(page.people, compris)), ...(cran && rangDeCran(cran) >= rangDeCran("frowned") ? [note(LANGUES_FR.usage(phraseDeLaCoutume({ pratique: "foreign_tongue", cran })))] : []));
    }
    const entreSoi = compris === "fluent" ? langueEntreSoi(avec(l), pc) : null;
    if (entreSoi) faits.push(note(entreSoi.parlee ? LANGUES_FR.entreSoiParlee(entreSoi.langue) : LANGUES_FR.entreSoi(entreSoi.langue)));
    l = villeDite(l, cityId);
  }

  const parole = paroleDesLangues(p.texte);
  if (parole) {
    const r = parole.quoi === "interprete" ? await engagerUnInterprete(supabase, p, { l, cityId, avec, jours: parole.jours }) : reconnaitre(l, avec(l), pc, parole.nom);
    l = r.l;
    faits.push(note(r.texte));
  }
  return { scene: JSON.stringify(l) === JSON.stringify(connu) ? scene : avec(l), faits, repondu: parole !== null };
}

type Reponse = { l: LanguesDuPersonnage; texte: string };

async function engagerUnInterprete(supabase: TypedClient, p: QuiJoue & { scene: SceneState }, x: { l: LanguesDuPersonnage; cityId: string; avec: (l: LanguesDuPersonnage) => SceneState; jours: number }): Promise<Reponse> {
  const { l, cityId } = x;
  if (comprisIci(x.avec(l), p.pcEntityId) === "fluent") return { l, texte: LANGUES_FR.interpreteInutile };
  if (p.scene.life!.settlement.population < AMES_D_UN_INTERPRETE) return { l, texte: LANGUES_FR.interpreteAbsent };
  const cp = gageDuJour(servicesDeLaScene(p.scene), true) * x.jours;
  if (!(await bouger(supabase, p, -cp))) return { l, texte: LANGUES_FR.bourse(cp) };
  const jour = p.scene.time.day;
  const depuis = l.interprete?.cityId === cityId && l.interprete.jusqua >= jour ? l.interprete.jusqua + 1 : jour;
  return { l: { ...l, interprete: { cityId, jusqua: depuis + x.jours - 1 } }, texte: LANGUES_FR.interprete(x.jours, cp) };
}

/** Il dit parler une langue d'ici de longue date : une par langue de règles libre de sa fiche. */
function reconnaitre(l: LanguesDuPersonnage, scene: SceneState, pc: string, nom: string): Reponse {
  const page = scene.life!.settlement.history_present!.languages!;
  const langue = langueNommee(parlersDIci(page), nom);
  if (!langue) return { l, texte: LANGUES_FR.inconnue };
  if (comprend(langue, languesConnues(scene, pc) ?? []) === "fluent") return { l, texte: LANGUES_FR.dejaParlee(langue) };
  if (languesAChoisir(l, page) === 0) return { l, texte: LANGUES_FR.plusDeLangue };
  return { l: { ...l, choisies: [...l.choisies, langue] }, texte: LANGUES_FR.connait(langue) };
}

/** La carte « Tes langues » ; vide là où tout le monde se comprend. Coût : la scène, un nom de page ; lue à l'ouverture du volet. */
export async function lireTesLangues(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeLangue[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const pc = qui.entityId;
  const cityId = scene && villeDeLaScene(scene);
  const page = scene?.life?.settlement.history_present?.languages;
  const compris = comprisIci(scene, pc);
  const l = scene && page ? languesTenues(scene.langues?.[pc], page) : null;
  if (!scene || !cityId || !page || !compris || !l) return [];
  const loue = l.interprete?.cityId === cityId && l.interprete.jusqua >= scene.time.day ? l.interprete.jusqua - scene.time.day : null;
  const offert = compris !== "fluent" && scene.life!.settlement.population >= AMES_D_UN_INTERPRETE;
  return lignesDesLangues({
    connues: languesConnues(scene, pc) ?? [],
    aChoisir: languesAChoisir(l, page),
    ici: {
      nom: (await listEntitiesByIds(supabase, [cityId]))[0]?.name ?? "Ici",
      langue: page.people,
      compris,
      entreSoi: langueEntreSoi(scene, pc),
      inconnues: languesDIciAApprendre(scene, pc).map((langue) => ({ langue, jours: joursDeLaLangue(scene, pc, langue) })),
      interprete: loue !== null ? { jours: loue } : offert ? { cp: gageDuJour(servicesDeLaScene(scene), true) } : null,
      libre: scene.etudes?.[pc]?.lecon === undefined,
    },
  });
}
