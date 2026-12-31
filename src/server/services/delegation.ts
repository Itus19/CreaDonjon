import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CompteDeSaison, Talent } from "@/src/core/fonctions/comptes";
import { ddDesLivres, delegueDe, JOURS_DU_SECOND_REGARD, paroleDeDelegation, RETROUVE, saisonsConfiees } from "@/src/core/fonctions/deleguer";
import { candidat, employeNomme, refusDEmploi, vieDEmploye } from "@/src/core/fonctions/employer";
import { cranDe, type Delegue, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { rangDeSaison } from "@/src/core/fonctions/registre";
import { villeDesFonctions } from "@/src/core/fonctions/ville";
import { gageDuJour } from "@/src/core/economie/services";
import { normaliser } from "@/src/core/nature/lexique";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import type { Skill } from "@/src/core/rules/abilities";
import { saisonDeLaSimulation, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { WorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { conditionDe, graineDeLaCondition, psycheDeLaFiche } from "@/src/core/worldgen/condition";
import type { ViesSuivies } from "@/src/core/worldgen/filDeVieEtat";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { refusDeLaLoi } from "@/src/i18n/biensFr";
import { DELEGATION_FR, phraseDeDelegation, phraseDesComptesRendus, texteConfie, texteSeul, texteUsurpe, type CleDeDelegation, type LigneDeDelegation } from "@/src/i18n/delegationFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loiDuLieu, nomDIci, presentNomme } from "@/src/server/services/biens";
import { amitiesDe } from "@/src/server/services/emploi";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-297 (`specs/societes.md` §12.8) — confier une fonction, côté serveur. Les
 * règles sont dans `core/fonctions/deleguer.ts`, l'état dans le registre de la
 * scène : « Annuler ce tour » le remet. Ce que la personne prend y est gardé et
 * n'en sort que par un geste qui le découvre (règle 5).
 *
 * Coût (docs/QUOTAS.md) : une phrase qui ne confie, ne reprend ni ne vérifie
 * rien ne lit rien. Sinon le calendrier ; pour une personne nommée, ses fiches
 * et son attitude ; la bourse quand on paie. À la saison, rien de plus que les
 * attitudes, si la personne a une page.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement } : null;
};

// ——— Les saisons ——————————————————————————————————————————————————————————————————

export interface SaisonsVecues {
  tenue: FonctionTenue | null;
  bourseCp: number;
  faits: string[];
  comptes: CompteDeSaison[];
}

/**
 * Les saisons d'une fonction confiée : sa propre règle la fait tourner comme si
 * quelqu'un était là, puis la personne rend ses comptes. `vivre` rejoue la
 * fonction jusqu'à une saison ; morte, partie ou en prison, elle ne gère rien.
 */
export function parSonDelegue(
  t: FonctionTenue,
  p: { saison: number; bourseCp: number; ville: SettlementBlockData; vies: ViesSuivies | undefined; amities: ReadonlyMap<string, number> },
  vivre: (jusqua: number, gere: Talent | undefined) => SaisonsVecues,
): SaisonsVecues {
  const d = t.delegue;
  if (!d) return vivre(p.saison, undefined);
  const vie = d.id === undefined ? undefined : p.vies?.gens.find((v) => v.id === d.id);
  const partie = vieDEmploye(vie);
  if (partie && partie !== "illness") {
    const r = vivre(p.saison, undefined);
    return { ...r, tenue: r.tenue && sansDelegue(r.tenue), faits: [...r.faits, DELEGATION_FR.partie(d, partie)] };
  }
  const gerer = (jusqua: number) => {
    const r = vivre(jusqua, d.talent);
    return { r, s: saisonsConfiees(d, r.comptes, { page: p.ville, graine: p.ville.seed, premiere: t.aCompter, amitie: (d.id && p.amities.get(d.id)) || 0, vie }) };
  };
  let { r, s } = gerer(p.saison);
  const usurpeeEn = s.usurpeeEn;
  // Ce qui est venu après l'usurpation n'est jamais arrivé jusqu'à lui.
  if (usurpeeEn !== null) ({ r, s } = gerer(usurpeeEn));
  if (!r.tenue) return r;
  const ajuste = Math.max(s.ajustementCp, -Math.max(0, p.bourseCp + r.bourseCp));
  const du = r.tenue.duCp + ajuste - s.ajustementCp;
  const bourseCp = r.bourseCp + ajuste;
  const faits = r.comptes.length > 0 ? [...r.faits, phraseDesComptesRendus(d, s)] : r.faits;
  if (usurpeeEn !== null) return { ...r, bourseCp, tenue: { ...sansDelegue(r.tenue), aCompter: p.saison, duCp: 0, usurpee: { nom: d.nom, depuis: usurpeeEn } }, faits: [...faits, DELEGATION_FR.usurpe(t, d.nom)] };
  return { ...r, bourseCp, tenue: { ...r.tenue, duCp: du, ...(s.delegue ? { delegue: s.delegue } : {}) }, faits };
}
const sansDelegue = (t: FonctionTenue): FonctionTenue => {
  const { delegue: _partie, ...reste } = t;
  void _partie;
  return reste;
};

// ——— Ce que dit le personnage ——————————————————————————————————————————————————————

/** Qui sait mener une affaire : ces vies-là l'ont appris. */
const SAVENT_GERER: ReadonlySet<string> = new Set(["marchand_etabli", "noble", "pretre", "artisan", "personnel_de_lieu"]);

/** Dix journées de métier, devant la justice. */
const JOURS_DE_PROCES = 10;
/** Sous cette stabilité, les tribunaux ne siègent plus. */
const VILLE_TROUBLEE = 0.25;

async function aQui(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }, ici: { cityId: string; ville: SettlementBlockData }, t: FonctionTenue, saison: number, consigne: Delegue["consigne"], calendrier: Awaited<ReturnType<typeof getCalendar>>): Promise<Delegue | string> {
  const nomme = await presentNomme(supabase, p);
  if (nomme) {
    const [blocs, amities] = await Promise.all([listBlocksByTypesForEntities(supabase, [nomme.id], ["personality", "worldview", "character"]), amitiesDe(supabase, p, [nomme.id])]);
    const bloc = (type: string) => blocs.find((b) => b.block_type === type)?.data;
    const fiche = bloc("personality") as (Partial<PersonalityBlockData> & { routine?: unknown }) | undefined;
    const convictions = bloc("worldview") as Partial<WorldviewBlockData> | undefined;
    const archetype = typeof fiche?.routine === "string" ? fiche.routine : null;
    const age = ageFromCharacter(bloc("character"), sceneCalendarDate(p.scene.time.day, calendrier));
    const seed = graineDeLaCondition(ici.ville, nomme.id);
    const amitie = amities.get(nomme.id) ?? null;
    const refus = refusDEmploi({ condition: conditionDe({ seed, archetype }, ici.ville), adulte: archetype !== "enfant" && (age === null || age >= 18), amitie, gages: "usual" });
    if (refus) return DELEGATION_FR.refus(refus, nomme.nom);
    const psyche = Array.isArray(fiche?.poles) || Array.isArray(convictions?.poles) ? psycheDeLaFiche({ poles: fiche?.poles ?? [], lines: fiche?.lines ?? [], limits: fiche?.limits ?? [] }, { poles: convictions?.poles ?? [] }) : undefined;
    return delegueDe({ id: nomme.id, nom: nomme.nom, seed, talent: candidat(seed, archetype && SAVENT_GERER.has(archetype) ? "high" : "low").talent, consigne, saison, amitie, ...(psyche ? { psyche } : {}) });
  }
  // Une personne de son équipe : il la connaît, et elle garde ce qu'elle pense de lui.
  const employe = employeNomme(p.texte, (p.scene.fonctions?.[p.pcEntityId] ?? []).flatMap((x) => (x.fonction.cityId === ici.cityId ? (x.employes ?? []) : [])));
  if (employe) return { ...delegueDe({ ...(employe.id === undefined ? {} : { id: employe.id }), nom: employe.nom, seed: employe.seed, talent: employe.talent, consigne, saison, amitie: null }), loyaute: employe.loyaute };
  if (!/\b(?:quelqu'un|une personne|un intendant|une intendante)\b/.test(normaliser(p.texte))) return DELEGATION_FR.absente;
  const seed = deriveSeed(ici.ville.seed, "delegue", t.fonction.id, saison);
  return delegueDe({ nom: nomDIci(ici.ville, seed), seed, talent: candidat(seed, "usual").talent, consigne, saison, amitie: null });
}

/** Confier, reprendre, vérifier les livres, réclamer ce qui manque, plaider pour ce qu'on lui a pris. */
export async function repondreDeSesDelegations(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string; jet: (competence: Skill, avantage: "normal" | "advantage" | "disadvantage") => number }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const rien: Suite = { scene, faits: [] };
  const parole = scene.activeCombatId ? null : paroleDeDelegation(p.texte);
  const ici = parole && pageDIci(scene);
  if (!parole || !ici || (scene.fonctions?.[pc] ?? []).length === 0) return rien;
  const calendrier = await getCalendar(supabase, p.worldId);
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  if (!quand) return rien;
  const saison = rangDeSaison(quand);
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });
  const tenues = tenuesAccordees(scene, pc, saison);
  const v = villeDesFonctions(ici.ville);
  const visees = tenues.filter((t) => t.fonction.cityId === ici.cityId && parole.vise(t));
  if (parole.geste === "plaider") {
    const t = visees.find((x) => x.usurpee);
    if (!t) return seulement(visees.length > 0 ? DELEGATION_FR.rienPerdu : DELEGATION_FR.rienATenir);
    if ((ici.ville.history_present?.stability ?? 1) < VILLE_TROUBLEE) return seulement(DELEGATION_FR.sansJuge);
    const manque = await loiDuLieu(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, t.fonction);
    // Les murs qui ne se vendent plus, il les avait déjà : seul un droit qu'il n'a pas l'arrête.
    if (manque && (manque.quoi === "droit" || manque.quoi === "rang")) return seulement(refusDeLaLoi(manque));
    const cp = Math.round(JOURS_DE_PROCES * gageDuJour(v.services, true));
    if ((await lireLaBourse(supabase, p)) < cp) return seulement(DELEGATION_FR.procesTropCher(cp));
    if (!(await bouger(supabase, p, -cp))) return rien;
    const { usurpee, ...reste } = t;
    return { scene: poserLesTenues(scene, pc, tenues.map((x) => (x === t ? { ...reste, aCompter: saison + 1 } : x))), faits: [note(DELEGATION_FR.rendueParLaJustice(t, usurpee!.nom, cp))] };
  }

  const siennes = visees.filter((t) => !t.usurpee);
  if (siennes.length === 0) return seulement(DELEGATION_FR.rienATenir);
  // S'il en a plusieurs, celle dont le geste a un sens.
  const t = (parole.geste === "confier" ? siennes.find((x) => !x.delegue) : siennes.find((x) => x.delegue)) ?? siennes[0]!;
  const poser = (n: FonctionTenue): SceneState => poserLesTenues(scene, pc, tenues.map((x) => (x === t ? n : x)));
  if (parole.geste === "confier") {
    // La même personne, une autre consigne : on ne recommence pas tout.
    const meme = siennes.find((x) => x.delegue && employeNomme(p.texte, [{ ...x.delegue, malPayee: 0, apprise: 0 }]));
    if (meme) {
      if (meme.delegue!.consigne === parole.consigne) return seulement(DELEGATION_FR.refus("deja", meme.delegue!.nom));
      const delegue = { ...meme.delegue!, consigne: parole.consigne };
      return { scene: poserLesTenues(scene, pc, tenues.map((x) => (x === meme ? { ...x, delegue } : x))), faits: [note(DELEGATION_FR.confie(meme, delegue))] };
    }
    const qui = await aQui(supabase, p, ici, t, saison, parole.consigne, calendrier);
    return typeof qui === "string" ? seulement(qui) : { scene: poser({ ...t, delegue: qui }), faits: [note(DELEGATION_FR.confie(t, qui))] };
  }

  const d = t.delegue;
  if (!d) return seulement(DELEGATION_FR.personne(t));
  switch (parole.geste) {
    case "retirer":
      return { scene: poser(sansDelegue(t)), faits: [note(DELEGATION_FR.reprend(t, d))] };
    case "verifier": {
      if (d.verifie === saison) return seulement(DELEGATION_FR.dejaVus);
      // Quelqu'un de l'équipe qui lui reste fidèle a vu passer l'argent.
      const temoin = tenues.some((x) => x.fonction.cityId === ici.cityId && x.employes?.some((e) => e.loyaute >= 60 && e.seed !== d.seed));
      const trouve = p.jet("investigation", temoin ? "advantage" : "normal") >= ddDesLivres(d) && d.pris !== undefined;
      // Un échec et des livres justes se disent pareil.
      return { scene: poser({ ...t, delegue: { ...d, verifie: saison, ...(trouve ? { su: true as const } : {}) } }), faits: [note(trouve ? DELEGATION_FR.trouve(d) : DELEGATION_FR.livresJustes)] };
    }
    case "expertiser": {
      const cp = Math.round(JOURS_DU_SECOND_REGARD * gageDuJour(v.services, true));
      if ((await lireLaBourse(supabase, p)) < cp) return seulement(DELEGATION_FR.regardTropCher(cp));
      if (!(await bouger(supabase, p, -cp))) return rien;
      return d.pris ? { scene: poser({ ...t, delegue: { ...d, su: true } }), faits: [note(DELEGATION_FR.trouve(d))] } : seulement(DELEGATION_FR.regardJuste(cp));
    }
    case "reclamer": {
      if (!d.su || !d.pris) return seulement(DELEGATION_FR.sansPreuve);
      const cp = Math.round(d.pris.cp * RETROUVE);
      if (!(await bouger(supabase, p, cp))) return rien;
      return { scene: poser(sansDelegue(t)), faits: [note(DELEGATION_FR.rend(d, cp))] };
    }
  }
}

// ——— L'écran ———————————————————————————————————————————————————————————————————————

/** Ce qui se confie ici : ce qui tourne ou rapporte ; pas le toit où il dort, ni les murs d'un commerce, ni l'équipe qui y travaille. */
function seConfie(t: FonctionTenue, tenues: readonly FonctionTenue[]): boolean {
  const f = t.fonction;
  if (f.genre === "household") return false;
  if (f.genre === "owner") return !((f.objet === "house" || f.objet === "shop") && cranDe(f, "use") === "live");
  return !(t.employes && tenues.some((x) => x.commerce && x.fonction.cityId === f.cityId));
}

/**
 * « Qui s'en occupe » (V4-299), pour la personne qui joue. Lu au geste, jamais en
 * sondage. Coût : la partie et la scène ; les noms des autres villes. Ce qui
 * manque dans les livres n'y est que s'il l'a découvert (règle 5).
 */
export async function lireCeQueTuConfies(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeDelegation[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const tenues = tenuesAccordees(scene, qui.entityId, 0);
  const ici = pageDIci(scene);
  const vues = tenues.filter((t) => (t.fonction.cityId === ici?.cityId ? t.delegue || t.usurpee || seConfie(t, tenues) : t.delegue || t.usurpee));
  const loin = [...new Set(vues.map((t) => t.fonction.cityId).filter((id) => id !== ici?.cityId))];
  const noms = loin.length > 0 ? await listEntitiesByIds(supabase, loin) : [];
  return vues.map((t): LigneDeDelegation => {
    const texte = t.usurpee ? texteUsurpe(t) : t.delegue ? texteConfie(t) : texteSeul(t);
    if (t.fonction.cityId !== ici?.cityId) return { id: t.fonction.id, ville: noms.find((n) => n.id === t.fonction.cityId)?.name ?? "Quelque part", texte, gestes: [] };
    const d = t.delegue;
    const cles: CleDeDelegation[] = t.usurpee
      ? ["plaider"]
      : !d
        ? ["confier"]
        : [...(d.su && d.pris ? ["reclamer" as const] : ["verifier" as const, "expertiser" as const]), ...(["tenir", "etendre", "epargner"] as const).filter((c) => ({ tenir: "hold", etendre: "grow", epargner: "save" })[c] !== d.consigne), "retirer"];
    return { id: t.fonction.id, texte, gestes: cles.map((cle) => ({ cle, phrase: phraseDeDelegation(cle, t) })) };
  });
}
