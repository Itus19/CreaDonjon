import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { textNamesSketch, addSketch, enterScene, saisonDeLaSimulation, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import {
  accordDEnEtre, accordPourPostuler, accueillir, apresLaCotisation, cotisationDue, fonder, jugerLaQuete, jugerUnGeste, natureDeLaQuete, partDUnDepart, perdreDesMembres, placer, pourTous, retirer, vivreEnCompagnie,
  type Candidat, type Compagnie, type Membre,
} from "@/src/core/rules/compagnie";
import { candidatsPour, cellesQuiRentrent, compagniesDe, entente, estIci, niveauDeLaSource, noterPerdue, prendreDesAffiches, retrouver, type CompagnieDIci } from "@/src/core/rules/compagniesRivales";
import { SANS_RIVALES, type PartieEnCours, type Rivales } from "@/src/core/rules/rivales";
import { gesteDeCompagnie, type GesteDeCompagnie } from "@/src/core/rules/gestesDeCompagnie";
import { heritiersPossibles } from "@/src/core/rules/heritage";
import type { NpcSheetKey } from "@/src/core/rules/npcSheet";
import { RANGS, rangDuPnj, type Rang } from "@/src/core/rules/rangs";
import { auRegistre } from "@/src/core/rules/registreDeGuilde";
import { conditionDuPnj, langueDuLieu, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { offresEnAttente } from "@/src/core/rules/soloQuests";
import type { Affiche } from "@/src/core/rules/tableauDeQuetes";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { renommee } from "@/src/core/reputation/rumeur";
import { DETAILS_DE_SECOURS } from "@/src/core/generators/figurantDeSecours";
import type { QuestBlockData } from "@/src/core/schemas/blocks/quest";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { pression, type PsycheDeCondition } from "@/src/core/worldgen/condition";
import { formeDeLaMaison } from "@/src/core/worldgen/guilde";
import { cumuler, faitsEnAttente, idDeFait } from "@/src/core/worldgen/history/sim/faits";
import { sitesWithinKm } from "@/src/core/worldgen/reveal";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { COMPAGNIES_FR } from "@/src/i18n/compagniesFr";
import { formatCpFr } from "@/src/i18n/fr";
import { nomDuRang } from "@/src/i18n/tableauFr";
import { listBlocksByTypesForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listPcDeedsSince } from "@/src/server/repos/pcDeeds";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { insertRelation, listRelationsForEntity } from "@/src/server/repos/relations";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listJournalDesQuetes } from "@/src/server/repos/sessions";
import { BLOCS_DE_CONDITION, fichesDeCondition } from "@/src/server/services/conditionDesGens";
import { releveDuTour } from "@/src/server/services/effetsDIntrigue";
import { contrecarrerIntrigueDeQuete } from "@/src/server/services/intrigues";
import { bouger, lireLaBourse } from "@/src/server/services/maisonDuPersonnage";
import { marchesDe } from "@/src/server/services/marche";
import { detruireLaMenace, menacesDesBlocs } from "@/src/server/services/menaces";
import { giveNpcSheet } from "@/src/server/services/npcSheet";
import { promoteToEntity } from "@/src/server/services/promotion";
import { dire } from "@/src/server/services/recueilDesFaits";
import { lireLaReserveDeRumeurs } from "@/src/server/services/reputation";
import { promoteSketch } from "@/src/server/services/sceneSketches";
import { estLeMjDeLaPartie, journal, lireLesQuetes } from "@/src/server/services/soloQuests";
import { laMaisonIci, lireLeTableau, pageDeLaVille, type MaisonIci } from "@/src/server/services/tableauDeGuilde";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";

type TypedClient = SupabaseClient<Database>;

export interface ParamsCompagnies {
  worldId: string;
  campaignId: string;
  sessionId: string;
  playerEntityId: string;
  callerId: string;
  text: string;
  /** La quête que le personnage vient de prendre ce tour. */
  prise: { data: QuestBlockData; rang: Rang | null } | null;
  /** Les quêtes perdues ou abandonnées ce tour. */
  echouees: number;
  /** À terre, on ne décide de rien. */
  aTerre: boolean;
}

const enPhrase = (texte: string) => dire({ sorte: "guilde", texte });
const rangEnMots = (r: Rang, ici: MaisonIci) => nomDuRang(RANGS[r]!.cle, ici.rangs);
const sommeOuRien = (cp: number) => (cp > 0 ? formatCpFr(cp) : null);
const JOURNEE_MODESTE_CP = SERVICES_SRD.trainDeVieCp.modeste;
const heureDuMonde = (scene: SceneState) => scene.time.day * 24 + scene.time.hour;

/**
 * V4-354 (`specs/societes.md` §11.7, §11.8) — les compagnies, à la fin du tour :
 * ce que la phrase demande à la sienne, ce que ses membres pensent de ce qui
 * vient d'être fait, et ce que les autres ont fait pendant les jours passés.
 * Tout tient dans la scène, relevée avant le tour : « Annuler ce tour » rend
 * tout, et ce qui s'écrit ailleurs est relevé. Aucun appel de modèle.
 *
 * Coût (docs/QUOTAS.md) : la scène. Sans compagnie, sans geste et le même
 * jour : le nom de la ville, si la
 * guilde y a une maison. Avec une compagnie : l'état de jeu de ses membres ; une
 * fois par heure de jeu, les hauts faits ; une fois par jour, les fiches des
 * membres. Dans une ville où la guilde a une maison, une fois par jour de jeu :
 * la lecture du tableau (`lireLeTableau`) et une lecture des villes voisines.
 */
export async function compagniesDuTour(supabase: TypedClient, p: ParamsCompagnies): Promise<{ faits: string[]; sceneARelire: boolean }> {
  const debut = await getSceneState(supabase, p.campaignId);
  const geste = p.aTerre ? null : gesteDeCompagnie(p.text);
  if (!debut || debut.activeCombatId || !(await estLeMjDeLaPartie(supabase, p.campaignId, p.callerId))) return { faits: [], sceneARelire: false };
  const t = new Tour(supabase, p, debut);
  // Chaque moitié est à elle : un échec n'ôte rien aux autres.
  for (const [quoi, jouer] of [
    ["Morts de la compagnie", () => pleurerLesMorts(t)],
    ["Quête jugée par la compagnie", () => jugerCeQuiEstPris(t)],
    ["Geste envers la compagnie", async () => (geste ? jouerLeGeste(t, geste) : undefined)],
    ["Vie de la compagnie", () => vivreEnsemble(t)],
    ["Autres compagnies", () => vivreLesAutres(t)],
    ["Compagnie perdue", () => trouverLesPerdues(t)],
  ] as const) {
    try {
      await jouer();
    } catch (erreur) {
      console.error(`${quoi} : rien n'a changé`, erreur);
    }
  }
  if (t.scene !== debut) await putSceneState(supabase, { campaignId: p.campaignId, state: t.scene, updatedBy: p.callerId });
  return { faits: t.faits, sceneARelire: t.scene !== debut };
}

/** Ce que les étapes d'un tour partagent : la scène qui avance, et ce qui ne se lit qu'une fois. */
class Tour {
  readonly faits: string[] = [];
  private lues = new Map<string, Promise<unknown>>();
  constructor(
    readonly supabase: TypedClient,
    readonly p: ParamsCompagnies,
    public scene: SceneState
  ) {}
  get jour() {
    return this.scene.time.day;
  }
  get compagnie(): Compagnie | undefined {
    return this.scene.compagnies?.[this.p.playerEntityId];
  }
  set compagnie(c: Compagnie | undefined) {
    const autres = { ...(this.scene.compagnies ?? {}) };
    delete autres[this.p.playerEntityId];
    const suite: SceneState = { ...this.scene, compagnies: c ? { ...autres, [this.p.playerEntityId]: c } : autres };
    if (Object.keys(suite.compagnies!).length === 0) delete suite.compagnies;
    this.scene = suite;
  }
  dit(texte: string) {
    this.faits.push(enPhrase(texte));
  }
  private uneFois<T>(cle: string, lire: () => Promise<T>): Promise<T> {
    if (!this.lues.has(cle)) this.lues.set(cle, lire());
    return this.lues.get(cle) as Promise<T>;
  }
  graine = () => this.uneFois("graine", () => readGameSeed(this.supabase, this.p.campaignId));
  calendrier = () => this.uneFois("calendrier", () => getCalendar(this.supabase, this.p.worldId));
  maison = () => this.uneFois("maison", () => laMaisonIci(this.supabase, this.scene, this.p.worldId));
  events = () => this.uneFois("events", async () => journal(await listJournalDesQuetes(this.supabase, this.p.sessionId)));
  rang = async (): Promise<Rang> => auRegistre(await this.events(), this.p.playerEntityId).rang;
  /** De 0 à 1 : la chance qu'on ait entendu parler du personnage ici. */
  renom = () =>
    this.uneFois("renom", async () => {
      const reserve = await lireLaReserveDeRumeurs(this.supabase, { worldId: this.p.worldId, campaignId: this.p.campaignId, pcEntityId: this.p.playerEntityId, locationId: this.scene.locationId, hour: heureDuMonde(this.scene), delais: this.scene.delaisDeNouvelles });
      return reserve ? renommee(reserve.ville) : 0;
    });
  releve = () => releveDuTour(this.supabase, { campaignId: this.p.campaignId, sessionId: this.p.sessionId, callerId: this.p.callerId });
  payer = (cp: number) => bouger(this.supabase, this.quiPaie(), cp);
  aSurLui = () => lireLaBourse(this.supabase, this.quiPaie());
  private quiPaie = () => ({ pcEntityId: this.p.playerEntityId, campaignId: this.p.campaignId, callerId: this.p.callerId });
}

// ——— Ce que l'on sait des gens ———

interface Fiche {
  psyche: PsycheDeCondition;
  pression: number;
  detteLourde: boolean;
  /** Quelqu'un qui tient une maison ici, qu'on tient, ou trop jeune. */
  prise: boolean;
  fp: number;
}

/** Les fiches de ces personnes : leurs valeurs, leur condition ici, leur force. Deux lectures. */
async function lireLesFiches(t: Tour, ids: readonly string[]): Promise<Map<string, Fiche>> {
  if (ids.length === 0) return new Map();
  const [blocs, calendrier] = await Promise.all([listBlocksByTypesForEntities(t.supabase, [...ids], [...BLOCS_DE_CONDITION, "statblock", "character"]), t.calendrier()]);
  const jour = sceneCalendarDate(t.jour, calendrier);
  const ages = new Map(blocs.flatMap((b) => (b.block_type === "character" ? [[b.entity_id, ageFromCharacter(b.data, jour)] as const] : [])));
  const life = t.scene.life && t.scene.life.locationId === t.scene.locationId ? t.scene.life : null;
  return new Map(
    fichesDeCondition(ids.map((entityId) => ({ entityId, age: ages.get(entityId) ?? null })), blocs, new Map()).map((f) => {
      const vu = life ? conditionDuPnj(life, t.jour, f, t.scene.vies) : null;
      const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.entity_id === f.entityId && b.block_type === "statblock")?.data).data;
      return [
        f.entityId,
        {
          psyche: f.psyche,
          pression: vu ? pression(vu.condition) : 0,
          detteLourde: vu?.condition.dette?.poids === "heavy",
          prise: f.archetype === "enfant" || (vu?.personne.age !== undefined && vu.personne.age < (vu.personne.adulte ?? 0)) || vu?.personne.chef === true || vu?.condition.statut === "enslaved",
          fp: lireLeFp(fiche?.challenge_rating),
        },
      ];
    })
  );
}
function lireLeFp(ecrit: string | undefined): number {
  const [n, d] = (ecrit ?? "0").split("/").map(Number);
  return Number.isFinite(n) ? n! / (d && Number.isFinite(d) ? d : 1) : 0;
}

/** Le PNJ que la phrase nomme, parmi celles et ceux d'ici ; seul avec quelqu'un, c'est cette personne. */
function quiEstVise(t: Tour, parmi: readonly { id: string; nom: string }[]): { id: string; nom: string } | null {
  return parmi.find((x) => textNamesSketch(t.p.text, x.nom)) ?? (parmi.length === 1 ? parmi[0]! : null);
}
async function lesPresents(t: Tour): Promise<{ id: string; nom: string }[]> {
  const ids = presentsIci(t.scene).map((x) => x.entityId).filter((id) => id !== t.p.playerEntityId);
  return ids.length === 0 ? [] : (await listEntitiesByIds(t.supabase, ids)).filter((e) => e.entity_kind === "character").map((e) => ({ id: e.id, nom: e.name }));
}

/** La fiche de départ d'une personne inscrite, selon son rang. */
const FICHE_DU_RANG: readonly NpcSheetKey[] = ["guard", "scout", "berserker", "veteran", "gladiator", "assassin", "assassin"];

/** Une personne du registre prend corps : une page, une fiche, une place dans la scène. */
async function faireEntrer(t: Tour, qui: Candidat): Promise<string | null> {
  const trait = DETAILS_DE_SECOURS[deriveSeed(await t.graine(), "trait", qui.nom) % DETAILS_DE_SECOURS.length]!.trait;
  const id = randomUUID();
  await putSceneState(t.supabase, { campaignId: t.p.campaignId, state: addSketch(t.scene, { id, name: qui.nom, trait, zone: "near", timesSpoken: 0, locationId: t.scene.locationId, archetype: "mercenaire", fiche: FICHE_DU_RANG[qui.rang]! }), updatedBy: t.p.callerId });
  const page = await promoteSketch(t.supabase, { campaignId: t.p.campaignId, worldId: t.p.worldId, sessionId: t.p.sessionId, sketchId: id, callerId: t.p.callerId });
  if (!page.ok) {
    console.error(`Personne du registre sans page (${page.reason})`, qui.nom);
    await putSceneState(t.supabase, { campaignId: t.p.campaignId, state: t.scene, updatedBy: t.p.callerId });
    return null;
  }
  await t.releve().ecrire({ kind: "entity_created", entity_id: page.entity.id });
  // La page est entrée dans la scène écrite : on repart d'elle.
  t.scene = (await getSceneState(t.supabase, t.p.campaignId)) ?? t.scene;
  return page.entity.id;
}

// ——— Ce que la phrase demande ———

async function jouerLeGeste(t: Tour, g: GesteDeCompagnie): Promise<void> {
  const c = t.compagnie;
  switch (g.geste) {
    case "fonder": {
      if (c) return t.dit(COMPAGNIES_FR.dejaUne(c.nom));
      const [pj] = await listEntitiesByIds(t.supabase, [t.p.playerEntityId]);
      const neuve = fonder({ nom: (g.nom ?? COMPAGNIES_FR.nomParDefaut(pj?.name ?? "la route")).slice(0, 80), jour: t.jour, heure: heureDuMonde(t.scene) });
      t.compagnie = neuve;
      return t.dit(COMPAGNIES_FR.fondee(neuve.nom, neuve.partage));
    }
    case "voir":
      return voirLesCompagnies(t);
    case "postuler":
      return postuler(t);
    case "inviter":
      return inviter(t);
    case "annonce":
      return clouerUneAnnonce(t);
    case "quitter":
    case "dissoudre":
      return seSeparer(t);
  }
  // « Attends-moi ici », « on partage » : sans compagnie, la phrase parle d'autre chose.
  if (!c) return;
  switch (g.geste) {
    case "laisser":
    case "reprendre": {
      const m = c.membres.find((x) => textNamesSketch(t.p.text, x.nom));
      const reste = g.geste === "laisser";
      if (!m || reste === (m.place === "in_town") || (reste && pageDeLaVille(t.scene) === null)) return;
      if (!reste && !presentsIci(t.scene).some((x) => x.entityId === m.entityId)) t.scene = enterScene(t.scene, { entityId: m.entityId, zone: "near" });
      const suite = placer(c, m.entityId, reste ? "in_town" : "en_route");
      t.compagnie = suite;
      return t.dit(reste ? COMPAGNIES_FR.reste(m.nom) : COMPAGNIES_FR.revient(m.nom, suite.membres.find((x) => x.entityId === m.entityId)!.place === "following"));
    }
    case "renvoyer": {
      if (meneurDe(c)) return t.dit(COMPAGNIES_FR.nePasMener(meneurDe(c)!.nom));
      const m = c.membres.find((x) => textNamesSketch(t.p.text, x.nom));
      if (!m) return;
      const cp = partDUnDepart(c, m.entityId);
      t.compagnie = retirer({ ...c, caisseCp: c.caisseCp - cp }, m.entityId);
      return t.dit(COMPAGNIES_FR.renvoie(m.nom, sommeOuRien(cp)));
    }
    case "partage":
      if (meneurDe(c)) return t.dit(COMPAGNIES_FR.nePasMener(meneurDe(c)!.nom));
      t.compagnie = { ...c, partage: g.partage, membres: c.membres.map((m) => ({ ...m, compteJusqua: t.jour })) };
      return t.dit(COMPAGNIES_FR.partage(g.partage));
    case "verser":
      if ((await t.aSurLui()) < g.cp || !(await t.payer(-g.cp))) return t.dit(COMPAGNIES_FR.bourseCourte);
      t.compagnie = { ...c, caisseCp: c.caisseCp + g.cp };
      return t.dit(COMPAGNIES_FR.versee(formatCpFr(g.cp), formatCpFr(c.caisseCp + g.cp)));
    case "tirer":
      if (meneurDe(c)) return t.dit(COMPAGNIES_FR.nePasMener(meneurDe(c)!.nom));
      if (c.caisseCp < g.cp || !(await t.payer(g.cp))) return t.dit(COMPAGNIES_FR.caisseCourte(formatCpFr(c.caisseCp)));
      t.compagnie = { ...c, caisseCp: c.caisseCp - g.cp };
      return t.dit(COMPAGNIES_FR.reprise(formatCpFr(g.cp), formatCpFr(c.caisseCp - g.cp)));
  }
}
const meneurDe = (c: Compagnie): Membre | undefined => c.membres.find((m) => m.entityId === c.mene);

async function inviter(t: Tour): Promise<void> {
  const rangDuPj = await t.rang();
  let c = t.compagnie;
  if (c && meneurDe(c)) return t.dit(COMPAGNIES_FR.nePasMener(meneurDe(c)!.nom));
  // Qui a répondu à l'annonce est venu pour cela.
  const venu = c?.candidats?.cityId === pageDeLaVille(t.scene) ? c?.candidats?.gens.find((x) => textNamesSketch(t.p.text, x.nom)) : undefined;
  const vise = venu ? null : quiEstVise(t, (await lesPresents(t)).filter((x) => !c?.membres.some((m) => m.entityId === x.id) || textNamesSketch(t.p.text, x.nom)));
  if (!venu && !vise) return t.dit(COMPAGNIES_FR.personneIci);
  if (!c) {
    // Inviter quelqu'un, c'est déjà en fonder une ; elle n'existe que si l'on accepte.
    const [pj] = await listEntitiesByIds(t.supabase, [t.p.playerEntityId]);
    c = fonder({ nom: COMPAGNIES_FR.nomParDefaut(pj?.name ?? "la route").slice(0, 80), jour: t.jour, heure: heureDuMonde(t.scene) });
  }
  if (venu) {
    const id = await faireEntrer(t, venu);
    if (!id) return;
    const reste = c.candidats!.gens.filter((x) => x !== venu);
    const { candidats, ...sans } = c;
    const suite = accueillir({ ...sans, ...(reste.length > 0 ? { candidats: { ...candidats!, gens: reste } } : {}) }, { entityId: id, nom: venu.nom, rang: venu.rang, jour: t.jour, amitie: 0 });
    t.compagnie = suite;
    return t.dit(COMPAGNIES_FR.accepte(venu.nom, suite.nom, "lien"));
  }
  const { id, nom } = vise!;
  const [fiches, attitudes, graine, maison] = await Promise.all([lireLesFiches(t, [id]), listAttitudesTowardTarget(t.supabase, { campaignId: t.p.campaignId, sourceEntityIds: [id], targetEntityId: t.p.playerEntityId }), t.graine(), t.maison()]);
  const f = fiches.get(id)!;
  const axes = (attitudes[0]?.axes ?? {}) as Record<string, unknown>;
  const axe = (cle: string) => (typeof axes[cle] === "number" ? axes[cle] : 0);
  const rang = rangDuPnj({ graine: deriveSeed(graine, "rang", id), niveau: Math.max(1, Math.round(f.fp * 1.5)), age: null, maison: maison?.maison.forme ?? "counter" });
  const accord = accordDEnEtre({ compagnie: c, entityId: id, amitie: axe("friendship_hostility"), confiance: axe("trust_distrust"), pression: f.pression, rangDuPj, rang, prise: f.prise });
  if (!accord.ok) return t.dit(COMPAGNIES_FR.refuse(accord.raison, nom));
  t.compagnie = accueillir(c, { entityId: id, nom, rang, jour: t.jour, amitie: axe("friendship_hostility") });
  t.dit(COMPAGNIES_FR.accepte(nom, c.nom, accord.par));
}

async function clouerUneAnnonce(t: Tour): Promise<void> {
  const [ici, c] = [await t.maison(), t.compagnie];
  if (!ici || ici.maison.forme === "board") return t.dit(COMPAGNIES_FR.sansMaison);
  if (c && meneurDe(c)) return t.dit(COMPAGNIES_FR.nePasMener(meneurDe(c)!.nom));
  if (c?.annonce?.cityId === ici.maison.cityId) return t.dit(COMPAGNIES_FR.annonceDejaLa);
  const [pj] = c ? [] : await listEntitiesByIds(t.supabase, [t.p.playerEntityId]);
  const sienne = c ?? fonder({ nom: COMPAGNIES_FR.nomParDefaut(pj?.name ?? "la route").slice(0, 80), jour: t.jour, heure: heureDuMonde(t.scene) });
  t.compagnie = { ...sienne, annonce: { cityId: ici.maison.cityId, jour: t.jour + 1 } };
  t.dit(COMPAGNIES_FR.annonce(ici.maison.nom));
}

const compagniesDIci = async (t: Tour, ici: MaisonIci): Promise<CompagnieDIci[]> => compagniesDe({ cityId: ici.maison.cityId, forme: ici.maison.forme, graine: await t.graine(), jour: t.jour, langue: langueDuLieu(t.scene) });

async function voirLesCompagnies(t: Tour): Promise<void> {
  const ici = await t.maison();
  if (!ici) return t.dit(COMPAGNIES_FR.sansMaison);
  const la = (await compagniesDIci(t, ici)).filter((x) => estIci(x, t.scene.rivales));
  t.dit(la.length === 0 ? COMPAGNIES_FR.aucuneIci : COMPAGNIES_FR.dIci(la.map((x) => ({ nom: x.nom, meneur: x.gens[0]!.nom, rang: rangEnMots(x.rang, ici), maniere: x.maniere, recrute: x.recrute }))));
  const parties = (t.scene.rivales?.parties ?? []).filter((x) => x.cityId === ici.maison.cityId);
  if (parties.length > 0) t.dit(COMPAGNIES_FR.parties(parties));
}

async function postuler(t: Tour): Promise<void> {
  if (t.compagnie) return t.dit(COMPAGNIES_FR.dejaUne(t.compagnie.nom));
  const ici = await t.maison();
  if (!ici) return t.dit(COMPAGNIES_FR.sansMaison);
  const la = (await compagniesDIci(t, ici)).filter((x) => estIci(x, t.scene.rivales));
  const nommee = la.find((x) => sansArticle(t.p.text).includes(sansArticle(x.nom)) || x.gens.some((g) => textNamesSketch(t.p.text, g.nom)));
  const quiRecrutent = la.filter((x) => x.recrute);
  const visee = nommee ?? (quiRecrutent.length === 1 ? quiRecrutent[0]! : null);
  if (!visee) return voirLesCompagnies(t);
  const convictions = (await lireLesFiches(t, [t.p.playerEntityId])).get(t.p.playerEntityId)?.psyche.valeurs ?? {};
  const [rangDuPj, renom] = [await t.rang(), await t.renom()];
  const meneur = visee.gens[0]!;
  const avis = accordPourPostuler({ rangDuPj, rangDeLaCompagnie: visee.rang, renom, entente: entente(visee.maniere, convictions), place: visee.recrute });
  if (avis !== "ok") return t.dit(COMPAGNIES_FR.refusDePostuler(meneur.nom, avis));
  let c = fonder({ nom: visee.nom, jour: t.jour, heure: heureDuMonde(t.scene) });
  for (const g of visee.gens) {
    const id = await faireEntrer(t, g);
    if (id) c = accueillir({ ...c, ...(g === meneur ? { mene: id } : {}) }, { entityId: id, nom: g.nom, rang: g.rang, jour: t.jour, amitie: 0 });
  }
  if (c.mene === null) return;
  t.compagnie = c;
  // Elle n'est plus de celles qui prennent des affiches de leur côté.
  const r = t.scene.rivales ?? SANS_RIVALES;
  t.scene = { ...t.scene, rivales: { ...r, finies: [...r.finies, visee.id].slice(-40) } };
  t.dit(COMPAGNIES_FR.rejoint(visee.nom, meneur.nom));
}
const sansArticle = (x: string) => x.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/^(?:les?|la) /, "").replace(/[’]/g, "'");

/** Le personnage s'en va : la sienne se sépare, celle d'une autre personne continue sans lui. */
async function seSeparer(t: Tour): Promise<void> {
  const c = t.compagnie;
  if (!c) return t.dit(COMPAGNIES_FR.sansCompagnie);
  const du = c.membres.reduce((n, m) => n + m.duCp, 0);
  const sienne = Math.floor(Math.max(0, c.caisseCp - du) / (c.membres.length + 1));
  if (sienne > 0 && !(await t.payer(sienne))) return;
  t.compagnie = undefined;
  t.dit(meneurDe(c) || c.membres.length === 0 ? COMPAGNIES_FR.quitte(c.nom, sommeOuRien(sienne)) : COMPAGNIES_FR.dissoute(c.nom));
}

// ——— Ce que la compagnie en pense ———

/** À partir de ce rang (B), des gages ordinaires ne suffisent plus. */
const RANG_SANS_GAGES = 4;
const PRIME_DE_DANGER = 30;

async function jugerCeQuiEstPris(t: Tour): Promise<void> {
  const { prise, echouees } = t.p;
  if (echouees > 0 && t.compagnie) for (let i = 0; i < echouees; i++) t.compagnie = pourTous(t.compagnie, "quete_echouee");
  if (!prise) return;
  const nature = natureDeLaQuete(prise.data.objectives.map((o) => o.check ?? undefined));
  const c = t.compagnie;
  if (c && nature) {
    const fiches = await lireLesFiches(t, c.membres.map((m) => m.entityId));
    const juge = jugerLaQuete(c, nature, new Map([...fiches].map(([id, f]) => [id, f.psyche.valeurs])));
    t.compagnie = juge.compagnie;
    for (const a of juge.avis) t.dit(COMPAGNIES_FR.avis(a));
  }
  const gages = t.scene.gages?.[t.p.playerEntityId] ?? [];
  if ((prise.rang ?? 0) < RANG_SANS_GAGES || gages.length === 0) return;
  // « … et je leur verse une prime » : sans elle, qui n'est là que pour ses gages s'arrête.
  const promise = /\bprime\b/i.test(t.p.text);
  const restent: typeof gages = [];
  for (const g of gages) {
    const cp = g.parJourCp * PRIME_DE_DANGER;
    const paye = promise && (await t.aSurLui()) >= cp && (await t.payer(-cp));
    if (paye) restent.push(g);
    t.dit(paye ? COMPAGNIES_FR.gagesPrime(g.nom, formatCpFr(cp)) : COMPAGNIES_FR.gagesRefusent(g.nom, formatCpFr(cp)));
  }
  t.scene = { ...t.scene, gages: { ...t.scene.gages, [t.p.playerEntityId]: restent } };
}

async function pleurerLesMorts(t: Tour): Promise<void> {
  const c = t.compagnie;
  if (!c || c.membres.length === 0) return;
  const etats = await listRuntimeStatesForCampaign(t.supabase, { campaignId: t.p.campaignId, entityIds: c.membres.map((m) => m.entityId) });
  const morts = new Set(etats.flatMap((e) => ((zRuntimeState.safeParse(e.state).data?.death_saves.fail ?? 0) >= 3 ? [e.entity_id] : [])));
  if (morts.size === 0) return;
  const { compagnie, perdus } = perdreDesMembres(c, morts);
  t.compagnie = compagnie;
  for (const x of perdus) {
    const relations = x.cp > 0 ? await listRelationsForEntity(t.supabase, x.entityId) : [];
    const [heritier] = heritiersPossibles({ relations: relations.flatMap((r) => (r.other ? [{ type: r.relation_type, direction: r.direction, autre: r.other.id }] : [])), morts });
    t.dit(COMPAGNIES_FR.mort(x.nom, relations.find((r) => r.other?.id === heritier?.id)?.other?.name ?? null, sommeOuRien(x.cp)));
  }
}

async function vivreEnsemble(t: Tour): Promise<void> {
  let c = t.compagnie;
  if (!c) return;
  const heure = heureDuMonde(t.scene);
  const [nouveauJour, nouvelleHeure] = [t.jour > c.vecue, heure > c.jugeJusqua];
  // Les heures finies seulement : ce qui se fait encore dans celle-ci se jugera à la suivante.
  const gestes = nouvelleHeure && c.membres.length > 0 ? (await listPcDeedsSince(t.supabase, { campaignId: t.p.campaignId, fromHour: c.jugeJusqua })).filter((d) => d.occurredHour < heure && d.isTrue) : [];
  if (!nouveauJour && gestes.length === 0) {
    if (nouvelleHeure) t.compagnie = { ...c, jugeJusqua: heure };
    return;
  }
  const fiches = await lireLesFiches(t, c.membres.map((m) => m.entityId));
  const valeurs = new Map([...fiches].map(([id, f]) => [id, f.psyche.valeurs]));
  for (const d of gestes) c = jugerUnGeste(c, { kind: d.kind, gravite: d.gravity }, valeurs);
  const { compagnie, departs } = vivreEnCompagnie(c, { jours: Math.max(0, t.jour - c.vecue), enVille: villeDeLaScene(t.scene) !== null, anDeVieCp: JOURNEE_MODESTE_CP * 365, psyches: new Map([...fiches].map(([id, f]) => [id, { valeurs: f.psyche.valeurs, detteLourde: f.detteLourde }])) });
  c = { ...compagnie, vecue: t.jour, jugeJusqua: heure };
  for (const d of departs) t.dit(COMPAGNIES_FR.depart(d, sommeOuRien(d.cp)));
  c = await cotiser(t, c);
  t.compagnie = await lireLesCandidats(t, c);
}

/** La cotisation du mois, pour une personne inscrite au moins ; de la caisse, sinon de la bourse. */
async function cotiser(t: Tour, c: Compagnie): Promise<Compagnie> {
  const suite = apresLaCotisation(c, t.jour);
  if (suite === c) return c;
  const registre = auRegistre(await t.events(), t.p.playerEntityId);
  const du = cotisationDue(c, t.jour, JOURNEE_MODESTE_CP, registre.rang);
  if (registre.maison === null || du === 0) return suite;
  if (c.caisseCp >= du) {
    t.dit(COMPAGNIES_FR.cotisation(formatCpFr(du), "caisse"));
    return { ...suite, caisseCp: c.caisseCp - du };
  }
  if ((await t.aSurLui()) >= du && (await t.payer(-du))) {
    t.dit(COMPAGNIES_FR.cotisation(formatCpFr(du), "bourse"));
    return suite;
  }
  t.dit(COMPAGNIES_FR.cotisationImpayee(formatCpFr(du)));
  return suite;
}

/** L'annonce a eu sa journée : qui se présente ? */
async function lireLesCandidats(t: Tour, c: Compagnie): Promise<Compagnie> {
  if (!c.annonce || c.annonce.jour > t.jour || pageDeLaVille(t.scene) !== c.annonce.cityId) return c;
  const ici = await t.maison();
  if (!ici) return c;
  const gens = candidatsPour({ cityId: ici.maison.cityId, graine: await t.graine(), jour: c.annonce.jour, forme: ici.maison.forme, rangDuPj: await t.rang(), renom: await t.renom(), langue: langueDuLieu(t.scene) });
  t.dit(COMPAGNIES_FR.candidats(gens.map((g) => ({ nom: g.nom, rang: rangEnMots(g.rang, ici) }))));
  const { annonce, ...reste } = c;
  return { ...reste, candidats: { cityId: annonce.cityId, gens } };
}

// ——— Les autres ———

async function vivreLesAutres(t: Tour): Promise<void> {
  const avant = t.scene.rivales;
  if (avant && avant.parties.some((x) => x.fin <= t.jour)) await faireRentrer(t, avant);
  // Hors d'une ville connue de la scène, rien ne se lit.
  const ville = villeDeLaScene(t.scene);
  if (ville === null || t.scene.rivales?.jours[ville] === t.jour) return;
  const ici = await t.maison();
  if (!ici) return;
  const r = t.scene.rivales ?? SANS_RIVALES;
  const graine = await t.graine();
  // Le premier jour, personne ne part : le tableau ne se lit pas pour rien.
  if (r.jours[ville] === undefined) {
    t.scene = { ...t.scene, rivales: prendreDesAffiches(r, { cityId: ville, graine, jour: t.jour, compagnies: [], affiches: [] }) };
    return;
  }
  const [quetes, blocs, enAttente] = await Promise.all([lireLesQuetes(t.supabase, t.p.worldId), listBlocksOfTypeForWorld(t.supabase, t.p.worldId, ["intrigue", "threat"]), t.events().then((e) => new Set(offresEnAttente(e).map((o) => o.title)))]);
  const menaces = menacesDesBlocs(blocs).map((m) => m.state);
  const intrigues = blocs.flatMap((b) => (b.block_type === "intrigue" ? (zIntrigueBlockData.safeParse(b.data).data ?? []) : []));
  // Ce que le personnage tient en main au comptoir n'est plus au tableau.
  const affiches = (await lireLeTableau(t.supabase, { worldId: t.p.worldId, campaignId: t.p.campaignId, callerId: t.p.callerId, playerEntityId: t.p.playerEntityId, scene: t.scene, quetes, affaires: { intrigues, menaces } }, ici)).filter((a) => !enAttente.has(a.quete.title));
  const lieuDe = (a: Affiche) => (a.genre === "survey" ? (niveauDeLaSource(a.source)?.page ?? a.source) : a.affaire?.genre === "menace" ? menaces.find((m) => m.seed === a.affaire!.seed)?.siteId : undefined);
  let suite = prendreDesAffiches(r, { cityId: ville, graine, jour: t.jour, compagnies: await compagniesDIci(t, ici), affiches, lieuDe });
  // Les maisons voisines envoient aussi les leurs, contre ce qui menace tout le pays.
  const duPays = affiches.filter((a) => a.genre === "threat" || a.genre === "bounty_band");
  if (duPays.length > 0) {
    for (const v of await maisonsVoisines(t, ici)) {
      const leurs = compagniesDe({ cityId: v.cityId, forme: v.forme, graine, jour: t.jour, langue: null });
      const depuis = suite.jours[v.cityId] === undefined ? { ...suite, jours: { ...suite.jours, [v.cityId]: r.jours[ville]! } } : suite;
      suite = prendreDesAffiches(depuis, { cityId: v.cityId, graine, jour: t.jour, compagnies: leurs, affiches: duPays, lieuDe });
    }
  }
  t.scene = { ...t.scene, rivales: suite };
}

const VOISINES_MAX = 3;
const VOISINAGE_KM = 60;
/** Les maisons des villes connues à deux jours de route. Coût : la carte gardée en mémoire, un bloc par ville. */
async function maisonsVoisines(t: Tour, ici: MaisonIci): Promise<{ cityId: string; forme: ReturnType<typeof formeDeLaMaison> }[]> {
  const marches = await marchesDe(t.supabase, t.p.worldId);
  const site = ici.ville.siteId ?? marches?.siteDeLaPage.get(ici.maison.cityId);
  if (!marches || !site) return [];
  const pages = new Map([...marches.siteDeLaPage].map(([page, s]) => [s, page]));
  const proches = sitesWithinKm(marches.world, site, VOISINAGE_KM).sort((a, b) => a.km - b.km).flatMap((s) => (s.siteId === site ? [] : (pages.get(s.siteId) ?? []))).slice(0, VOISINES_MAX);
  if (proches.length === 0) return [];
  return (await listBlocksByTypesForEntities(t.supabase, proches, ["settlement"])).flatMap((b) => {
    const ville = zSettlementBlockData.safeParse(b.data).data;
    const guilde = ville?.history_present?.society?.institutions.find((i) => i.key === "adventurers_hall");
    return ville && guilde ? [{ cityId: b.entity_id, forme: formeDeLaMaison(ville, guilde.force) }] : [];
  });
}

/** Les échéances venues : ce que chaque compagnie a fait change le monde par les règles qui existent. */
async function faireRentrer(t: Tour, avant: Rivales): Promise<void> {
  const { rivales, issues } = cellesQuiRentrent(avant, { graine: await t.graine(), jour: t.jour });
  let r = rivales;
  for (const { partie, issue } of issues) {
    if (issue === "succeeded") await leMondeChange(t, partie);
    if (issue === "lost") r = (await unePersonneEnReste(t, r, partie)) ?? r;
    // On ne l'apprend que là où elle est rentrée.
    if (pageDeLaVille(t.scene) === partie.cityId) t.dit(COMPAGNIES_FR.retour(issue, partie.nom, partie.titre));
  }
  t.scene = { ...t.scene, rivales: r };
}

/** Une menace détruite, une intrigue déjouée, une bande brisée. Un échec ne change rien ici : la menace empire d'elle-même, à la même date. */
async function leMondeChange(t: Tour, partie: PartieEnCours): Promise<void> {
  const qui = { campaignId: t.p.campaignId, worldId: t.p.worldId, callerId: t.p.callerId, sessionId: t.p.sessionId };
  if (partie.affaire?.genre === "menace") await detruireLaMenace(t.supabase, { ...qui, seed: partie.affaire.seed, jour: partie.fin });
  else if (partie.affaire?.genre === "intrigue") await contrecarrerIntrigueDeQuete(t.supabase, { ...qui, seed: partie.affaire.seed });
  else if (partie.genre === "bounty_band") {
    const quand = saisonDeLaSimulation(t.jour, await t.calendrier());
    if (!quand) return;
    const fait = { id: idDeFait("bande_touchee", quand.annee, partie.source), genre: "bande_touchee" as const, ...quand, bande: partie.source, force: Math.ceil((partie.force ?? 2) / 2), source: "vie_du_monde" as const, chefs: 1 };
    t.scene = { ...t.scene, faitsQuiPesent: cumuler(faitsEnAttente(t.scene.faitsQuiPesent ?? [], quand.annee - 2), fait) };
  }
}

/** Elle n'est pas rentrée : qui la menait vit encore, là où elle allait, avec sa page. */
async function unePersonneEnReste(t: Tour, r: Rivales, partie: PartieEnCours): Promise<Rivales | null> {
  const ou = partie.lieu ?? partie.cityId;
  const page = await promoteToEntity(t.supabase, { worldId: t.p.worldId, createdBy: t.p.callerId, name: partie.meneur, entityKind: "character", visibilityLevel: "gm", visibilityScopeId: null, blocks: [{ label: "Description", text: `Mène la compagnie « ${partie.nom} », partie pour « ${partie.titre} » et jamais rentrée.` }] });
  if (!page.ok) return null;
  const { id } = page.entity;
  await t.releve().ecrire({ kind: "entity_created", entity_id: id });
  await giveNpcSheet(t.supabase, { worldId: t.p.worldId, entityId: id, archetype: "mercenaire", fiche: FICHE_DU_RANG[partie.rang]!, seed: deriveSeed(await t.graine(), "perdue", partie.compagnie), callerId: t.p.callerId });
  await insertRelation(t.supabase, { worldId: t.p.worldId, sourceEntityId: id, targetEntityId: ou, relationType: "located_in", visibilityLevel: "gm", visibilityScopeId: null, createdBy: t.p.callerId });
  return noterPerdue(r, partie, { id, nom: partie.meneur }, ou);
}

/** Arriver où une compagnie s'est perdue, c'est trouver qui en reste ; dans une ville, il faut le demander. */
async function trouverLesPerdues(t: Tour): Promise<void> {
  if (t.p.aTerre || t.scene.voyage) return;
  const { locationId } = t.scene;
  const ville = villeDeLaScene(t.scene) === null ? null : pageDeLaVille(t.scene);
  for (const x of t.scene.rivales?.perdues ?? []) {
    const demandee = textNamesSketch(t.p.text, x.membre.nom) || sansArticle(t.p.text).includes(sansArticle(x.nom));
    if (!(x.ou === ville ? demandee : x.ou === locationId)) continue;
    const scene = enterScene(t.scene, { entityId: x.membre.id, zone: "near" });
    t.scene = { ...scene, rivales: retrouver(scene.rivales ?? SANS_RIVALES, x.membre.id) };
    t.dit(COMPAGNIES_FR.retrouvee(x.membre.nom, x.nom));
  }
}
