import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { gestesDeFoiEnVue } from "@/src/core/psyche/gestesDeFoiEnVue";
import { commentOnTient, foiLueDe, memeFoi, quiLApprend, ressentiDe, retenirQuiSait, seuilDuSecret, type FoiEnVue } from "@/src/core/rules/foiEnVue";
import type { SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import type { LigneDeCoutume } from "@/src/i18n/coutumesFr";
import { direLAccueil, FOI_EN_VUE_FR, PHRASE_DE_FOI_EN_VUE, type GesteDeFoiEnVue } from "@/src/i18n/foiEnVueFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { foiDeLaPage } from "@/src/server/services/foiEnJeu";
import { lireLaFoiDeLaPage } from "@/src/server/services/foiDuPersonnage";
import { prisDansLOmbre } from "@/src/server/services/justice";
import type { QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { jetDeCompetenceDuServeur } from "@/src/server/services/voyage";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-80 (`specs/histoire-du-monde.md` §25.8) — la foi du personnage aux yeux des
 * autres, en solo. Les règles vivent dans `core/rules/foiEnVue.ts`, l'état dans
 * la scène. Rien hors du réglage `fois` vivant.
 *
 * Coût (docs/QUOTAS.md) : rien tant que personne ne sait et qu'aucun geste ne
 * parle de foi. Un geste : la page et les fois du monde. Un présent qui
 * l'apprend : un ressenti, une seule fois.
 */
const note = (texte: string): string => dire({ sorte: "note", texte });
/** Au plus tant de gens qui l'apprennent en un tour ; les autres au suivant. */
const APPRENNENT_MAX = 12;

function villeOuLaFoiCompte(scene: SceneState): { cityId: string; ville: SettlementBlockData } | null {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life?.settlement.history_present?.worship === 1 ? { cityId, ville: scene.life.settlement } : null;
}

export interface TourDeFoiEnVue extends QuiJoue {
  scene: SceneState;
  texte: string;
  fiche: Pick<CharacterActionContext, "entityId" | "worldId" | "sheet">;
}

export async function vivreLaFoiEnVue(supabase: TypedClient, p: TourDeFoiEnVue): Promise<{ scene: SceneState; faits: string[] }> {
  const pc = p.pcEntityId;
  let { scene } = p;
  const ici = villeOuLaFoiCompte(scene);
  const faits: string[] = [];
  if (scene.activeCombatId || !ici) return { scene, faits };
  const gestes = gestesDeFoiEnVue(p.texte);
  let f: FoiEnVue | undefined = scene.foiEnVue?.[pc];
  if (gestes.length === 0 && !f) return { scene, faits };

  if (gestes.some((g) => g !== "hide_sign")) {
    const lue = await foiDeLaPage(supabase, p.fiche);
    if (!lue) return { scene, faits: gestes.includes("tell_faith") || gestes.includes("wear_sign") ? [note(FOI_EN_VUE_FR.sansFoi)] : [] };
    // Une autre foi : personne ne lui connaît encore celle-là.
    if (!f || !memeFoi(f.of, lue.nom)) f = { of: lue.nom, creed: { facts: lue.faits, ways: [...lue.ways] }, sus: {}, villes: {} };
  }
  if (!f) return { scene, faits };

  const { cityId, ville } = ici;
  const presents = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== pc);
  const gens = presents.length + esquissesIci(scene).length;
  if (gestes.includes("wear_sign")) {
    f = { ...f, signe: true };
    faits.push(note(FOI_EN_VUE_FR.signe(p.pcName, f.of)));
  } else if (gestes.includes("hide_sign") && f.signe) {
    f = { of: f.of, creed: f.creed, sus: f.sus, villes: f.villes };
    faits.push(note(FOI_EN_VUE_FR.cache(p.pcName)));
  }
  let riteVu = gestes.includes("rite") && gens > 0;
  if (gestes.includes("pray_in_secret") && gens > 0) {
    riteVu = jetDeCompetenceDuServeur(p.fiche.sheet.skills)("stealth", "normal") < seuilDuSecret(gens);
    faits.push(note(riteVu ? FOI_EN_VUE_FR.surpris(p.pcName) : FOI_EN_VUE_FR.secret(p.pcName)));
  }

  const jour = scene.time.day;
  const loi = loiDeLaVille(ville, scene.life ? regimeDeLaVie(scene.life) : null);
  const accueil = commentOnTient(ville, loi, { nom: f.of, ...foiLueDe(f) });
  const vu = gens > 0 && (riteVu || f.signe === true || gestes.includes("tell_faith"));
  const appris = quiLApprend({ foi: f, cityId, presents, vu, jour, graine: ville.seed }).slice(0, APPRENNENT_MAX);
  const connueIci = f.villes[cityId] !== undefined;
  if (vu && !connueIci) faits.push(note(FOI_EN_VUE_FR.su(p.pcName, f.of, direLAccueil(accueil))));

  const ressentis = new Map(appris.map(({ id }) => [id, ressentiDe({ graine: scene.life?.workers.find((w) => w.entityId === id)?.seed ?? null, ville, foi: f!.of, accueil: accueil.accueil })]));
  // La foi d'un présent qui se cache ne se trahit pas : on ne dit que la froideur.
  const parLeBruit = appris.filter((a) => a.par === "bruit" && ressentis.get(a.id)!.delta < 0).map((a) => a.id);
  const noms = parLeBruit.length > 0 ? await listEntitiesByIds(supabase, parLeBruit) : [];
  faits.push(...noms.slice(0, 2).map((n) => note(FOI_EN_VUE_FR.rumeur(n.name, p.pcName))));
  for (const [id, { delta }] of ressentis) {
    if (delta === 0) continue;
    const r = await addAttitudeEvent(supabase, { sourceEntityId: id, targetEntityId: pc, summary: `A appris quelle foi suit ${p.pcName} : ${f.of}.`, deltas: { friendship_hostility: delta, trust_distrust: delta }, occurredAtIngame: null, origin: "system", sessionEventId: p.sessionEventId });
    if (!r.ok) console.error("Foi du personnage non ressentie", id, r.reason);
  }

  // Qui le voit encore une fois ne fait pas grandir le bruit ; un rite ou une parole, si.
  const nouveaux = appris.filter((a) => a.par === "vu").length;
  const temoins = !vu ? 0 : connueIci && gestes.length === 0 ? nouveaux : Math.max(nouveaux, gens);
  f = retenirQuiSait(f, { cityId, jour, appris: appris.map((a) => a.id), temoins });
  scene = { ...scene, foiEnVue: { ...(scene.foiEnVue ?? {}), [pc]: f } };

  // Le rite d'une foi que la loi pourchasse est un délit comme un autre, et la garde le juge comme tel.
  if (riteVu && accueil.accueil === "hunted") {
    const pris = await prisDansLOmbre(supabase, { ...p, scene, delit: "sacrilege", grave: false });
    scene = pris.scene;
    if (pris.poursuivi) faits.push(note(FOI_EN_VUE_FR.garde(p.pcName)));
  }
  return { scene, faits };
}

/** La ligne « Ta foi » du volet : son signe, et si on la connaît ici. Jamais qui la connaît, ni ce qu'on en pense avant qu'on le lui ait montré. */
export async function lireTaFoiEnVue(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeCoutume[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = scene && villeOuLaFoiCompte(scene);
  if (!scene || !ici) return [];
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const nom = (await lireLaFoiDeLaPage(supabase, qui.entityId)).slice(0, 300);
  if (!nom) return [];
  const garde = scene.foiEnVue?.[qui.entityId];
  const f = garde && memeFoi(garde.of, nom) ? garde : undefined;
  const su = f?.villes[ici.cityId] !== undefined;
  const gestes: GesteDeFoiEnVue[] = [f?.signe ? "hide_sign" : "wear_sign", "tell_faith", "pray_in_secret"];
  const accueil = su ? direLAccueil(commentOnTient(ici.ville, loiDeLaVille(ici.ville, scene.life ? regimeDeLaVie(scene.life) : null), { nom: f!.of, ...foiLueDe(f!) })) : null;
  return [{ texte: `${FOI_EN_VUE_FR.carte(nom, { signe: f?.signe === true, su })}${accueil ? ` ${accueil[0]!.toUpperCase()}${accueil.slice(1)}.` : ""}`, gestes: gestes.map((cle) => ({ cle, phrase: PHRASE_DE_FOI_EN_VUE[cle] })) }];
}
