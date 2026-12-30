import { DEMANDER_UNE_LEGENDE_FR, DONNER_RENDEZ_VOUS_FR } from "@/src/i18n/parolesFr";
import { MOTS_DES_SUJETS_FR, OFFRIR_UN_SAVOIR_FR, NOUVELLES_DU_COIN_FR, VERBES_POUR_PARLER_FR, VERBES_POUR_SAVOIR_FR, VEUT_SAVOIR_FR } from "@/src/i18n/conversationFr";
import type { CleDeSujet } from "./conversation";

/**
 * V4-228 (`specs/module-joueur-et-solo.md` §B4.6) — La phrase tapée, ramenée à
 * une personne et à un sujet par un lexique fermé, sans modèle : « je demande à
 * Bran où est Mabelle » vaut le sujet « Mabelle » choisi dans la liste de Bran.
 *
 * Rend `null` quand la phrase n'ouvre pas de conversation : elle se joue comme
 * avant (saluer, affirmer, commander à boire, se donner rendez-vous…).
 *
 * Module PUR.
 */
export interface PhraseDeConversation {
  npcId: string;
  /** Aucune : le sujet n'est pas reconnu ; plusieurs : la phrase hésite. */
  cles: CleDeSujet[];
  /** Une question ouverte dont le sujet n'est pas reconnu : un modèle, s'il y en a un, saura mieux y répondre qu'une liste. */
  vague: boolean;
}

export interface QuiEtQuoi {
  presents: readonly { id: string; name: string }[];
  /** La personne à qui l'on parlait il y a peu. */
  ouverteAvec: string | null;
  /** Les entités que le personnage connaît de nom. */
  connues: readonly { id: string; name: string }[];
  /** Le lieu où l'on est : le nommer, c'est parler de « ce lieu ». */
  lieuId: string;
}

/** Sans accents, sans majuscules ; apostrophes et traits d'union valent une espace. */
const net = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/[’'-]/g, " ").replace(/\s+/g, " ").trim();
const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const trouver = (texte: string, mot: string) => new RegExp(`(?<![\\p{L}\\p{N}])${echapper(mot)}(?![\\p{L}\\p{N}])`, "u").exec(texte);
const contientUn = (texte: string, mots: readonly string[]) => mots.some((m) => trouver(texte, net(m)) !== null);

const ARTICLE = /^(?:le|la|les|l|un|une) /;
/** Les façons de dire un nom : entier, ou sans ce qui suit la virgule, avec ou sans son article. */
function formes(nom: string): string[] {
  const entier = net(nom.replace(/[«»"]/g, " "));
  const tete = entier.split(",")[0]!.trim();
  return [...new Set([entier, tete, entier.replace(ARTICLE, ""), tete.replace(ARTICLE, "")])].filter((f) => f.length >= 3).sort((a, b) => b.length - a.length);
}

const MOTS_VIDES = new Set(["les", "des", "dit", "dite", "von", "van", "une", "sur", "age"]);
/** Un présent se désigne aussi par un seul mot de son nom (« Bran » pour « Bran Tonnelier »). */
const formesDUnPresent = (nom: string) => [...formes(nom), ...net(nom).split(/[^\p{L}\p{N}]+/u).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m))];

const VERS = /(?:^| )(?:a|au|aux|a la|a l|avec|avec la|avec l|interroge|interroger|questionne|questionner|aborde|aborder)(?: le| la| l| les)? $/;

const ADRESSE = /(?:demande|demander|parle|parler|discute|discuter|bavarde|bavarder)(?: une chose| quelque chose)? (?:a|au|aux|a la|a l|avec)(?: le| la| l| les)? $/;

interface Repere {
  id: string;
  debut: number;
  fin: number;
  /** Ce qui précède dit qu'on s'adresse à elle. */
  vise: boolean;
}

function reperer(texte: string, presents: QuiEtQuoi["presents"]): Repere[] {
  const out: Repere[] = [];
  for (const p of presents) {
    for (const f of formesDUnPresent(p.name)) {
      const m = trouver(texte, f);
      if (!m) continue;
      out.push({ id: p.id, debut: m.index, fin: m.index + f.length, vise: VERS.test(texte.slice(0, m.index)) || m.index === 0 });
      break;
    }
  }
  return out.sort((a, b) => a.debut - b.debut);
}

/** Les sujets que la phrase nomme : les noms connus, du plus long au plus court, sans compter deux fois les mêmes mots. */
function nomsCites(texte: string, connues: QuiEtQuoi["connues"]): string[] {
  let reste = texte;
  const candidats = connues.flatMap((e) => formes(e.name).map((f) => ({ id: e.id, f }))).sort((a, b) => b.f.length - a.f.length);
  const cites = new Map<string, number>();
  for (const { id, f } of candidats) {
    const m = trouver(reste, f);
    if (!m) continue;
    // Deux entités du même nom : la phrase hésite entre les deux.
    for (const autre of candidats) if (autre.f === f && !cites.has(autre.id)) cites.set(autre.id, m.index);
    if (!cites.has(id)) cites.set(id, m.index);
    reste = `${reste.slice(0, m.index)}${"#".repeat(f.length)}${reste.slice(m.index + f.length)}`;
  }
  return [...cites].sort((a, b) => a[1] - b[1]).map(([id]) => id);
}

function sujetFixe(texte: string): CleDeSujet | null {
  // « Des nouvelles de la guilde » : la guilde n'est pas un nom connu, ce n'est pas « les nouvelles ».
  const de = /nouvelles (?:de |du |des |d )(.+)$/.exec(texte);
  const ailleurs = de !== null && !contientUn(de[1]!, NOUVELLES_DU_COIN_FR);
  for (const { cle, mots } of MOTS_DES_SUJETS_FR) if (!(cle === "news" && ailleurs) && contientUn(texte, mots)) return cle;
  return null;
}

/** Ce qui, dans la phrase, ouvre une conversation ; `null` : rien. Se lit avant toute lecture de la base. */
function ouverture(phrase: string, texte: string): { parle: boolean; demande: RegExpExecArray | null; question: boolean } | null {
  if (contientUn(texte, DONNER_RENDEZ_VOUS_FR) || contientUn(texte, DEMANDER_UNE_LEGENDE_FR)) return null;
  const parle = contientUn(texte, VERBES_POUR_PARLER_FR) || contientUn(texte, VERBES_POUR_SAVOIR_FR) || contientUn(texte, OFFRIR_UN_SAVOIR_FR);
  const demande = /(?<!\p{L})demande(?:r|s)?(?!\p{L})/u.exec(texte);
  const question = phrase.includes("?");
  if (!parle && !demande && !question) return null;
  // « Je me demande… » se pense, et ne se dit à personne.
  if (demande && !parle && /(?<!\p{L})(?:me|se) $/u.test(texte.slice(0, demande.index))) return null;
  return { parle, demande, question };
}

export const peutOuvrirUneConversation = (phrase: string): boolean => ouverture(phrase, net(phrase)) !== null;

export function lirePhraseDeConversation(phrase: string, c: QuiEtQuoi): PhraseDeConversation | null {
  const texte = net(phrase);
  const ouvre = ouverture(phrase, texte);
  if (!ouvre) return null;
  const { parle, demande, question } = ouvre;

  const cites = reperer(texte, c.presents);
  const vise = cites.find((r) => r.vise) ?? (parle || demande ? null : (cites[0] ?? null));
  const npcId = vise?.id ?? (c.presents.some((p) => p.id === c.ouverteAvec) ? c.ouverteAvec : c.presents.length === 1 ? c.presents[0]!.id : null);
  if (!npcId) return null;
  // « Je demande à Mabelle… », et Mabelle n'est pas là : personne d'autre ne répond à sa place.
  if (!vise && c.connues.some((e) => !c.presents.some((p) => p.id === e.id) && formes(e.name).some((f) => { const m = trouver(texte, f); return m !== null && ADRESSE.test(texte.slice(0, m.index)); }))) return null;

  // Le nom de la personne à qui l'on parle n'est pas le sujet.
  const reste = vise ? `${texte.slice(0, vise.debut)}${"#".repeat(vise.fin - vise.debut)}${texte.slice(vise.fin)}` : texte;
  const noms = nomsCites(reste, c.connues.filter((e) => e.id !== npcId)).map((id): CleDeSujet => (id === c.lieuId ? "place" : `ent-${id}`));
  const fixe = noms.length === 0 ? sujetFixe(reste) : null;

  // Une question ou une demande : l'une veut savoir, l'autre veut obtenir (« je demande une bière »).
  const apres = demande ? texte.slice(demande.index + demande[0].length) : "";
  const veutSavoir = parle || question || /(?<!\p{L})où(?!\p{L})/iu.test(phrase) || contientUn(apres, VEUT_SAVOIR_FR.filter((m) => m !== "ou"));
  if (fixe) return { npcId, cles: [fixe], vague: false };
  if (!veutSavoir) return null;
  if (noms.length > 0) return { npcId, cles: noms, vague: false };
  // Une question lancée sans verbe de parole ni personne nommée peut s'adresser au récit.
  if (!parle && !demande && !vise) return null;
  // « Des nouvelles de la guilde », « au sujet du trésor » : un sujet est nommé, et personne ne lui en a parlé. Le récit ne l'inventerait que de travers.
  return { npcId, cles: [], vague: !parle && !/(?:nouvelles (?:de |du |des |d )|au sujet (?:de |du |des |d )|a propos (?:de |du |des |d ))/.test(reste) };
}
