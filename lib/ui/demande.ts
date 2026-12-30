import type { useTranslations } from "next-intl";
import type { ActionPrepareeKind, Declencheur } from "@/src/core/rules/actionPreparee";
import { deDeLOrdre, estUnOrdreDeDeplacement } from "@/src/core/rules/ordreALAllie";
import { RIPOSTE_DU_CONVOQUE } from "@/src/core/rules/pouvoirsDuConvoque";
import { regleQuiAttire, regleQuiRattrape, regleQuiVenge } from "@/src/core/rules/reactionsAuxEvenements";
import { regleQuiSoigne } from "@/src/core/rules/soinDeFin";
import type { FilItem, PendingRequest, QuestionVigilantSolo } from "@/lib/solo/types";
import type { OptionDInitiativeVue, VueCombatJoueur } from "./combatJoueur";
import { idDeReaction, idDeSauvegarde, idDOffre, idDePret } from "./demandesDeReponse";
import type { DeSaisiUi } from "./deDeLaTable";
import type { OffreDuCombat } from "./offresOpportunite";
import type { ReactionDuCombat } from "./offresReaction";
import type { PretDuCombat } from "./pretsTable";
import { lignesARepondre, type FenetreReaction, type QuiReagit } from "./reactions";
import type { ChoixDeDanse, ChoixDuSoin, PlacesDeDanse } from "./reactionTableApi";
import { estDeConcentration, estUnTest, type DemandeSauvegarde } from "./sauvegardes";

/**
 * V4-202 — « la demande » (specs/grammaire-des-mecaniques.md §2.1) : le type commun de toute question que le jeu
 * pose à quelqu'un hors de son propre geste, et les conversions depuis les vues que les écrans lisent déjà.
 * Pur : aucune requête (docs/CABLAGE.md C1), aucun dé (règle 8), aucune donnée ajoutée à ce que le serveur a
 * filtré (règle 5). `CarteDeDemande` rend ce type ; l'appelant garde l'envoi, avec les routes d'aujourd'hui.
 */

export type GenreDeCarte = "sauvegarde" | "test" | "initiative" | "reaction" | "opportunite" | "pret" | "chute" | "vigilant" | "jet";

/** Qui regarde la demande : elle se dit « ton allonge » à la joueuse, « l'allonge de Brann » au MJ. */
export type VueDeLaDemande = "mj" | "joueuse";

export type TraducteurDeDemande = ReturnType<typeof useTranslations<"demande">>;

export interface OptionDeDemande {
  cle: string;
  libelle: string;
  /** Un complément à droite du libellé (« 4,5 m »). */
  detail?: string;
  /** Ce qu'elle retire de la réserve de dés du choix. */
  cout?: number;
  /** La raison pour laquelle elle est grisée, déjà traduite. */
  refus?: string | null;
}

/** Une rangée de pastilles à trancher avant de répondre (une cible, un effet, une place). */
export interface ChoixDeDemande {
  cle: string;
  libelle: string;
  options: OptionDeDemande[];
  /** Coché à l'ouverture. */
  defaut: string[];
  /** Combien d'options à la fois ; à 1, en choisir une remplace l'autre. */
  max: number;
  /** Vrai : on peut tout décocher. */
  facultatif: boolean;
  /** Les dés que les options cochées dépensent (l'Attaque sournoise). */
  reserve?: { des: number; faces: number };
  /** Ne se montre que si cette option d'un autre choix est cochée. */
  si?: { choix: string; option: string };
}

export interface ReponseDeDemande {
  cle: string;
  /** Le verbe de la règle (§4) : « Frapper », « Utiliser », « Lancer ». */
  libelle: string;
  detail?: string;
  /** La raison pour laquelle elle est grisée, déjà traduite. */
  refus?: string | null;
}

/** Ce que la table peut saisir au lieu de laisser le serveur lancer : `pour` dit quelle réponse part avec. */
export type VraiDeDeDemande =
  /** Le ou les dés nus ; le serveur ajoute le reste. */
  | { genre: "nu"; pour: string; faces: number; nombre: number; /** Seulement si cette option est cochée (la danse qui frappe). */ si?: { choix: string; option: string } }
  /** Un d20, modificateur inclus ou non. */
  | { genre: "d20"; pour: string }
  /** Le total de plusieurs dés. */
  | { genre: "total"; pour: string; min: number; max: number };

export interface VueDeDemande {
  /** Stable d'un rendu à l'autre. */
  id: string;
  /** Étage 1 : le genre et la personne concernée. `null` : la seule personne possible (le solo). */
  genre: GenreDeCarte;
  qui: string | null;
  /** Étage 2 : ce qui est en jeu, en une phrase. */
  phrase: string;
  detail: string | null;
  /** Le jet dont il est question, quand le serveur le montre (« Total 17 · touche », « DD 13 »). */
  jet: string | null;
  /** Le serveur sait que répondre changerait l'issue ; `false` : il ne sait pas, ou non. */
  changeraitLIssue: boolean;
  choix: ChoixDeDemande[];
  /** Étage 3, à gauche. Plusieurs : une par cible ou par place. */
  reponses: ReponseDeDemande[];
  /** Les autres issues, en retrait (« Se pose sans dommage », « Continuer »). */
  autres: ReponseDeDemande[];
  /** Étage 3, à droite. */
  renoncer: ReponseDeDemande | null;
  /** Étage 4. */
  vraiDe: VraiDeDeDemande | null;
  /** La réponse donnée : la carte ne garde que cette pastille (le fil du solo). */
  repondue: string | null;
}

/** Ce que la carte rend à l'appelant. `choix` : les options cochées, seulement celles des rangées visibles. */
export interface ReponseChoisie {
  cle: string;
  choix: Record<string, string[]>;
  vraiDe?: VraiDeSaisi;
}
export type VraiDeSaisi = { genre: "nu"; des: DeSaisiUi[] } | { genre: "d20"; natural: number; modificateurInclus: boolean } | { genre: "total"; total: number };

/** Les clés de réponse, pour que l'appelant ne compare jamais un libellé. */
export const REPONSE = {
  agir: "agir",
  passer: "passer",
  plusTard: "plus_tard",
  garder: "garder",
  annuler: "annuler",
  accepter: "accepter",
  poser: "poser",
  continuer: "continuer",
  sansJet: "sans_jet",
} as const;

type Coches = Readonly<Record<string, readonly string[]>>;

const BASE = { detail: null, jet: null, changeraitLIssue: false, choix: [], autres: [], vraiDe: null, repondue: null } satisfies Partial<VueDeDemande>;
const metres = (n: number) => `${String(n).replace(".", ",")} m`;
const passer = (t: TraducteurDeDemande): ReponseDeDemande => ({ cle: REPONSE.passer, libelle: t("mots.passer") });
const plusTard = (t: TraducteurDeDemande): ReponseDeDemande => ({ cle: REPONSE.plusTard, libelle: t("mots.plusTard") });
const agir = (libelle: string): ReponseDeDemande => ({ cle: REPONSE.agir, libelle });
/** Le d20 d'une attaque offerte : un dé nu, le serveur ajoute le bonus et lance les dégâts. */
const D20_NU = { genre: "nu", pour: REPONSE.agir, faces: 20, nombre: 1 } satisfies VraiDeDeDemande;

// ---------------------------------------------------------------- la mécanique des choix

export const cochesDeDepart = (choix: readonly ChoixDeDemande[]): Record<string, string[]> => Object.fromEntries(choix.map((c) => [c.cle, [...c.defaut]]));

const seMontre = (x: { si?: { choix: string; option: string } }, coches: Coches) => !x.si || (coches[x.si.choix] ?? []).includes(x.si.option);

export function choixVisibles(choix: readonly ChoixDeDemande[], coches: Coches): ChoixDeDemande[] {
  return choix.filter((c) => seMontre(c, coches));
}

/** Le vrai dé à proposer pour ces options, ou `null`. */
export function vraiDeOffert(demande: Pick<VueDeDemande, "vraiDe">, coches: Coches): VraiDeDeDemande | null {
  const v = demande.vraiDe;
  return v && (v.genre !== "nu" || seMontre(v, coches)) ? v : null;
}

export type RefusDOption = { genre: "raison"; texte: string } | { genre: "maximum" } | { genre: "des" };

/** Chaque option, cochée ou grisée avec sa raison, et les dés qui restent. Cosmétique : le serveur revérifie. */
export function etatDuChoix(choix: ChoixDeDemande, cochees: readonly string[]): { reste: number | null; options: (OptionDeDemande & { cochee: boolean; grisee: RefusDOption | null })[] } {
  const reste = choix.reserve ? choix.reserve.des - choix.options.filter((o) => cochees.includes(o.cle)).reduce((s, o) => s + (o.cout ?? 0), 0) : null;
  return {
    reste,
    options: choix.options.map((o) => {
      const cochee = cochees.includes(o.cle);
      let grisee: RefusDOption | null = null;
      if (!cochee) {
        if (o.refus) grisee = { genre: "raison", texte: o.refus };
        else if (choix.max > 1 && cochees.length >= choix.max) grisee = { genre: "maximum" };
        else if (reste !== null && (o.cout ?? 0) > reste) grisee = { genre: "des" };
      }
      return { ...o, cochee, grisee };
    }),
  };
}

export function basculer(choix: ChoixDeDemande, cochees: readonly string[], cle: string): string[] {
  if (cochees.includes(cle)) return choix.facultatif || cochees.length > 1 ? cochees.filter((c) => c !== cle) : [...cochees];
  return choix.max === 1 ? [cle] : [...cochees, cle];
}

/** Les choix qui partent : une rangée cachée ne dit rien, même si elle a été cochée avant. */
export function choixARendre(choix: readonly ChoixDeDemande[], coches: Coches): Record<string, string[]> {
  return Object.fromEntries(choixVisibles(choix, coches).map((c) => [c.cle, [...(coches[c.cle] ?? [])]]));
}

// ---------------------------------------------------------------- à la table

export function demandeDeSauvegarde(d: DemandeSauvegarde, qui: string | null, t: TraducteurDeDemande): VueDeDemande {
  const test = estUnTest(d);
  return {
    ...BASE,
    id: idDeSauvegarde(d),
    genre: test ? "test" : "sauvegarde",
    qui,
    phrase: test || estDeConcentration(d) ? d.label : t("phrases.resiste", { label: d.label }),
    // Le libellé du serveur porte presque toujours le DD ; on ne le dit pas deux fois.
    jet: /\bDD\b/.test(d.label) ? null : t("phrases.dd", { dd: d.dc }),
    reponses: [agir(t("verbes.lancer"))],
    renoncer: plusTard(t),
    vraiDe: { genre: "d20", pour: REPONSE.agir },
  };
}

export function demandeDInitiative(p: { combatId: string; qui: string | null; options: readonly OptionDInitiativeVue[] }, t: TraducteurDeDemande): VueDeDemande {
  return {
    ...BASE,
    id: `ini:${p.combatId}`,
    genre: "initiative",
    qui: p.qui,
    phrase: t("phrases.initiative"),
    choix: p.options.length > 0 ? [{ cle: "options", libelle: t("choix.initiative"), options: p.options.map((o) => ({ cle: o.cle, libelle: o.libelle })), defaut: [], max: p.options.length, facultatif: true }] : [],
    reponses: [agir(t("verbes.lancer"))],
    renoncer: plusTard(t),
    vraiDe: { genre: "d20", pour: REPONSE.agir },
  };
}

const RAISONS_CONNUES = ["no_poisoner_kit", "target_too_large", "too_many", "not_enough_dice", "table"] as const;
type RaisonConnue = (typeof RAISONS_CONNUES)[number];
const estConnue = (code: string): code is RaisonConnue => (RAISONS_CONNUES as readonly string[]).includes(code);

/** L'identifiant d'une ligne de fenêtre, et son retour : l'appelant répond avec `index`. */
export const idDeLigneDeFenetre = (fenetreId: string, index: number) => `fen:${fenetreId}:${index}`;

/** Une réaction à un jet (V3.1-161) : une demande par ligne qui me revient. Le MJ a en plus « Continuer ». */
export function demandesDeFenetre(f: FenetreReaction, moi: QuiReagit, t: TraducteurDeDemande): VueDeDemande[] {
  return lignesARepondre([f], moi).map(({ index, choix: ligne }) => {
    const choix: ChoixDeDemande[] = [];
    const paires = (liste: readonly { id: string; nom: string }[]) => liste.map((c) => ({ cle: c.id, libelle: c.nom }));
    if (ligne.cunning) {
      const { max, des, options, secondeCible } = ligne.cunning;
      choix.push({
        cle: "frappes",
        libelle: t("choix.frappes", { max }),
        options: options.map((o) => ({ cle: o.id, libelle: o.nom, cout: o.cout, refus: o.refus === null ? null : estConnue(o.refus) ? t(`refus.${o.refus}`) : o.refus })),
        defaut: [],
        max,
        facultatif: true,
        reserve: { des, faces: 6 },
      });
      if (secondeCible) choix.push({ cle: "seconde", libelle: t("choix.secondeCible"), options: paires(secondeCible), defaut: [], max: 1, facultatif: true, si: { choix: "frappes", option: "trip" } });
    }
    const autres = ligne.autres_cibles ?? [];
    if (autres.length > 0) {
      choix.push({ cle: "cible", libelle: t(ligne.autres_allies ? "choix.allieOrdonne" : "choix.autreCible"), options: paires(autres), defaut: [autres[0]!.id], max: 1, facultatif: false });
    }
    // V4-197 (Échappatoire brumeuse) : ce qui suit la téléportation, ou rien.
    if (ligne.options_apres?.length) choix.push({ cle: "apres", libelle: t("choix.apres"), options: paires(ligne.options_apres), defaut: [], max: 1, facultatif: true });
    return {
      ...BASE,
      id: idDeLigneDeFenetre(f.id, index),
      genre: "reaction",
      qui: ligne.actor_label,
      phrase: t("phrases.reactionAuJet", { regle: ligne.label, jet: f.label }),
      jet: jetDeLaFenetre(f, t),
      changeraitLIssue: ligne.changes_outcome === true,
      choix,
      reponses: [agir(t("verbes.utiliser"))],
      autres: moi.isMj ? [{ cle: REPONSE.continuer, libelle: t("verbes.continuer") }] : [],
      renoncer: passer(t),
    };
  });
}

const jetDeLaFenetre = ({ view: { total, outcome } }: FenetreReaction, t: TraducteurDeDemande) => (outcome ? t("phrases.totalIssue", { total, issue: outcome }) : t("phrases.total", { total }));

/** V4-203 : une fenêtre où le MJ n'a plus de ligne. Il voit qui on attend, et peut continuer sans attendre. */
export function demandeDAttente(f: FenetreReaction, t: TraducteurDeDemande): VueDeDemande {
  const attendus = f.choices.filter((_, index) => f.answers[String(index)] === undefined).map((c) => c.actor_label);
  return {
    ...BASE,
    id: `fen:${f.id}:attente`,
    genre: "reaction",
    qui: null,
    phrase: attendus.length > 0 ? t("phrases.fenetreAttente", { jet: f.label, noms: [...new Set(attendus)].join(", ") }) : f.label,
    jet: jetDeLaFenetre(f, t),
    reponses: [{ cle: REPONSE.continuer, libelle: t("verbes.continuer") }],
    renoncer: plusTard(t),
  };
}

export function demandeDOpportunite(o: OffreDuCombat, vue: VueDeLaDemande, t: TraducteurDeDemande): VueDeDemande {
  return {
    ...BASE,
    id: idDOffre(o),
    genre: "opportunite",
    qui: o.attaquant,
    phrase: t("phrases.opportunite", { vue, partant: o.partant, attaquant: o.attaquant }),
    detail: t("details.reaction"),
    reponses: [agir(t("verbes.frapper"))],
    renoncer: passer(t),
    vraiDe: D20_NU,
  };
}

/** Ce que l'offre demande en plus, lu une fois à l'ouverture par l'appelant (`placesDeDanse`, `candidatsDuSoin`). */
export interface ComplementDeReaction {
  danse?: PlacesDeDanse | null;
  soin?: ChoixDuSoin | null;
}

/** V4-203 : ce que l'offre demande de lire avant de s'afficher, ou rien. */
export function complementALire(regle: string): "danse" | "soin" | null {
  if (regleQuiSoigne(regle) !== null) return "soin";
  return regle === "counterspell" || regleQuiAttire(regle) !== null || regleQuiRattrape(regle) !== null || regleQuiVenge(regle) !== null || regle === RIPOSTE_DU_CONVOQUE ? null : "danse";
}

/** Une réaction à un événement (V4-109) ; sans candidats lus, le soin de fin propose la créature d'origine. */
export function demandeDeReaction(r: ReactionDuCombat, vue: VueDeLaDemande, complement: ComplementDeReaction, t: TraducteurDeDemande): VueDeDemande {
  const { source, reacteur, regle } = r;
  const v = { vue, source, reacteur };
  const commun = { ...BASE, id: idDeReaction(r), genre: "reaction" as const, qui: reacteur, renoncer: passer(t) };
  const { danse, soin } = complement;
  if (regle === "counterspell") return { ...commun, phrase: t("phrases.contresort", v), detail: t("details.contresort"), reponses: [agir(t("verbes.contrer"))] };
  if (regleQuiSoigne(regle) !== null) {
    const candidats = soin?.candidats.length ? soin.candidats : [{ id: r.sourceId, label: source }];
    return {
      ...commun,
      phrase: soin ? t("phrases.soin", { ...v, pv: soin.montant }) : t("phrases.soinSansMontant", v),
      detail: t("details.soin"),
      choix: [{ cle: "soigne", libelle: t("choix.soigne"), options: candidats.map((c) => ({ cle: c.id, libelle: c.label })), defaut: [candidats.some((c) => c.id === r.sourceId) ? r.sourceId : candidats[0]!.id], max: 1, facultatif: false }],
      reponses: [agir(t("verbes.soigner"))],
      // Sans réponse, la créature cochée est soignée quand même (la règle) : on ne « passe » pas, on répond plus tard.
      renoncer: plusTard(t),
    };
  }
  if (regleQuiAttire(regle) !== null) return { ...commun, phrase: t("phrases.attirer", v), detail: t("details.attirer"), reponses: [agir(t("verbes.attirer"))] };
  if (regleQuiRattrape(regle) !== null) return { ...commun, phrase: t("phrases.rattraper", v), detail: t("details.rattraper"), reponses: [agir(t("verbes.relever"))] };

  // V4-258 (Riposte rageuse) : la créature convoquée frappe qui l'a blessée, ou s'avance vers cette créature ; dés du serveur.
  if (regle === RIPOSTE_DU_CONVOQUE) return { ...commun, phrase: t("phrases.riposteDeConvoque", v), detail: t("details.riposteDeConvoque"), reponses: [agir(t("verbes.riposter"))] };

  // V4-197 (Vengeance aveuglante) : relever la créature avant son jet contre la mort, puis l'éclat autour d'elle.
  if (regleQuiVenge(regle) !== null) return { ...commun, phrase: t("phrases.venger", v), detail: t("details.venger"), reponses: [agir(t("verbes.relever"))] };

  const deplacement = estUnOrdreDeDeplacement(regle);
  if (danse) {
    return {
      ...commun,
      phrase: deplacement ? t("phrases.ordreSeReplacer", v) : t("phrases.danse", v),
      detail: deplacement ? t("details.ordre") : t("details.danse"),
      choix: choixDeLaDanse(danse, source, t),
      reponses: [agir(deplacement ? t("verbes.seReplacer") : t("verbes.danser"))],
      // Aux vrais dés, seule la danse qui frappe attend un d20.
      vraiDe: danse.frappe ? { ...D20_NU, si: { choix: "frapper", option: "oui" } } : null,
    };
  }
  if (deplacement) return { ...commun, phrase: t("phrases.ordreSeReplacer", v), detail: t("details.ordre"), reponses: [agir(t("verbes.seReplacer"))] };
  const faces = deDeLOrdre(regle);
  if (faces !== null) return { ...commun, phrase: t("phrases.ordreFrapper", { ...v, faces }), detail: t("details.ordre"), reponses: [agir(t("verbes.frapper"))], vraiDe: D20_NU };
  return { ...commun, phrase: t("phrases.represailles", v), detail: t("details.reaction"), reponses: [agir(t("verbes.frapper"))], vraiDe: D20_NU };
}

function choixDeLaDanse(d: PlacesDeDanse, source: string, t: TraducteurDeDemande): ChoixDeDemande[] {
  const suites = d.allies
    .flatMap((a) => a.places.filter((q) => q.cle !== "rester").map((q) => ({ cle: `${a.id}|${q.cle}`, libelle: `${a.label}, ${q.label.charAt(0).toLowerCase()}${q.label.slice(1)}`, detail: metres(q.metres) })))
    .slice(0, 6);
  const choix: ChoixDeDemande[] = [
    {
      cle: "barde",
      libelle: t("choix.place"),
      options: d.barde.map((q) => ({ cle: q.cle, libelle: q.label, ...(q.metres > 0 ? { detail: metres(q.metres) } : {}) })),
      defaut: [d.barde.find((q) => q.cle === "ecarter")?.cle ?? d.barde[0]!.cle],
      max: 1,
      facultatif: false,
    },
  ];
  if (suites.length > 0) choix.push({ cle: "allie", libelle: t("choix.entrainer"), options: suites, defaut: [], max: 1, facultatif: true });
  if (d.frappe) choix.push({ cle: "frapper", libelle: t("choix.frappeAMainsNues"), options: [{ cle: "oui", libelle: t("choix.frapperDAbord", { source }) }], defaut: ["oui"], max: 1, facultatif: true });
  return choix;
}

/** Les choix de la carte vers le corps que `POST …/reaction` attend. */
export function danseChoisie(choix: Readonly<Record<string, readonly string[]>>): ChoixDeDanse {
  const [id, cle] = (choix.allie?.[0] ?? "").split("|");
  return { barde: choix.barde?.[0] ?? "rester", allie: id && cle ? { id, cle } : null, ...(choix.frapper?.includes("oui") ? { frapper: true } : {}) };
}

export function demandeDePret(p: PretDuCombat, cible: string, t: TraducteurDeDemande): VueDeDemande {
  return {
    ...BASE,
    id: idDePret(p),
    genre: "pret",
    qui: p.holder,
    phrase: t("phrases.pret", { nom: p.holder, cible, action: t(`actionPrete.${p.action satisfies ActionPrepareeKind}`), declencheur: t(`declencheur.${p.declencheur satisfies Declencheur}`) }),
    reponses: [agir(verbeDePret(p.action, t))],
    renoncer: { cle: REPONSE.garder, libelle: t("mots.garderPrete") },
  };
}

const verbeDePret = (action: ActionPrepareeKind, t: TraducteurDeDemande) => t(action === "attaque" ? "verbes.frapper" : action === "sort" ? "verbes.liberer" : "verbes.reculer");

export function demandeDeChute(c: { id: string; label: string; metres: number; des: number }, vue: VueDeLaDemande, t: TraducteurDeDemande): VueDeDemande {
  const m = String(c.metres).replace(".", ",");
  return {
    ...BASE,
    id: `chute:${c.id}:${c.metres}`,
    genre: "chute",
    qui: c.label,
    phrase: c.des > 0 ? t("phrases.chute", { vue, nom: c.label, m, des: c.des }) : t("phrases.chuteSansDegats", { vue, nom: c.label, m }),
    reponses: [agir(c.des > 0 ? t("verbes.lancerDes", { des: c.des }) : t("verbes.tomber"))],
    autres: vue === "mj" ? [{ cle: REPONSE.poser, libelle: t("verbes.sePoser") }] : [],
    renoncer: plusTard(t),
    vraiDe: c.des > 0 ? { genre: "total", pour: REPONSE.agir, min: c.des, max: c.des * 6 } : null,
  };
}

type VigilantDeLaTable = NonNullable<Extract<VueCombatJoueur, { kind: "ok" }>["vigilant"]>;

/** L'échange du don Vigilant à la table : la demande reçue d'abord, sinon ma propre offre, sinon rien. */
export function demandeDeVigilant(v: VigilantDeLaTable, moi: string | null, vue: VueDeLaDemande, t: TraducteurDeDemande): VueDeDemande | null {
  const { demande, offre } = v;
  if (demande) {
    return {
      ...BASE,
      id: `vig:demande:${demande.de.id}`,
      genre: "vigilant",
      qui: moi,
      phrase: t("phrases.vigilantRecue", { vue, qui: moi ?? "", nom: demande.de.label, moi: demande.monInitiative ?? "?", rang: demande.de.initiative ?? "?" }),
      reponses: [{ cle: REPONSE.accepter, libelle: t("verbes.echanger") }],
      renoncer: passer(t),
    };
  }
  if (!offre) return null;
  const id = `vig:offre:${offre.ligneId}:${offre.attente?.id ?? ""}`;
  if (offre.attente) return { ...BASE, id, genre: "vigilant", qui: moi, phrase: t("phrases.vigilantAttente", { nom: offre.attente.label }), reponses: [], renoncer: { cle: REPONSE.annuler, libelle: t("mots.annuler") } };
  return {
    ...BASE,
    id,
    genre: "vigilant",
    qui: moi,
    phrase: phraseDeVigilant(offre.monInitiative, vue, moi ?? "", t),
    reponses: offre.partenaires.map((p) => ({ cle: p.id, libelle: p.label, detail: vue === "joueuse" && p.pnj && !p.neutralise ? t("details.rangMj", { rang: p.initiative }) : String(p.initiative), refus: p.neutralise ? t("refus.neutralise") : null })),
    renoncer: passer(t),
  };
}

const phraseDeVigilant = (rang: number | null, vue: VueDeLaDemande, qui: string, t: TraducteurDeDemande) => (rang === null ? t("phrases.vigilantSansRang", { vue, qui }) : t("phrases.vigilant", { vue, qui, rang }));

// ---------------------------------------------------------------- en solo, dans le fil

export type OffreDuFil = Extract<FilItem, { kind: "opportunity_offer" | "event_reaction_offer" | "ready_offer" }>;

export function demandeDuFil(item: OffreDuFil, t: TraducteurDeDemande): VueDeDemande {
  const commun = { ...BASE, id: `fil:${item.id}`, qui: null };
  if (item.kind === "opportunity_offer") {
    return {
      ...commun,
      genre: "opportunite",
      phrase: t("phrases.opportunite", { vue: "joueuse", partant: item.pnjLabel, attaquant: "" }),
      reponses: [agir(t("verbes.frapper"))],
      renoncer: passer(t),
      repondue: item.etat === "en_attente" ? null : t(item.etat === "frappe" ? "repondues.frappe" : "repondues.passe"),
    };
  }
  if (item.kind === "event_reaction_offer") {
    const nom = item.pnjLabel;
    const cible = item.cible ?? "";
    const textes = {
      contresort: { phrase: t("fil.contresort", { nom, sort: item.sort ?? t("fil.unSort"), regle: item.label }), verbe: t("verbes.contrer") },
      represailles: { phrase: t("fil.represailles", { nom, regle: item.label }), verbe: t("verbes.frapper") },
      rattrapage: { phrase: t("fil.rattrapage", { cible, regle: item.label }), verbe: t("verbes.relever") },
      branches: { phrase: t("fil.branches", { nom, regle: item.label }), verbe: t("verbes.attirer") },
    }[item.reaction];
    return {
      ...commun,
      genre: "reaction",
      phrase: textes.phrase,
      reponses: [agir(textes.verbe)],
      renoncer: passer(t),
      repondue: item.etat === "en_attente" ? null : t(item.etat === "reagi" ? "repondues.reagi" : "repondues.passe"),
    };
  }
  const nom = item.pnjLabel;
  return {
    ...commun,
    genre: "pret",
    phrase: item.action === "recul" ? t("fil.pretRecul", { nom }) : item.action === "sort" && item.sort ? t("fil.pretSort", { nom, sort: item.sort }) : t("fil.pret", { nom }),
    // Une réponse par cible atteinte à cet instant ; un recul vise qui l'a déclenché.
    reponses: item.action === "recul" ? [{ cle: item.pnjParticipantId, libelle: t("verbes.reculer") }] : item.cibles.map((c) => ({ cle: c.id, libelle: c.label })),
    renoncer: { cle: REPONSE.garder, libelle: t("mots.garderPrete") },
    repondue: item.etat === "en_attente" ? null : item.etat === "garde" ? t("repondues.gardee") : item.action === "recul" ? t("repondues.recule") : t("repondues.vise", { nom: item.cibleLabel ?? "" }),
  };
}

/** Après un coup qui arrête le PNJ (V4-197) : où finir le demi-déplacement. « Rester au contact » en fait partie. */
export function demandeDePlace(p: { id: string; faits: readonly string[]; places: readonly { cle: string; label: string; metres: number }[] }, t: TraducteurDeDemande): VueDeDemande {
  return {
    ...BASE,
    id: `place:${p.id}`,
    genre: "opportunite",
    qui: null,
    phrase: [...p.faits, t("fil.place")].join(" "),
    reponses: p.places.map((q) => ({ cle: q.cle, libelle: q.label, ...(q.metres > 0 ? { detail: metres(q.metres) } : {}) })),
    renoncer: null,
  };
}

export function demandeDeVigilantSolo(q: QuestionVigilantSolo, t: TraducteurDeDemande): VueDeDemande {
  return {
    ...BASE,
    id: "vig:solo",
    genre: "vigilant",
    qui: null,
    phrase: phraseDeVigilant(q.monInitiative, "joueuse", "", t),
    reponses: q.partenaires.map((p) => ({ cle: p.id, libelle: p.label, detail: String(p.initiative), refus: p.neutralise ? t("refus.neutralise") : null })),
    renoncer: passer(t),
  };
}

/** Le jet que le tour attend. `montrerIssue` coupé, le DD se tait (V3.2-20) : c'est le récit qui dira. */
export function demandeDeJet(d: PendingRequest, montrerIssue: boolean, t: TraducteurDeDemande): VueDeDemande {
  const commun = { ...BASE, id: `jet:${d.kind}:${d.action_id}`, genre: "jet" as const, qui: null, phrase: d.what };
  if (d.inspiration_offer) {
    return { ...commun, detail: t("details.inspiration"), jet: t("phrases.total", { total: d.inspiration_offer.total }), reponses: [agir(t("verbes.relancer"))], renoncer: passer(t) };
  }
  const attaque = d.kind === "weapon_attack";
  const test = d.kind === "skill_check" || d.kind === "ability_check" || d.kind === "saving_throw";
  return {
    ...commun,
    // V4-229 : ce que la personne dit en hésitant se lit avec la demande.
    ...(d.influence?.replique ? { detail: d.influence.replique } : {}),
    jet: montrerIssue && d.dc !== null ? t(attaque ? "phrases.ca" : "phrases.dd", { dd: d.dc }) : null,
    reponses: [agir(t("verbes.lancer"))],
    // Le tour attend ce jet : on ne le remet pas, mais une phrase mal classée se joue sans dé (V3.2-24).
    // V4-230 : devant quelqu'un qui hésite à répondre, on n'insiste pas, et cela ne coûte pas de tour.
    renoncer: test ? { cle: REPONSE.sansJet, libelle: t(d.influence?.sujet !== undefined ? "mots.nePasInsister" : "mots.sansJet") } : null,
  };
}
