import { normalizeForMatching } from "../linker/normalize";
import type { Partage } from "./compagnie";

/**
 * V4-354 — ce qu'une phrase demande à la compagnie : la fonder, y inviter
 * quelqu'un, y entrer, en partir, régler l'argent. Un lexique fermé, jamais un
 * modèle ; au doute, rien. Module PUR.
 */
export type GesteDeCompagnie =
  | { geste: "fonder"; nom: string | null }
  | { geste: "inviter" }
  | { geste: "annonce" }
  | { geste: "voir" }
  | { geste: "postuler" }
  | { geste: "quitter" }
  | { geste: "dissoudre" }
  | { geste: "renvoyer" }
  | { geste: "laisser" }
  | { geste: "reprendre" }
  | { geste: "partage"; partage: Partage }
  | { geste: "verser"; cp: number }
  | { geste: "tirer"; cp: number };

const net = (s: string) => normalizeForMatching(s).replace(/[’`]/g, "'").replace(/\s+/g, " ");
const CP: Readonly<Record<string, number>> = { po: 100, or: 100, pa: 10, argent: 10, pc: 1, cuivre: 1, pp: 1_000, platine: 1_000 };
function sommeDite(texte: string): number | null {
  const m = /(\d[\d ]*)\s*(?:pieces? (?:d'|de )?)?(po|pa|pc|pp|or|argent|cuivre|platine)\b/.exec(texte);
  if (!m) return null;
  const cp = Number(m[1]!.replace(/ /g, "")) * CP[m[2]!]!;
  return cp > 0 && Number.isSafeInteger(cp) ? cp : null;
}
/** Le nom qu'elle portera : entre guillemets, ou après « nommée ». Lu dans la phrase d'origine, avec ses accents. */
function nomDit(phrase: string): string | null {
  const m = /[«“"]\s*([^»”"]{2,60}?)\s*[»”"]/u.exec(phrase) ?? /(?:nomm\p{L}*|appel\p{L}*|baptis\p{L}*)\s+([^.,;:!?]{2,60})/iu.exec(phrase);
  return m ? m[1]!.trim() : null;
}

const NEGATION = /\b(?:ne|n'|jamais|pas)\b.{0,30}\bcompagnie\b/;
const COMPAGNIE = /\b(?:compagnie|equipe|troupe)\b/;

export function gesteDeCompagnie(phrase: string): GesteDeCompagnie | null {
  const t = net(phrase);
  // « Tenir compagnie », « fausser compagnie », « en compagnie de » : ce n'est pas d'elle qu'on parle.
  if (/\b(?:tien\w*|tenir|fauss\w*|en|bonne) compagnie\b/.test(t)) return null;
  if (NEGATION.test(t)) return null;
  const elle = COMPAGNIE.test(t);
  if (elle && /\b(?:fonde|fonder|cree|creer|forme|former|monte|monter)\b/.test(t)) return { geste: "fonder", nom: nomDit(phrase) };
  if (/\b(?:caisse)\b/.test(t)) {
    const cp = sommeDite(t);
    if (cp !== null && /\b(?:mets|verse|depose|ajoute|mettre|verser|deposer|ajouter)\b/.test(t)) return { geste: "verser", cp };
    if (cp !== null && /\b(?:tire|retire|puise|sors|reprends|prends|retirer|puiser)\b/.test(t)) return { geste: "tirer", cp };
  }
  if (/\bpartag\w+|\bparts?\b/.test(t) && (elle || /\b(?:primes?|butin|gains?)\b/.test(t))) {
    if (/\bparts? egales?\b/.test(t)) return { geste: "partage", partage: "equal" };
    if (/\b(?:deux parts|double part|part double)\b/.test(t)) return { geste: "partage", partage: "leader_double" };
    if (/\bgages\b/.test(t)) return { geste: "partage", partage: "wages" };
    if (/\bcaisse\b/.test(t)) return { geste: "partage", partage: "common_chest" };
  }
  if (/\bannonce\b/.test(t) && /\b(?:cloue|pose|poste|affiche|laisse|depose|clouer|poser|poster|afficher|laisser)\b/.test(t) && /\b(?:recrut\w*|compagnie|compagnons?|membres?|rejoindre)\b/.test(t)) return { geste: "annonce" };
  if (/\bcompagnies\b/.test(t) && /\b(?:quelles|cherche|demande|regarde|voir|renseigne|recrutent)\b/.test(t)) return { geste: "voir" };
  if (elle && /\b(?:dissous|dissoudre|disperse|separons)\b/.test(t)) return { geste: "dissoudre" };
  if (elle && /\b(?:renvoie|renvoyer|chasse|exclus|exclure|congedie)\b/.test(t)) return { geste: "renvoyer" };
  if (elle && /\bje (?:quitte|pars de|laisse tomber)\b/.test(t)) return { geste: "quitter" };
  // « Je propose à Mira de rejoindre ma compagnie » invite ; « je demande à rejoindre la compagnie » postule.
  if (/\b(?:rejoin\w*|entr\w+ dans|faire partie de|etre de|en etre)\b/.test(t) && elle) {
    if (/\b(?:propos\w*|invit\w*|offr\w*)\b/.test(t) || /\b(?:ma|notre) (?:compagnie|equipe|troupe)\b/.test(t)) return { geste: "inviter" };
    return { geste: "postuler" };
  }
  if (elle && /\b(?:invit\w*|recrut\w*|engag\w*)\b/.test(t) && /\b(?:ma|notre) (?:compagnie|equipe|troupe)\b/.test(t)) return { geste: "inviter" };
  if (/\bfaire equipe\b/.test(t)) return { geste: "inviter" };
  if (/\b(?:reste|restes|attends|attendre)\b.{0,40}\b(?:ici|en ville|a la ville|a l'auberge)\b/.test(t) && /\b(?:toi|demande|dis|laisse|vous)\b/.test(t)) return { geste: "laisser" };
  if (/\b(?:reprends|reprendre|reviens|revenir|repars|repartir)\b.{0,40}\b(?:route|avec (?:moi|nous)|la compagnie)\b/.test(t)) return { geste: "reprendre" };
  return null;
}
