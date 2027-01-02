import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cranDeLIntime, joueLesEtapes } from "@/src/core/campaigns/recit";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { ref, type Circonstance, type Genre, type Issue, type Ref } from "@/src/core/plume/fait";
import {
  admetPlusieurs, avanceDUnPnj, dernierRefus, estUneEtape, estVide, etapeDemandee, intimeQuiTient, noter, repondreALAvance, repondreEnsemble,
  type Avance, type Demandee, type IntimeEnScene, type IssueDeLAvance, type MotifDeLAvance,
} from "@/src/core/psyche/avances";
import { lireLIntime, peutEtreIntime, type IntimeLu } from "@/src/core/psyche/gestesIntimes";
import { gendersFromPronounSets } from "@/src/core/psyche/orientation";
import type { RessentiPropose } from "@/src/core/psyche/ressentiDuGeste";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, personneIntime } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci, ramenerIci } from "@/src/core/rules/scenePresence";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { suiteDUneLiaison } from "@/src/core/worldgen/intime";
import { estAdulteDIntimite, maturiteParDefaut, situationIntimeDe, unionPunie } from "@/src/core/worldgen/intimeEnVille";
import { INTIME_FR, phraseDeLAvance } from "@/src/i18n/intimeFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listUnionsOf } from "@/src/server/repos/relations";
import { phrasesPrecedentes, seanceDe } from "@/src/server/services/gestesDuTour";
import { ecrireHautsFaits, nombreDeTemoins, type HautFaitAEcrire } from "@/src/server/services/hautsFaits";
import { conjointsDe, fichesIntimes, lireLesAxes, pronomsDe, usagesDuLieu, type TourIntime } from "@/src/server/services/intime";
import { readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { jugerLesActes, prisDansLOmbre } from "@/src/server/services/justice";
import { dire } from "@/src/server/services/recueilDesFaits";
import { appliquerRessentis } from "@/src/server/services/ressentiDuGeste";
import { readReglagesDuRecit } from "@/src/server/services/tableSettings";
import { knownAsByTarget } from "@/src/server/services/turnContext";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };
/** `interlocuteur` : à qui le personnage vient de parler ; c'est là qu'une personne éprise peut faire le premier pas. */
export type TourDAvance = TourIntime & { interlocuteur: string | null };

const ISSUES: Record<IssueDeLAvance, Issue> = { welcome: "reussite", tempers: "partielle", refuses: "echec", offended: "fumble" };
/** Au bout de tant d'heures, le jour levé, la nuit passée ensemble a son matin. */
const HEURES_DE_LA_NUIT = 4;
const estLeMatin = (h: number) => h >= 5 && h < 12;

type Touche = readonly Pick<RessentiPropose, "axis" | "toward" | "weight">[];
/** Ce qu'un geste accueilli change chez qui l'accueille : une fois par jour. */
const TOUCHE: Partial<Record<Avance, { cause: string; ressentis: Touche }>> = {
  regard: { cause: INTIME_FR.causes.regard, ressentis: [{ axis: "attraction_repulsion", toward: "more", weight: "broutille" }] },
  cour: { cause: INTIME_FR.causes.cour, ressentis: [{ axis: "attraction_repulsion", toward: "more", weight: "notable" }] },
  contact: { cause: INTIME_FR.causes.contact, ressentis: [{ axis: "attraction_repulsion", toward: "more", weight: "broutille" }, { axis: "friendship_hostility", toward: "more", weight: "broutille" }] },
  baiser: { cause: INTIME_FR.causes.baiser, ressentis: [{ axis: "attraction_repulsion", toward: "more", weight: "notable" }, { axis: "trust_distrust", toward: "more", weight: "broutille" }] },
  declaration: { cause: INTIME_FR.causes.declaration, ressentis: [{ axis: "attraction_repulsion", toward: "more", weight: "notable" }, { axis: "friendship_hostility", toward: "more", weight: "notable" }] },
  nuit: { cause: INTIME_FR.causes.nuit, ressentis: [{ axis: "attraction_repulsion", toward: "more", weight: "notable" }, { axis: "friendship_hostility", toward: "more", weight: "notable" }] },
};
const BLESSE: Touche = [{ axis: "friendship_hostility", toward: "less", weight: "notable" }, { axis: "trust_distrust", toward: "less", weight: "notable" }];
const JALOUX: Touche = [{ axis: "friendship_hostility", toward: "less", weight: "marquant" }];

/** Ce qu'on a lu d'une personne pour savoir ce qu'elle répondrait. */
interface Dossier {
  id: string;
  ref: Ref;
  /** `null` : son âge n'est pas connu. */
  age: number | null;
  demandee: Omit<Demandee, "geste" | "refuse" | "ralentis">;
  memeGenre: boolean;
  /** Une union, de l'un ou de l'autre, avec quelqu'un d'autre. */
  adultere: boolean;
  /** Les conjoints écrits, du sien et du personnage, avec qui l'usage n'admet qu'un lien. */
  conjoints: { id: string; de: "sien" | "pj" }[];
}

/**
 * V4-388 (`specs/plume-du-moteur.md` §13 sexies) — L'intime du tour : ce que le personnage demande, ce qu'on lui répond, et
 * ce qu'on lui propose. Le noyau décide (`avances.ts`) ; ici, les lectures, la scène et les suites. Un refus arrête, sans
 * rancune ; y revenir blesse, se sait et se juge. Hors d'un lieu habité, on ne connaît pas l'âge adulte des espèces : rien
 * n'a lieu.
 *
 * Coût (docs/QUOTAS.md) : rien pour une phrase sans rien d'intime, hors d'une nuit ouverte. Une avance : les noms et les
 * surnoms des présents, le réglage du récit, puis quatre lectures groupées ; une réponse qui touche écrit ses souvenirs.
 * Parler à quelqu'un : la même chose, une fois par personne et par jour de jeu, seulement si les scènes intimes sont permises.
 */
export async function suivreLesAvances(supabase: TypedClient, p: TourDAvance): Promise<Suite> {
  if (p.scene.activeCombatId || p.scene.voyage || !p.scene.life || p.scene.life.locationId !== p.scene.locationId) return { scene: p.scene, faits: [] };
  const heure = p.scene.time.day * 24 + p.scene.time.hour;
  const avant = p.scene.intime;
  // Qui a dit oui à une invitation suit le personnage jusqu'à la porte qui ferme.
  const scene = avant?.cours && avant.cours.etape === null && avant.cours.lieu === p.scene.locationId ? ramenerIci(p.scene, avant.cours.avec) : p.scene;
  const ids = [...new Set(presentsIci(scene).map((x) => x.entityId))].filter((id) => id !== p.pcEntityId);
  const etat = intimeQuiTient(avant, { lieu: scene.locationId, heure, presents: ids });
  const auMatin = avant?.cours && avant.cours.lieu === scene.locationId && heure - avant.cours.heure >= HEURES_DE_LA_NUIT && estLeMatin(scene.time.hour) ? avant.cours.avec[0]! : null;
  const avance = peutEtreIntime(p.texte);
  const aborde = !avance && !etat.cours && !etat.propose && p.interlocuteur !== null && ids.includes(p.interlocuteur) && !etat.osees.some((o) => o.id === p.interlocuteur) ? p.interlocuteur : null;
  const j = new AvanceJouee(supabase, { ...p, scene }, { ids, etat, heure });
  if (auMatin) return j.matin(auMatin, ids.includes(auMatin));
  if (ids.length === 0 || (!avance && !aborde)) return j.finir([]);
  if (aborde) return j.premierPas(aborde);
  return j.repondre();
}

/** Le tour d'une avance : ce qui a été lu une fois sert à tout le tour. */
class AvanceJouee {
  constructor(
    private readonly supabase: TypedClient,
    private readonly p: TourDAvance,
    private readonly ici: { ids: readonly string[]; etat: IntimeEnScene; heure: number }
  ) {
    this.scene = p.scene;
    this.etat = ici.etat;
  }
  private scene: SceneState;
  private etat: IntimeEnScene;
  private get jour() {
    return this.scene.time.day;
  }
  private get pj(): Ref {
    return ref(this.p.pcEntityId, this.p.pcName, { estLePersonnage: true });
  }

  finir(faits: string[]): Suite {
    const { intime: _avant, ...reste } = this.scene;
    void _avant;
    return { scene: estVide(this.etat) ? (this.scene.intime ? reste : this.scene) : { ...this.scene, intime: this.etat }, faits };
  }

  private async noms(ids: readonly string[]): Promise<{ id: string; noms: string[] }[]> {
    const [entites, surnoms] = await Promise.all([listEntitiesByIds(this.supabase, [...ids]), knownAsByTarget(this.supabase, this.p.pcEntityId)]);
    return entites.map((e) => ({ id: e.id, noms: [...new Set([surnoms.get(e.id) ?? e.name, e.name])] }));
  }

  async matin(qui: string, ici: boolean): Promise<Suite> {
    const [personne] = await this.noms([qui]);
    const { cours: _cours, ...sans } = this.etat;
    void _cours;
    this.etat = sans;
    if (!personne) return this.finir([]);
    return this.finir([dire({ sorte: "intime", acteur: this.pj, cible: ref(qui, personne.noms[0]!), moyen: { cle: "matin", nom: "" }, ...(ici ? {} : { circonstances: ["ailleurs"] }), texte: INTIME_FR.matin(personne.noms[0]!, ici) })]);
  }

  /** Ce que la phrase demande, ou ce qu'elle répond. */
  async repondre(): Promise<Suite> {
    const { supabase, p } = this;
    const presents = [...(await this.noms(this.ici.ids)), ...esquissesIci(this.scene).map((s) => ({ id: s.id, noms: [s.name] }))];
    const lu = lireLIntime({ phrase: p.texte, presents, precedentes: presents.length > 1 && p.sessionEventId ? await phrasesPrecedentes(supabase, p.sessionEventId) : [] });
    if (!lu) return this.finir([]);
    const { cours, propose } = this.etat;
    if (propose && (lu.mot === "refuser" || lu.mot === "arreter")) return this.decliner(propose.par, propose.geste, presents);
    if (cours && (lu.mot === "refuser" || lu.mot === "arreter")) return this.arreter(cours.avec, presents);
    // Faire soi-même le geste proposé, c'est l'accepter.
    if (propose && (lu.mot === "accepter" || (lu.mot === propose.geste && (lu.cibles.length === 0 || lu.cibles.includes(propose.par))))) return this.accepter(propose.par, propose.geste, presents);

    const recit = (await readReglagesDuRecit(supabase, p.campaignId)).recit;
    const etape = cours && joueLesEtapes(recit) ? etapeDemandee(lu.mot, cours.etape) : null;
    const geste = etape ?? (estUnGeste(lu.mot) ? lu.mot : null);
    // Une étape ne se demande que dans une nuit ouverte, à qui l'a accordée.
    if (geste === null || (cours && !etape && geste === "nuit")) return this.finir([]);
    const cibles = (etape && cours ? cours.avec : lu.cibles).filter((id) => this.ici.ids.includes(id));
    if (cibles.length === 0) return this.finir([]);
    return this.demander(geste, cibles, lu, cranDeLIntime(recit) !== null);
  }

  private async demander(geste: Demandee["geste"], cibles: readonly string[], lu: IntimeLu, montre: boolean): Promise<Suite> {
    const dossiers = await this.dossiers(cibles);
    if (dossiers === null) return this.finir([]);
    const reponses: ({ id: string } & { issue: IssueDeLAvance; motif: MotifDeLAvance })[] = [];
    for (const d of dossiers.gens) {
      const r = repondreALAvance({ ...d.demandee, geste, refuse: dernierRefus(this.etat.refus, d.id), ralentis: this.etat.cours?.ralentis ?? [] });
      if (r === null) return this.finir(ecarter(geste, d, dossiers.pjAdulte));
      const seul = dossiers.gens.length === 1;
      reponses.push({ id: d.id, ...(r.issue === "welcome" && !seul && !admetPlusieurs(d.demandee) ? { issue: "refuses", motif: "not_enough" } : r) });
    }
    const r = repondreEnsemble(reponses)!;
    const cible = dossiers.gens.find((d) => d.id === r.id)!;
    const autre = r.issue === "welcome" ? dossiers.gens.find((d) => d.id !== r.id) : undefined;
    const objet = montre && r.issue === "welcome" && estUneEtape(geste) && lu.accessoire ? await this.accessoire(lu.accessoire) : "";
    const fait = dire({
      sorte: "intime", acteur: this.pj, cible: cible.ref, ...(autre ? { autre: autre.ref } : {}), moyen: { cle: geste, nom: objet }, issue: ISSUES[r.issue], seuil: r.motif,
      texte: phraseDeLAvance({ geste, issue: r.issue, motif: r.motif, auteur: this.p.pcName, cible: cible.ref.nom }),
    });
    const suites = await this.suites(geste, r, dossiers.gens, cible);
    return this.finir([fait, ...suites]);
  }

  /** Ce que la réponse laisse : dans la scène, chez les gens, et dans la ville. */
  private async suites(geste: Demandee["geste"], r: { issue: IssueDeLAvance; motif: MotifDeLAvance }, gens: readonly Dossier[], cible: Dossier): Promise<string[]> {
    const { cours } = this.etat;
    if (r.issue === "refuses" || r.issue === "offended") {
      const { cours: _cours, ...sans } = this.etat;
      void _cours;
      this.etat = { ...sans, refus: noter(this.etat.refus, cible.id, geste, this.jour) };
      if (r.issue === "refuses") return [];
      await this.ressentir([{ id: cible.id, cause: r.motif === "insists" ? INTIME_FR.causes.insiste : INTIME_FR.causes.hostile, ressentis: BLESSE }]);
      // Un regard de trop ne vaut pas la garde ; une main, si.
      if (r.motif === "insists" && geste !== "regard" && geste !== "cour") await this.faireSavoir({ kind: "agression", gravity: "mineur", victimId: cible.id, victimLabel: cible.ref.nom, victimeTemoin: true, phrase: INTIME_FR.insiste(cible.ref.nom) });
      return [];
    }
    if (r.issue === "tempers") {
      if (cours && estUneEtape(geste)) this.etat = { ...this.etat, cours: { ...cours, ralentis: [...new Set([...cours.ralentis, geste])] } };
      return [];
    }
    if (cours && estUneEtape(geste)) this.etat = { ...this.etat, cours: { ...cours, etape: geste, heure: this.ici.heure } };
    return this.accueillir(geste, gens);
  }

  /** Un geste accordé, d'où qu'il vienne : ce qu'il change, et qui l'a vu. */
  private async accueillir(geste: Avance, gens: readonly Dossier[]): Promise<string[]> {
    if (geste === "nuit" || geste === "invitation") this.etat = { ...this.etat, cours: { avec: gens.map((d) => d.id), lieu: this.scene.locationId, heure: this.ici.heure, etape: null, ralentis: [] } };
    const touche = TOUCHE[geste];
    const neufs = touche ? gens.filter((d) => !this.etat.touches.some((t) => t.id === d.id && t.geste === geste)) : [];
    for (const d of neufs) this.etat = { ...this.etat, touches: noter(this.etat.touches, d.id, geste, this.jour) };
    const auGrandJour = geste === "contact" || geste === "baiser" || geste === "declaration" || geste === "nuit";
    // Le conjoint qui est là a tout vu : la jalousie n'attend pas la rumeur.
    const blesses = auGrandJour ? gens.flatMap((d) => d.conjoints.filter((c) => this.ici.ids.includes(c.id) && !gens.some((g) => g.id === c.id)).map((c) => ({ ...c, d }))) : [];
    await this.ressentir([...blesses.map((b) => ({ id: b.id, cause: INTIME_FR.causes.jalousie, ressentis: JALOUX })), ...neufs.map((d) => ({ id: d.id, cause: touche!.cause, ressentis: touche!.ressentis }))]);
    const faits: string[] = [];
    if (blesses.length > 0) {
      const noms = new Map((await this.noms(blesses.map((b) => b.id))).map((n) => [n.id, n.noms[0]!]));
      for (const b of blesses) {
        const nom = noms.get(b.id);
        if (nom) faits.push(dire({ sorte: "intime_jalousie", acteur: ref(b.id, nom), cible: b.de === "sien" ? b.d.ref : this.pj, texte: INTIME_FR.jalousie(nom, b.de === "sien" ? b.d.ref.nom : this.p.pcName) }));
      }
    }
    if (auGrandJour && geste !== "contact") for (const d of gens) await this.scandale(d, blesses.find((b) => b.d === d)?.id ?? null);
    return faits;
  }

  /** Ce que la ville pense d'une liaison qu'on a vue : la rumeur au scandale, la garde là où la loi punit ces unions. */
  private async scandale(d: Dossier, trahi: string | null): Promise<void> {
    const ici = usagesDuLieu(this.scene);
    const temoins = this.ici.ids.length - 1 + esquissesIci(this.scene).length;
    if (!ici || temoins < 1 || !this.scene.life) return;
    const punie = unionPunie(this.scene.life.settlement);
    const suite = suiteDUneLiaison(ici.usages, { memeGenre: d.memeGenre, adultere: d.adultere }, punie);
    if (suite !== "scandal" && suite !== "punished") return;
    await this.faireSavoir({ kind: d.adultere ? "trahison" : "profanation", gravity: "mineur", victimId: trahi, victimeTemoin: true, phrase: INTIME_FR.liaison(d.ref.nom) }, true);
    if (suite === "punished") this.scene = (await prisDansLOmbre(this.supabase, { campaignId: this.p.campaignId, pcEntityId: this.p.pcEntityId, sessionEventId: this.p.sessionEventId, scene: this.scene, delit: "forbidden_union", grave: false })).scene;
  }

  private async faireSavoir(f: HautFaitAEcrire, sansLoi = false): Promise<void> {
    const { p, scene } = this;
    if (!p.sessionEventId) return;
    const ou = {
      worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId: scene.locationId,
      hour: this.ici.heure, presentIds: this.ici.ids, anonymousWitnesses: esquissesIci(scene).length,
    };
    await ecrireHautsFaits(this.supabase, ou, [f]);
    // La liaison a son propre délit ; pour le reste, la loi du lieu juge l'acte et ses témoins.
    if (!sansLoi) this.scene = await jugerLesActes(this.supabase, { campaignId: p.campaignId, pcEntityId: p.pcEntityId, sessionEventId: p.sessionEventId, scene, actes: [{ kind: f.kind, gravity: f.gravity, temoins: nombreDeTemoins(ou, f), victimId: f.victimId }] });
  }

  private async ressentir(l: readonly { id: string; cause: string; ressentis: Touche }[]): Promise<void> {
    const { p } = this;
    if (l.length === 0 || !p.sessionEventId) return;
    await appliquerRessentis(this.supabase, {
      worldId: p.worldId, campaignId: p.campaignId, sessionId: await seanceDe(this.supabase, p.sessionEventId), sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId,
      propositions: l.flatMap((x) => x.ressentis.map((r) => ({ npcId: x.id, ...r, cause: x.cause }))), presentIds: this.ici.ids,
    });
  }

  /** Quelqu'un fait le premier pas : seulement ce que cette personne accepterait elle-même, et une fois par jour. */
  async premierPas(id: string): Promise<Suite> {
    // Réglage éteint, personne ne fait d'avances au personnage.
    if (cranDeLIntime((await readReglagesDuRecit(this.supabase, this.p.campaignId)).recit) === null) return this.finir([]);
    const d = (await this.dossiers([id]))?.gens[0];
    if (!d) return this.finir([]);
    const geste = avanceDUnPnj({ ...d.demandee, refuse: dernierRefus(this.etat.refus, id), ralentis: [] }, []);
    // « matin » : on y a regardé, il ne s'est rien passé ; la question ne se repose pas aujourd'hui.
    this.etat = { ...this.etat, osees: noter(this.etat.osees, id, geste ?? "matin", this.jour) };
    if (geste === null) return this.finir([]);
    if (geste !== "regard" && geste !== "cour") this.etat = { ...this.etat, propose: { par: id, geste, lieu: this.scene.locationId, heure: this.ici.heure } };
    return this.finir([this.reponse(d.ref, geste, ["propose"], INTIME_FR.propose(d.ref.nom, geste))]);
  }

  private reponse(qui: Ref, geste: Avance, circonstances: readonly Circonstance[], texte: string, issue?: Issue): string {
    return dire({ sorte: "intime", acteur: qui, cible: this.pj, moyen: { cle: geste, nom: "" }, circonstances, ...(issue ? { issue } : {}), texte });
  }

  private async accepter(id: string, geste: Avance, presents: readonly { id: string; noms: readonly string[] }[]): Promise<Suite> {
    const { propose: _propose, ...sans } = this.etat;
    void _propose;
    this.etat = sans;
    const d = (await this.dossiers([id]))?.gens[0];
    // L'âge a pu changer sur la fiche depuis la proposition : la règle se revérifie.
    if (!d || !d.demandee.adultes) return this.finir([]);
    const nom = presents.find((x) => x.id === id)?.noms[0] ?? d.ref.nom;
    const fait = this.reponse(d.ref, geste, ["repond"], INTIME_FR.accepte(this.p.pcName, nom, geste), "reussite");
    return this.finir([fait, ...(await this.accueillir(geste, [d]))]);
  }

  private decliner(id: string, geste: Avance, presents: readonly { id: string; noms: readonly string[] }[]): Suite {
    const { propose: _propose, ...sans } = this.etat;
    void _propose;
    this.etat = sans;
    const nom = presents.find((x) => x.id === id)?.noms[0];
    return this.finir(nom ? [this.reponse(ref(id, nom), geste, ["repond"], INTIME_FR.decline(this.p.pcName, nom, geste), "echec")] : []);
  }

  /** Le personnage s'arrête : la nuit finit là, et personne n'en veut à personne. */
  private arreter(avec: readonly string[], presents: readonly { id: string; noms: readonly string[] }[]): Suite {
    const { cours, ...sans } = this.etat;
    this.etat = sans;
    const nom = presents.find((x) => x.id === avec[0])?.noms[0];
    return this.finir(nom ? [dire({ sorte: "intime", acteur: this.pj, cible: ref(avec[0]!, nom), moyen: { cle: cours?.etape ?? "nuit", nom: "" }, circonstances: ["arrete"], texte: INTIME_FR.arret(nom) })] : []);
  }

  /** L'accessoire que la phrase nomme, s'il est vraiment dans le sac. */
  private async accessoire(a: NonNullable<IntimeLu["accessoire"]>): Promise<string> {
    const plat = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    const sac = await readInventorySnapshot(this.supabase, this.p.pcEntityId);
    // Un objet des règles se reconnaît à sa clé ; un objet nommé à la main, à ses mots.
    const mots = (sac?.items ?? []).flatMap((i) => ("ref" in i && i.ref ? (i.ref.kind === "rule" ? i.ref.key.split(/[^a-z]+/) : []) : "label" in i ? plat(String(i.label)).split(/[^\p{L}]+/u) : []));
    return [a.cle, ...a.mots].some((m) => mots.includes(m)) ? a.objet : "";
  }

  private async dossiers(ids: readonly string[]): Promise<{ gens: Dossier[]; pjAdulte: boolean } | null> {
    const { supabase, p, scene } = this;
    const { life } = scene;
    if (!life) return null;
    const tous = [...ids, p.pcEntityId];
    const [noms, blocs, attitudes, liens, calendrier] = await Promise.all([
      this.noms(ids),
      listBlocksByTypesForEntities(supabase, tous, ["character", "personality", "infobox"]),
      listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [...ids], targetEntityId: p.pcEntityId }),
      listUnionsOf(supabase, { worldId: p.worldId, entityIds: tous }),
      getCalendar(supabase, p.worldId),
    ]);
    const date = sceneCalendarDate(scene.time.day, calendrier);
    const ageDe = (id: string) => ageFromCharacter(blocs.find((b) => b.entity_id === id && b.block_type === "character")?.data, date);
    const genresDe = (id: string) => gendersFromPronounSets(pronomsDe(id, blocs));
    const miens = genresDe(p.pcEntityId);
    const pjAdulte = estAdulteDIntimite(ageDe(p.pcEntityId), maturiteParDefaut(life.settlement));
    const usages = usagesDuLieu(scene)?.usages ?? null;
    const duPj = conjointsDe(p.pcEntityId, liens);
    const temoins = this.ici.ids.some((id) => !ids.includes(id)) || esquissesIci(scene).length > 0;
    const gens = ids.flatMap((id): Dossier[] => {
      const nom = noms.find((n) => n.id === id)?.noms[0];
      if (!nom) return [];
      const [fiche] = fichesIntimes([{ entityId: id, age: ageDe(id) }], blocs, liens, new Map());
      const personne = personneIntime(life, scene.time.day, fiche!);
      const situation = situationIntimeDe(personne, life.settlement);
      const intimite = zPersonalityBlockData.safeParse(blocs.find((b) => b.entity_id === id && b.block_type === "personality")?.data).data?.intimacy;
      const axes = lireLesAxes(attitudes.find((a) => a.source_entity_id === id)?.axes);
      const siens = genresDe(id);
      const memeGenre = siens.length === 0 || miens.length === 0 ? null : siens.some((g) => miens.includes(g));
      const conjoints = conjointsDe(id, liens);
      const ensemble = conjoints.some((c) => c.avec === p.pcEntityId);
      const autres = conjoints.filter((c) => c.avec !== p.pcEntityId);
      const uni = ensemble ? autres.length > 0 : autres.length > 0 || situation?.etat === "married" || situation?.etat === "couple";
      const unSeulLien = (usages?.couple ?? "one") === "one";
      const genre: Genre = siens.length === 1 ? siens[0]! : "inconnu";
      const duPjAilleurs = duPj.filter((c) => c.avec !== id);
      return [{
        id, ref: ref(id, nom, { genre }), age: personne.age, memeGenre: memeGenre === true, adultere: uni || duPjAilleurs.length > 0,
        conjoints: unSeulLien ? [...autres.map((c) => ({ id: c.avec, de: "sien" as const })), ...duPjAilleurs.map((c) => ({ id: c.avec, de: "pj" as const }))] : [],
        demandee: {
          adultes: pjAdulte && personne.archetype !== "enfant" && estAdulteDIntimite(personne.age, personne.adulte),
          penchants: fiche!.penchants, memeGenre, style: fiche!.style ?? null, uni, ensemble, usages,
          amitie: amitieDansLaScene(scene, id, axes("friendship_hostility")) ?? 0, attirance: axes("attraction_repulsion") ?? 0,
          pudeur: intimite?.modesty ?? 0, engagement: intimite?.commitment ?? 0, temoins,
        },
      }];
    });
    return gens.length === ids.length ? { gens, pjAdulte } : null;
  }
}

/** Les mots de la phrase qui sont un geste de la cour ; les autres n'ont de sens que dans une nuit ouverte, ou devant une proposition. */
const COUR: ReadonlySet<string> = new Set(["regard", "cour", "contact", "baiser", "declaration", "invitation", "nuit"]);
const estUnGeste = (mot: string): mot is Exclude<Demandee["geste"], "approche" | "devetir" | "caresses" | "actes" | "jouissance" | "apres"> => COUR.has(mot);

/** Pas entre deux adultes d'un âge connu : une main ou une embrassade restent ce qu'elles sont, et rien d'autre n'a lieu. */
function ecarter(geste: Avance, d: Dossier, pjAdulte: boolean): string[] {
  if (geste === "regard" || geste === "contact") return [];
  if (!pjAdulte || d.age === null) return [dire({ sorte: "vie_de_maison", texte: INTIME_FR.ageInconnu(pjAdulte ? d.ref.nom : "ton personnage") })];
  return geste === "baiser" ? [] : [dire({ sorte: "vie_de_maison", texte: INTIME_FR.mineur(d.ref.nom) })];
}
