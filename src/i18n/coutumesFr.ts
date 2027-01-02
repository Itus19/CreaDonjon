import type { GesteDeFoiEnVue } from "./foiEnVueFr";
import type { Cran, Pratique } from "@/src/core/worldgen/coutumes";
import type { EN_JEU, Manquement, SuiteDuManquement } from "@/src/core/worldgen/coutumesEnVille";
import { NOUVELLES_VALEURS, type NouvelleValeur } from "@/src/core/worldgen/valeurs";
import type { Fete } from "@/src/core/worldgen/culture/fetes";
import type { GesteDHospitalite } from "@/src/core/worldgen/culture/peuple";
import type { Tenue } from "@/src/core/worldgen/culture/tenue";
import type { GesteDeTenue, TenueDuPersonnage } from "@/src/core/rules/tenue";
import { GESTE_DE_FETE_FR, HOSPITALITE_FR, MATIERE_FR, nomDeLaFete } from "./cultureFr";

/**
 * V4-271 — les coutumes en partie, en phrases. Aucun nombre, aucun corps
 * décrit : la tenue se dit par l'habit. `mature` coupé, les mêmes faits se
 * disent sans nommer la nudité (`specs/societes.md` §1.13).
 */

/** Toutes les pratiques, à l'infinitif : le bloc « Ville » du MJ les liste, le jeu n'en dit que celles qui se voient. */
export const PRATIQUE_FR: Record<Pratique, string> = {
  kill_kin: "tuer l'un des siens", kill_stranger: "tuer une personne de passage", kill_yielding: "tuer qui se rend", blood_feud: "venger soi-même un mort", duel: "vider une querelle par les armes",
  torture_truth: "faire parler par la douleur", torture_show: "supplicier en public", strike: "frapper quelqu'un", bear_arms: "porter une arme en ville", enslave: "tenir quelqu'un en servitude",
  trophies: "garder un trophée pris sur un corps", kill_beast: "tuer une bête sans besoin", fell_tree: "abattre un arbre vif",
  steal: "voler", trespass: "entrer chez quelqu'un sans invitation", vandalise: "saccager", break_oath: "manquer à sa parole", betray: "trahir les siens", lie_kin: "mentir à l'un des siens",
  lie_stranger: "mentir à qui passe", haggle: "marchander", usury: "prêter à intérêt", beg: "mendier", foreign_tongue: "parler une autre langue en public", blaspheme: "parler contre les dieux", magic_in_public: "lancer un sort devant tout le monde",
  nude_bathing: "se baigner sans vêtement", public_nudity: "aller sans vêtement dans la rue", bare_head: "aller tête nue", veiled_face: "cacher son visage", body_marks: "montrer des marques sur sa peau",
  forbidden_meat: "manger la bête interdite", drunkenness: "être ivre en public", break_fast: "manger un jour de jeûne", eat_sapient: "manger un être pensant", refuse_shared_meal: "refuser le repas offert",
  bury: "mettre ses morts en terre", burn: "brûler ses morts", expose: "exposer ses morts à l'air libre", keep_home: "garder ses morts chez soi", touch_dead: "toucher un corps sans en avoir la charge",
  disturb_dead: "ouvrir une tombe", raise_dead: "rappeler un mort à la vie", speak_with_dead: "faire parler un mort", animate_dead: "relever un corps sans âme",
  refuse_shelter: "refuser le toit à qui le demande", harm_guest: "nuire à qui vous reçoit", blood_price: "payer le prix du sang",
  work_on_rest_day: "travailler ou vendre un jour chômé", skip_feast: "se tenir à l'écart d'une fête", wed_outsider: "s'unir hors de son peuple",
  prevent_birth: "prendre des remèdes pour ne pas avoir d'enfant", end_pregnancy: "interrompre une grossesse", entrust_child: "confier son enfant à d'autres", abandon_child: "abandonner un enfant",
};
/** Les mêmes, quand la partie ne veut pas de contenus matures. */
const SOBRE: Partial<Record<Pratique, string>> = { public_nudity: "sortir sans s'habiller", nude_bathing: "se baigner comme les gens d'ici", eat_sapient: "manger ce qu'on ne mange pas", animate_dead: "relever un corps", torture_show: "punir en public", end_pregnancy: "ne pas garder un enfant à naître" };
const enMots = (p: Pratique, mature: boolean): string => (mature ? undefined : SOBRE[p]) ?? PRATIQUE_FR[p];
/** Une pratique dite sans rien de cru : pour un écran qui ne connaît pas le réglage de la partie. */
export const pratiqueSobre = (p: Pratique): string => enMots(p, false);
const Maj = (s: string): string => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

export const CRAN_FR: Record<Cran, string> = { due: "attendu", accepted: "admis", private: "affaire privée", frowned: "mal vu", shunned: "mis au ban", punished: "puni", unthinkable: "impensable" };
export function phraseDeLaCoutume(c: { pratique: Pratique; cran: Cran }, mature = true): string {
  const x = enMots(c.pratique, mature);
  if (c.pratique === "refuse_shelter" && c.cran !== "accepted" && c.cran !== "private") return `Ici, on ne refuse pas le toit à qui le demande${c.cran === "frowned" ? "" : c.cran === "shunned" ? " : qui le fait se met au ban" : " : c'est une faute grave"}.`;
  switch (c.cran) {
    case "due": return `Ici, chacun doit ${x}.`;
    case "accepted": return `Ici, ${x} ne surprend personne.`;
    case "private": return `Ici, ${x} ne regarde que soi.`;
    case "frowned": return `${Maj(x)} est mal vu.`;
    case "shunned": return `${Maj(x)} ferme les portes : on ne traite plus avec qui le fait.`;
    case "punished": return `${Maj(x)} se paie devant la loi.`;
    case "unthinkable": return `${Maj(x)}, personne ici n'imagine qu'on puisse le faire.`;
  }
}

/** Les valeurs d'une ville en mots, du côté − puis du côté +, accordés à « ville » ; jamais un nombre. */
const VALEUR_FR: Record<NouvelleValeur, readonly [string, string]> = {
  modesty: ["pudique", "à l'aise avec le corps"], law: ["attachée à l'arrangement", "attachée à la loi écrite"], oath: ["intéressée", "fidèle à la parole donnée"], kinship: ["individuelle", "attachée aux maisons"],
  candour: ["rusée", "franche"], decorum: ["sans façons", "à cheval sur les formes"], merriment: ["austère", "réjouie"], labour: ["portée au loisir", "travailleuse"], craft: ["utilitaire", "éprise de bel ouvrage"],
  commerce: ["dédaigneuse du négoce", "fière de son négoce"], nature: ["rude avec la terre", "ménagère de la terre"], knowledge: ["méfiante du savoir", "curieuse du savoir"], rank: ["égalitaire", "attachée au rang"],
  eloquence: ["laconique", "éloquente"], sacrifice: ["prudente", "prête au sacrifice"], ancestors: ["tournée vers les vivants", "proche de ses morts"], purity: ["indifférente à la souillure", "réglée par le pur et l'impur"], concord: ["querelleuse", "éprise de concorde"],
};
/** Les valeurs les plus marquées (cinq au plus), la plus forte d'abord. */
export function traitsDesValeurs(values: readonly number[], max = 5): { mot: string; fort: boolean }[] {
  return NOUVELLES_VALEURS.map((cle, i) => ({ cle, v: values[i] ?? 0, i }))
    .filter((x) => Math.abs(x.v) >= 3)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.i - b.i)
    .slice(0, max)
    .map(({ cle, v }) => ({ mot: `${Math.abs(v) >= 6 ? "très " : ""}${VALEUR_FR[cle][v > 0 ? 1 : 0]}`, fort: Math.abs(v) >= 6 }));
}

// ——— Ce que les gens relèvent —————————————————————————————————————————————

type EnJeu = (typeof EN_JEU)[number];
/** Ce qu'on regarde, après « le personnage » : « est nu devant tout le monde ». */
const FAIT_FR: Record<EnJeu, string> = {
  public_nudity: "montre son corps là où on ne le montre pas", bare_head: "va tête nue", veiled_face: "cache son visage", body_marks: "montre des marques sur sa peau", bear_arms: "porte une arme à la vue de tous",
  nude_bathing: "se baigne sans vêtement", forbidden_meat: "mange la bête que personne ne mange ici", drunkenness: "a trop bu devant tout le monde", break_fast: "mange un jour de jeûne", refuse_shared_meal: "refuse le repas qu'on lui offre",
  work_on_rest_day: "fait affaire un jour chômé", magic_in_public: "lance un sort devant tout le monde", raise_dead: "rappelle un mort à la vie", speak_with_dead: "fait parler un mort", animate_dead: "relève un corps sans âme",
  disturb_dead: "dérange les morts", trespass: "force l'entrée de quelqu'un", break_oath: "manque à sa parole", harm_guest: "nuit à qui l'a reçu", refuse_shelter: "refuse le toit", usury: "prête à intérêt",
  bury: "met ses morts en terre", burn: "brûle ses morts", expose: "expose ses morts", keep_home: "garde ses morts",
};
const FAIT_SOBRE: Partial<Record<EnJeu, string>> = { public_nudity: "n'a pas la tenue qu'il faut", nude_bathing: "se baigne sans suivre l'usage", animate_dead: "touche aux morts" };
const OMIS_FR: Partial<Record<EnJeu, string>> = { public_nudity: "garde ses habits là où personne n'en porte", veiled_face: "montre son visage là où on le couvre", bear_arms: "va sans arme là où chacun porte la sienne" };
const OMIS_SOBRE: Partial<Record<EnJeu, string>> = { public_nudity: "ne s'habille pas comme les gens d'ici" };
const ceQuIlFait = (m: Manquement, mature: boolean): string => {
  const p = m.pratique as EnJeu;
  const omis = m.sens === "omis" ? ((mature ? undefined : OMIS_SOBRE[p]) ?? OMIS_FR[p]) : undefined;
  return omis ?? (mature ? undefined : FAIT_SOBRE[p]) ?? FAIT_FR[p];
};

export function phraseDuManquement(m: Manquement, suite: Exclude<SuiteDuManquement, "rien">, pj: string, p: { mature: boolean; garde: boolean }): string {
  const quoi = ceQuIlFait(m, p.mature);
  switch (suite) {
    case "regards": return m.cran === "private" ? `${pj} ${quoi} : on le remarque, sans rien dire.` : `${pj} ${quoi} : les gens d'ici le voient et se referment un peu.`;
    case "excuse": return `${pj} ${quoi} : on reprend le personnage sans dureté, parce qu'il vient d'ailleurs. Cette excuse ne servira pas deux fois.`;
    case "scandale": return `${pj} ${quoi} : c'est un scandale. On en parlera, et des portes se ferment pour quelques jours.`;
    case "avertissement": return `${pj} ${quoi} : on le prévient que la loi d'ici le punit. Il peut encore y remédier.`;
    case "peine": return p.garde ? `${pj} ${quoi} : quelqu'un va chercher la garde.` : `${pj} ${quoi} : c'est un scandale, et la foule gronde. On en parlera longtemps.`;
  }
}
/** Le haut fait que la ville en garde, sans sujet. */
export const scandaleDeCoutume = (m: Manquement): string => `a fait scandale contre l'usage : ${ceQuIlFait(m, false)}`;

// ——— La tenue —————————————————————————————————————————————————————————————

const VETU: Record<Tenue["corps"], string> = { nude: "sans vêtement", barely: "en tenue très légère", light: "en tenue légère", covered: "en habits couvrants", head_to_toe: "en habits de la tête aux pieds" };
const TETE_DITE: Record<Tenue["tete"], string> = { bare: "tête nue", coiffed: "les cheveux noués", covered: "tête couverte", veiled: "visage voilé" };
const habits = (t: Tenue): string => `${VETU[t.corps]}${t.corps === "nude" ? "" : ` ${MATIERE_FR[t.matiere]}`}, ${TETE_DITE[t.tete]}`;
/** Comment on s'habille ici ; coupé, sans dire qui ne s'habille pas. */
export function phraseDeLaTenueDIci(t: Tenue, mature: boolean): string {
  if (!mature && (t.corps === "nude" || t.corps === "barely")) return "Les gens d'ici s'habillent bien moins qu'ailleurs, et personne n'y prête attention.";
  return `Dans la rue, les gens d'ici vont ${habits(t)}.`;
}
/** La tenue d'un présent adulte, pour le récit. */
export const phraseDeLaTenueDe = (nom: string, t: Tenue, mature: boolean): string | null =>
  !mature && (t.corps === "nude" || t.corps === "barely") ? null : `${nom} : ${habits(t)}.`;

const CORPS_DU_PJ: Record<TenueDuPersonnage["corps"], string> = { nude: "sans vêtement", barely: "en tenue légère", covered: "en habits" };
const TETE_DU_PJ: Record<TenueDuPersonnage["tete"], string> = { bare: "tête nue", covered: "tête couverte", veiled: "visage caché" };
export const phraseDeSaTenue = (t: TenueDuPersonnage): string => `Tu vas ${CORPS_DU_PJ[t.corps]}, ${TETE_DU_PJ[t.tete]}, ${t.armee ? "une arme à la vue de tous" : "sans arme visible"}.`;
export const CHANGE_FR: Record<GesteDeTenue, string> = {
  undress: "ôte ses vêtements", lighten: "ne garde qu'une tenue légère", dress: "se rhabille", cover_head: "se couvre la tête", veil: "se cache le visage", bare_head: "se découvre la tête", sheathe: "range ses armes hors de vue", arm: "reprend une arme à la vue de tous",
};
export const DEJA_FR = "Rien à changer : le personnage est déjà ainsi.";
export const AGE_INCONNU_FR = "Le personnage garde ses vêtements : sa fiche ne dit pas qu'il est adulte.";
/** Les phrases que la carte écrit dans « Que fais-tu ? ». */
export const PHRASE_DU_GESTE: Record<GesteDeTenue, string> = {
  undress: "Je retire mes vêtements.", lighten: "Je me mets en tenue légère.", dress: "Je me rhabille.", cover_head: "Je me couvre la tête.", veil: "Je me voile.", bare_head: "Je me découvre.", sheathe: "Je range mes armes.", arm: "Je reprends mes armes.",
};

// ——— Les fêtes ————————————————————————————————————————————————————————————

const cEst = (nom: string): string => `c'est ${nom}`;
export function phraseDeLaFeteDuJour(f: Fete): string {
  const gestes = f.gestes.map((g) => GESTE_DE_FETE_FR[g]);
  return `Aujourd'hui, ${cEst(nomDeLaFete(f))}${gestes.length > 0 ? ` : ${gestes.join(", ")}` : ""}.`;
}
/** Les fêtes de l'année, pour la page de la ville : leurs noms et ce qu'on y fait. */
export const phraseDesFetesDeLAnnee = (fetes: readonly Fete[]): string[] =>
  fetes.length === 0 ? [] : [`On fête ici ${fetes.map((f) => `${nomDeLaFete(f)}${f.gestes.length > 0 ? ` (${f.gestes.map((g) => GESTE_DE_FETE_FR[g]).join(", ")})` : ""}`).join(" ; ")}.`];
/** Les mêmes, une par ligne, pour le bloc du MJ. */
export const phrasesDesFetesUneAUne = (fetes: readonly Fete[]): string[] => [...new Set(fetes.map((f) => `${Maj(nomDeLaFete(f))}${f.gestes.length > 0 ? ` : ${f.gestes.map((g) => GESTE_DE_FETE_FR[g]).join(", ")}` : ""}.`))];
export const phraseDesFetesAVenir = (fetes: readonly { fete: Fete; dans: number }[]): string | null =>
  fetes.length === 0 ? null : `Les fêtes à venir : ${fetes.map(({ fete, dans }) => `${nomDeLaFete(fete)} (${dans === 0 ? "aujourd'hui" : dans === 1 ? "demain" : `dans ${dans} jours`})`).join(", ")}.`;

// ——— L'hospitalité ————————————————————————————————————————————————————————

export const RITE_FR = {
  offre: (nom: string, g: GesteDHospitalite) => `${nom} offre l'hospitalité au personnage : ${HOSPITALITE_FR[g]}. Accepter en fait son hôte ; refuser se remarque.`,
  accepte: (nom: string) => `Le personnage accepte : ${nom} est son hôte. Tant que ce lien tient, ${nom} garde le personnage en amitié, quoi qu'on dise de lui.`,
  refuse: (nom: string) => `Le personnage décline l'hospitalité de ${nom}.`,
  personne: "Personne ici ne peut offrir le toit au personnage.",
  non: (nom: string) => `${nom} ne reçoit pas le personnage.`,
  rompu: (nom: string) => `Le personnage a nui à ${nom}, qui l'avait reçu : le lien d'hôte est rompu, et tout le peuple d'ici le saura.`,
  attend: (nom: string) => `${nom} t'offre l'hospitalité et attend ta réponse.`,
  hote: (noms: readonly string[]) => `Tu es l'hôte de ${noms.join(", ")}.`,
} as const;
export type GesteDeCoutume = GesteDeTenue | "ask" | "accept_rite" | "decline_rite" | GesteDeFoiEnVue;
export const PHRASES_DE_COUTUME = { ask: "Je demande quelles sont les coutumes d'ici.", accept_rite: "J'accepte l'hospitalité.", decline_rite: "Je décline l'hospitalité." } as const;
/** Une ligne de la carte « Ta tenue et l'usage ». */
export interface LigneDeCoutume { ville?: string; texte: string; gestes: { cle: GesteDeCoutume; phrase: string }[] }
