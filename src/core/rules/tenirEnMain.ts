/**
 * V4-197 (Carte stellaire) — prendre en main ou ranger un objet du sac par la phrase du tour solo : « je sors ma
 * carte », « je prends la torche en main », « je range ma carte ». Le rangement dans un contenant (« … dans le sac »,
 * « … du sac ») reste à `contenants.ts` : ces phrases-là ne sont pas lues ici. Pur.
 */

export interface TenueLue {
  sens: "prendre" | "ranger";
  /** Les mots qui nomment l'objet (« carte stellaire »). */
  objet: string;
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, "' ");
const ARTICLES = /^(?:(?:le|la|les|l'|un|une|mon|ma|mes|son|sa|ses|ton|ta|tes|notre|nos|votre|vos)\s+)+/;
const nettoyer = (s: string) => s.trim().replace(/[.!?,;].*$/, "").replace(/\s+en\s+main$/, "").replace(ARTICLES, "").trim();

const PRENDRE = /\b(?:je\s+)?(?:sors|sortir|prends|prendre|saisis|saisir|brandis|brandir|degaine|degainer|tiens|tenir|empoigne|empoigner)\s+(.+)$/;
const RANGER = /\b(?:je\s+)?(?:range|ranger|rengaine|rengainer|lache|lacher|pose|poser|remets|remettre)\s+(.+)$/;
/** Une phrase de contenant (« dans le sac », « du sac ») : `contenants.ts` la lit, pas ce module. */
const CONTENANT = /\s(?:dans|hors\s+d|du|de\s+la|de\s+l')\b/;

export function tenueDemandee(texte: string): TenueLue | null {
  const t = sansAccents(texte).replace(/\s+/g, " ").trim();
  for (const [sens, re] of [["prendre", PRENDRE], ["ranger", RANGER]] as const) {
    const m = re.exec(t);
    if (!m) continue;
    if (CONTENANT.test(` ${m[1]!}`)) return null;
    const objet = nettoyer(m[1]!);
    return objet ? { sens, objet } : null;
  }
  return null;
}

/**
 * La main où poser un objet pris : la main secondaire si elle est libre, sinon la principale ; `null` : les deux mains
 * sont prises (une arme à deux mains, ou deux objets).
 */
export function mainLibre(items: readonly { id: string; equipped?: boolean; slot?: string }[], sauf: string): "off_hand" | "main_hand" | null {
  const tenus = items.filter((i) => i.id !== sauf && i.equipped === true && i.slot !== undefined && /hand/.test(i.slot)).map((i) => i.slot!);
  if (tenus.includes("two_hands")) return null;
  if (!tenus.includes("off_hand")) return "off_hand";
  if (!tenus.includes("main_hand")) return "main_hand";
  return null;
}
