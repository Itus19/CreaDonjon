import { normalizeForMatching } from "../linker/normalize";
import { composer, melangeDe, zComposition, type CatalogueMagique, type Composition } from "./composer";
import type { CompetenceDuJeu } from "./competences";
import { CLES_DE_POUVOIR, ETATS_MAGIQUES, pouvoirDe, type CleDePouvoir, type EtatMagique, type Verbe } from "./pouvoirsMagiques";
import type { NatureMagique } from "../schemas/rule-blocks/magicBlocks";

/**
 * V5-33 (`specs/regles-sans-classes.md` §7.2, §10.3) — l'atelier de sorts : ce
 * qu'il a le droit de montrer, les réglages de départ d'un pouvoir, et la
 * phrase libre changée en composition par un lexique fermé. Le coût se calcule
 * à l'écran avec le même `composer` que le serveur, qui seul décide. Module PUR.
 */

/** Une compétence de magie telle que l'écran la reçoit : son niveau, et rien de ce que le personnage ignore. */
export interface CompetenceDeMagie extends Pick<CompetenceDuJeu, "key" | "name" | "magic"> {
  level: number;
}

/** Les éléments et les intentions, sans les listes de sorts, sans la table du contrecoup, et sans les mélanges jamais essayés (règle 5). */
export function competencesDeLAtelier(catalogue: CatalogueMagique, niveaux: Readonly<Record<string, number>>, essayes: readonly string[]): CompetenceDeMagie[] {
  return catalogue.flatMap((c): CompetenceDeMagie[] => {
    const m = c.magic;
    if (!m || m.kind === "well" || m.kind === "faith" || m.kind === "pact") return [];
    const base = { key: c.key, name: c.name, level: niveaux[c.key] ?? 0 };
    if (m.kind === "intention") return [{ ...base, magic: { kind: "intention", verb: m.verb } }];
    const { spells: _listes, mixes, ...nature } = m;
    void _listes;
    const connus = mixes?.filter((x) => essayes.includes(x.key));
    return [{ ...base, magic: { ...nature, ...(connus?.length ? { mixes: connus } : {}) } }];
  });
}

/** Le mélange qu'on n'a jamais essayé : l'écran en chiffre l'essai sans savoir s'il existe. */
export const MELANGE_INCONNU = "inconnu";
const union = <T>(a: readonly T[] | undefined, b: readonly T[] | undefined): T[] => [...new Set([...(a ?? []), ...(b ?? [])])];

/** Le même catalogue, où deux éléments jamais mêlés sont supposés tout faire : de quoi chiffrer un essai. */
export function avecLeMelangeSuppose(catalogue: CatalogueMagique, elements: readonly string[]): CatalogueMagique {
  const [a, b] = elements;
  if (!a || !b || melangeDe(catalogue, a, b)) return catalogue;
  const na = catalogue.find((c) => c.key === a)?.magic;
  const nb = catalogue.find((c) => c.key === b)?.magic;
  if (na?.kind !== "element" || nb?.kind !== "element") return catalogue;
  const suppose = { with: b, key: MELANGE_INCONNU, name: MELANGE_INCONNU, damage: union(na.damage, nb.damage), save: na.save, opens: [...CLES_DE_POUVOIR], conditions: union(na.conditions, nb.conditions) };
  return catalogue.map((c) => (c.key === a ? { ...c, magic: { ...na, mixes: [...(na.mixes ?? []), suppose] } } : c));
}

/** Ce que font ces éléments, seuls ou mêlés ; `null` : ils ne se mêlent pas. */
export function natureDe(catalogue: CatalogueMagique, elements: readonly string[]): NatureMagique | null {
  const m = catalogue.find((c) => c.key === elements[0])?.magic;
  if (elements.length === 2) return melangeDe(catalogue, elements[0]!, elements[1]!);
  return m?.kind === "element" ? m : null;
}

/** Les pouvoirs d'une intention que le jeu sait jouer. */
export const pouvoirsDe = (verbe: Verbe): CleDePouvoir[] => CLES_DE_POUVOIR.filter((k) => pouvoirDe(k).verbe === verbe && !pouvoirDe(k).manque);

/** Un pouvoir avec ses réglages de départ, ceux que l'élément permet ; `null` : l'élément ne le fait pas, ou aucune intention ne le porte. */
export function compositionDeDepart(catalogue: CatalogueMagique, pouvoir: CleDePouvoir, elements: readonly string[], voulu: Partial<Pick<Composition, "etat" | "ordre" | "ciel" | "type">> = {}): Composition | null {
  const p = pouvoirDe(pouvoir);
  const intention = catalogue.find((c) => c.magic?.kind === "intention" && c.magic.verb === p.verbe)?.key;
  const nature = natureDe(catalogue, elements);
  if (!intention || !nature?.opens.includes(pouvoir)) return null;
  const besoin = (b: NonNullable<typeof p.besoins>[number]) => p.besoins?.includes(b) === true;
  const etat = voulu.etat && nature.conditions?.includes(voulu.etat) ? voulu.etat : nature.conditions?.[0];
  const type = voulu.type && nature.damage.includes(voulu.type) ? voulu.type : nature.damage[0];
  const c = zComposition.safeParse({
    intention,
    elements,
    pouvoir,
    ...(besoin("tranches") ? { tranches: 1 } : {}),
    ...(besoin("type") && type ? { type } : {}),
    ...(besoin("etat") && etat ? { etat } : {}),
    ...(besoin("metres") ? { metres: 3 } : {}),
    ...(besoin("niveau") ? { niveau: 1 } : {}),
    ...(besoin("ordre") ? { ordre: voulu.ordre ?? "halt" } : {}),
    ...(besoin("annees") ? { annees: 10 } : {}),
    ...(besoin("matiere") ? { matiere: { de: "planches", vers: "fer" } } : {}),
    ...(besoin("livres") ? { livres: 250 } : {}),
    ...(besoin("ciel") ? { ciel: voulu.ciel ?? "rain" } : {}),
    duree: p.dure && !(besoin("etat") && etat === "prone") ? "minute" : "instant",
  });
  return c.success ? c.data : null;
}

/** Le même sort avec un réglage changé, les autres rendus compatibles : une zone prend la place du nombre de cibles, un sort qu'on touche n'a pas de portée. */
export function regler(c: Composition, plus: Partial<Composition>): Composition {
  const n = { ...c, ...plus };
  if (plus.zone) n.cible = 1;
  if (plus.cible !== undefined && plus.cible !== 1) delete n.zone;
  if (typeof n.cible !== "number") n.portee = "near";
  if (n.zone && n.jet === "attack") n.jet = "save";
  const p = pouvoirDe(n.pouvoir);
  const aTerre = n.etat === "prone";
  // Un coup qui pose un état demande une durée ; sans lui, elle n'a plus d'objet.
  const tenu = p.dure === true || (n.pouvoir === "damage" && n.etat !== undefined);
  if (!tenu || aTerre) n.duree = "instant";
  else if (n.duree === "instant") n.duree = "minute";
  return n;
}

// --- la phrase libre ----------------------------------------------------------

/** Dans l'ordre : la première ligne qui parle l'emporte, les tournures précises avant les mots larges. */
const LEXIQUE: readonly (readonly [CleDePouvoir, RegExp])[] = [
  ["see_through", /\b(voir|regarder|vois|regarde) (a |au )?travers|\bsous (sa|son|ses|leurs?) (cape|manteau|vetements?|robe|habits?)/],
  ["read_mind", /\bpensees?\b|\blire (dans )?(son|sa|ses|leurs?|l) ?(esprit|tete|coeur)/],
  ["forget", /\b(oubli\w*|efface\w* .*(souvenir|memoire)|souvenirs?)\b/],
  ["weather", /\b(pleuvoir|pluie|brouillard|brume|orage|tempete|ciel|meteo|nuages?)\b/],
  ["rewind", /\b(remonter|rembobiner|inverser) .*\btemps\b|\b(annuler|defaire|refaire|rejouer) .*\bround\b|\brevenir en arriere\b/],
  ["freeze", /\b(figer|suspendre|arreter|hors) .*\btemps\b|\bfiger\b/],
  ["age", /\bvieilli\w*\b/],
  ["transmute", /\b(transmuter|transformer|changer) .*\ben\b/],
  ["see_unseen", /\b(voir|percevoir|reperer) .*\binvisibles?\b/],
  ["unseen", /\binvisibles?\b|\bdisparaitre\b/],
  ["darksight", /\bvoir dans (le noir|la nuit|l obscurite)/],
  ["sense_magic", /\b(sentir|detecter|percevoir) .*\bmagie\b/],
  ["dispel", /\b(dissiper|annuler|defaire|rompre) .*\b(magie|sort|sortilege|enchantement)s?\b/],
  ["lift_curse", /\bmaledictions?\b|\bmaudite?s?\b/],
  ["unlock", /\b(ouvrir|crocheter|deverrouiller)\b/],
  ["lock", /\b(verrouiller|sceller|fermer)\b/],
  ["shatter", /\b(briser|casser|fracasser)\b/],
  ["mend", /\b(reparer|recoudre|raccommoder|repriser)\b/],
  ["revive", /\b(ressusciter|ranimer|ramener .* (a la vie|des morts))\b/],
  ["plane", /\bautre (plan|monde)\b/],
  ["journey", /\bteleporter .*\b(a|vers|jusqu)\b|\bvoyager\b/],
  ["blink", /\b(teleporter|se deplacer d un clignement|apparaitre (plus loin|derriere))\b/],
  ["fly", /\b(voler|leviter|m envoler)\b/],
  ["pull", /\b(attirer|tirer) /],
  ["push", /\b(repousser|pousser|projeter)\b/],
  ["image", /\b(illusion|image|mirage|faire croire)\b/],
  ["light", /\b(lumiere|eclairer|illuminer|lueur)\b/],
  ["enlarge", /\b(agrandir|grandir)\b/],
  ["shrink", /\b(rapetisser|retrecir)\b/],
  ["haste", /\b(accelerer|hater|plus vite)\b/],
  ["slow", /\bralentir\b/],
  ["command", /\b(ordonner|obliger|forcer a)\b/],
  ["sway", /\b(charmer|envouter|effrayer|terrifier|faire peur|apaiser)\b/],
  ["weaken", /\baffaiblir\b/],
  ["bless", /\b(benir|encourager|renforcer)\b/],
  ["resist", /\b(resister|resistance)\b/],
  ["armor", /\barmure\b/],
  ["shield", /\b(bouclier|armure)\b/],
  ["ward", /\b(proteger|protection|barriere)\b/],
  ["cure", /\b(guerir|soigner|lever|chasser|dissiper) .*\b(poison\w*|paralys\w*|cecite|surdite|peur|charme|petrif\w*|etourdi\w*)/],
  ["heal", /\b(soigner|guerir|refermer|panser|soins?)\b/],
  ["hinder", /\b(entraver|immobiliser|paralyser|aveugler|assourdir|empoisonner|endormir|assommer|petrifier|etourdir|enraciner|ligoter)\b/],
  ["damage", /\b(blesser|bruler|frapper|foudroyer|exploser|attaquer|geler|boule|projectile|rayon|eclair|jet de|degats?|tuer|detruire)\b/],
];
const ETATS: readonly (readonly [EtatMagique, RegExp])[] = [
  ["prone", /\b(a terre|renverser|tomber)\b/],
  ["deafened", /\b(assourd|sourd|surdite)/],
  ["poisoned", /\bpoison|\bempoison/],
  ["charmed", /\b(charm|envout|apais)/],
  ["frightened", /\b(peur|effray|terrifi)/],
  ["grappled", /\b(agripp|saisir)/],
  ["blinded", /\b(aveugl|cecite)/],
  ["restrained", /\b(entrav|immobilis|enracin|ligot)/],
  ["incapacitated", /\bneutralis/],
  ["paralyzed", /\bparalys/],
  ["stunned", /\betourdi/],
  ["unconscious", /\b(endor|sommeil|assomm|inconscien)/],
  ["petrified", /\bpetrifi/],
];
const ORDRES: readonly (readonly [NonNullable<Composition["ordre"]>, RegExp])[] = [["flee", /\b(fuir|partir)/], ["approach", /\b(approcher|venir)/], ["drop", /\blacher/], ["grovel", /\b(ramper|genoux|prosterner)/]];
const CIELS_DITS: readonly (readonly [NonNullable<Composition["ciel"]>, RegExp])[] = [["storm", /\b(orage|tempete|foudre)/], ["fog", /\b(brouillard|brume)/], ["clear", /\b(degager|chasser|soleil|ciel clair|dissiper)/], ["rain", /\b(pluie|pleuvoir)/]];
const enMots = (texte: string): string => normalizeForMatching(texte).replace(/[^a-z0-9]+/g, " ").trim();
/** « un sort qui soigne » se lit comme « un sort pour soigner ». */
const A_L_INFINITIF: Readonly<Record<string, string>> = { ouvre: "ouvrir", endort: "endormir", voit: "voir", lit: "lire", fait: "faire", detruit: "detruire", ralentit: "ralentir", resiste: "resister" };
const infinitif = (phrase: string): string => phrase.split(" ").map((m) => A_L_INFINITIF[m] ?? (/^[a-z]{3,}e$/.test(m) ? `${m}r` : /^[a-z]{3,}it$/.test(m) ? `${m.slice(0, -1)}r` : m)).join(" ");
const dit = <T,>(liste: readonly (readonly [T, RegExp])[], phrase: string): T | undefined => liste.find(([, r]) => r.test(phrase))?.[0];

/**
 * « je veux voir à travers sa cape » : une composition à retoucher, ou `null`
 * quand le lexique ne reconnaît rien ou qu'aucun élément ne sait le faire.
 * L'élément est celui que la phrase nomme, sinon le mieux connu du personnage.
 */
export function composerDApresLaPhrase(catalogue: readonly CompetenceDeMagie[], texte: string): Composition | null {
  const phrase = enMots(texte);
  const etat = dit(ETATS, phrase);
  const voulu = { ...(etat ? { etat } : {}), ...(dit(ORDRES, phrase) ? { ordre: dit(ORDRES, phrase)! } : {}), ...(dit(CIELS_DITS, phrase) ? { ciel: dit(CIELS_DITS, phrase)! } : {}) };
  const elements = catalogue.filter((c) => c.magic?.kind === "element");
  const nomme = (c: CompetenceDeMagie) => ` ${phrase} `.includes(` ${enMots(c.name)} `);
  // `sort` est stable : à niveau égal, l'ordre du jeu de règles.
  const candidats = [...elements].sort((a, b) => Number(nomme(b)) - Number(nomme(a)) || b.level - a.level);
  const verbes = infinitif(phrase);
  for (const [pouvoir, mots] of LEXIQUE) {
    if (!mots.test(phrase) && !mots.test(verbes)) continue;
    const essais = candidats.flatMap((e) => compositionDeDepart(catalogue, pouvoir, [e.key], voulu) ?? []).filter((c) => composer(catalogue, c, "Essai").ok);
    const juste = essais.find((c) => !etat || c.etat === undefined || c.etat === etat) ?? essais[0];
    if (juste) return juste;
  }
  return null;
}

const RECHERCHE = / (?:compose|composer|invente|inventer|cherche|chercher|improvise|improviser|mets au point|mettre au point|elabore|elaborer|concois|concevoir|cree|creer|tente|tenter|essaie|essayer) (?:de (?:composer|creer|trouver|inventer) )?(?:un|une) (?:nouveau |nouvelle )?(?:sort|sortilege|incantation|enchantement) (.*)$/;
/** Ces mots parlent d'un sort déjà écrit, à lire ou à acheter. */
const DEJA_ECRIT = / (?:parchemins?|livres?|grimoires?|marchande?s?|boutique|echoppe|acheter|vendre|maitre|maitresse) /;

/**
 * « Je compose un sort pour voir à travers sa cape » : ce que le sort doit
 * faire, et le nom qu'on lui donne (« … » ou « que j'appelle … »). `null` : la
 * phrase ne cherche pas un sort nouveau.
 */
export function paroleDeRecherche(texte: string): { voulu: string; nom: string | null } | null {
  const nomme = /[«“"]\s*([^«»“”"]{1,80}?)\s*[»”"]/u.exec(texte) ?? /(?:que j['’]appelle(?:rai)?|nommé|appelé|du nom de)\s+(\p{Lu}[^,.;:!?]{0,79})/u.exec(texte);
  // Le nom donné ne dit pas ce que fait le sort : il sort de la phrase.
  const reste = ` ${enMots(nomme ? texte.replace(nomme[0], " ") : texte)} `;
  const voulu = RECHERCHE.exec(reste)?.[1];
  if (voulu === undefined || DEJA_ECRIT.test(reste) || !/(?:^| )(?:pour|qui|afin|capable|permettant|de) /.test(voulu)) return null;
  return { voulu: voulu.trim(), nom: nomme ? nomme[1]!.trim() : null };
}

/** Tous les états, pour les listes de l'écran : ceux de l'élément seulement. */
export const etatsPossibles = (n: NatureMagique | null): EtatMagique[] => ETATS_MAGIQUES.filter((e) => n?.conditions?.includes(e));
