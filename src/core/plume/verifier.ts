import { z } from "zod";
import { LEXIQUE } from "@/src/i18n/plume/lexiqueFr";
import { estAccordee, lireLaCase, veutLeGenre } from "./accord";
import { estUneCondition } from "./conditions";
import { CASE, PROFONDEUR_MAX, type Lot } from "./grammaire";

/**
 * Le vérificateur des tournures (`specs/plume-du-moteur.md` §12). Il ne tourne
 * que dans les tests : à l'usage, une tournure est déjà vérifiée.
 */
const lotSchema = z.strictObject({
  lot: z.string().regex(/^[a-z][a-z0-9_.:-]*$/, "identifiant de lot : minuscules, chiffres, « . », « : », « - », « _ »"),
  symbole: z.string().min(1),
  si: z.array(z.string().refine(estUneCondition, { error: (e) => `condition inconnue « ${String(e.input)} »` })).optional(),
  textes: z.array(z.string().trim().min(1)).min(1),
});

/** Devant une case toute faite, ces mots s'élideraient ou se contracteraient mal : « de Anna », « à le Fanal ». */
const MOT_QUI_S_ACCROCHE = /(?:(?<!\p{L})(?:à|au|aux|de|du|des|le|la|les|que|chez|vers|dans|par|avec)\s+|(?<!\p{L})(?:qu|[dljmnst])['’])\{(?!#|[^{}]*:)/iu;
/** Une case accordée porte déjà sa préposition et son article : « à {le:x} » s'écrit « {a:x} ». */
const MOT_EN_TROP = /(?:(?<!\p{L})(?:à|au|aux|de|du|des|le|la|les)\s+|[dl]['’])\{(?:nom|le|un|de|a):/iu;
/** Le récit tient quelle que soit la personne du récit ; seule une réplique s'adresse à quelqu'un. */
const ADRESSE = /(?<!\p{L})(?:tu|toi|te|ton|ta|tes|vous|votre|vos)(?!\p{L})/iu;

/** « [pousses|poussez|pousse] » : les trois personnes du récit, dans une tournure du personnage seulement (V4-319). */
const TROIS_PERSONNES = /\[[^[\]|]+\|[^[\]|]+\|[^[\]|]+\]/gu;

const casesDe = (texte: string) => [...texte.matchAll(CASE)].map((m) => ({ emboite: m[1] === "#", cle: m[2]! }));

/** Une ligne par faute, avec le nom de la tournure. Vide : tout va bien. */
export function verifierLesTournures(lots: readonly Lot<string>[], symboles: Readonly<Record<string, readonly string[]>>): string[] {
  const fautes: string[] = [];
  const lus = new Set<string>();
  const appels = new Map<string, Set<string>>();

  for (const lot of lots) {
    const lu = lotSchema.safeParse(lot);
    if (!lu.success) fautes.push(...lu.error.issues.map((i) => `${lot.lot} : ${i.message}${i.path.length > 0 ? ` (${i.path.join(".")})` : ""}`));
    if (lus.has(lot.lot)) fautes.push(`${lot.lot} : deux lots portent ce nom`);
    lus.add(lot.lot);
    const recues = Object.hasOwn(symboles, lot.symbole) ? symboles[lot.symbole]! : null;
    if (!recues) fautes.push(`${lot.lot} : symbole inconnu « ${lot.symbole} »`);

    const axes = (lot.si ?? []).map((c) => c.split(":")[0]!);
    if (new Set(axes).size < axes.length) fautes.push(`${lot.lot} : deux conditions sur le même axe, la tournure ne sortirait jamais`);

    lot.textes.forEach((ecrit, i) => {
      const id = `${lot.lot}:${i}`;
      const texte = /^pc[._]/.test(lot.symbole) ? ecrit.replace(TROIS_PERSONNES, "…") : ecrit;
      if (/[[\]|]/.test(texte)) fautes.push(`${id} : les trois personnes s'écrivent « [tu|vous|il] », dans une tournure du personnage`);
      if (lot.textes.indexOf(ecrit) < i) fautes.push(`${id} : déjà écrite dans ce lot`);
      if (MOT_QUI_S_ACCROCHE.test(texte)) fautes.push(`${id} : une préposition ou un article devant une case`);
      if (MOT_EN_TROP.test(texte)) fautes.push(`${id} : une préposition ou un article devant une case qui a le sien ({de:x}, {a:x})`);
      if (!lot.symbole.startsWith("replique.") && ADRESSE.test(texte)) fautes.push(`${id} : s'adresse à quelqu'un hors d'une réplique`);
      if (/[{}]/.test(texte.replace(CASE, ""))) fautes.push(`${id} : accolade orpheline`);
      for (const { emboite, cle } of casesDe(texte)) {
        if (!emboite && estAccordee(cle)) {
          const c = lireLaCase(cle);
          if (!c) fautes.push(`${id} : case accordée mal écrite {${cle}}`);
          else {
            const attendue = c.op === "chiffre" ? c.cle : `@${c.cle}`;
            if (recues && !recues.includes(attendue)) fautes.push(`${id} : ${c.op === "chiffre" ? "le nombre" : "le nom"} « ${c.cle} » n'est pas donné à « ${lot.symbole} »`);
            const liste = c.op === "v" ? LEXIQUE.verbes : c.op === "adj" ? LEXIQUE.adjectifs : c.op === "chiffre" ? LEXIQUE.noms : null;
            if (liste && !Object.hasOwn(liste, c.mot!)) fautes.push(`${id} : « ${c.mot} » n'est pas au lexique`);
          }
          continue;
        }
        if (!emboite) {
          if (recues && !recues.includes(cle)) fautes.push(`${id} : la case {${cle}} n'est pas donnée à « ${lot.symbole} »`);
          continue;
        }
        if (!Object.hasOwn(symboles, cle)) {
          fautes.push(`${id} : symbole inconnu « ${cle} »`);
          continue;
        }
        appels.set(lot.symbole, (appels.get(lot.symbole) ?? new Set()).add(cle));
        for (const c of symboles[cle]!) if (recues && !recues.includes(c)) fautes.push(`${id} : « ${cle} » demande la case {${c}}, que « ${lot.symbole} » n'a pas`);
      }
    });
  }

  for (const symbole of Object.keys(symboles)) {
    const siens = lots.filter((l) => l.symbole === symbole);
    if (siens.length === 0) fautes.push(`« ${symbole} » n'a aucune tournure`);
    // Un genre inconnu, un nom absent : il reste une tournure qui n'accorde personne.
    else if (!siens.some((l) => l.textes.some(sansAccord))) fautes.push(`« ${symbole} » n'a pas de tournure sans accord, pour un genre inconnu`);
  }
  for (const symbole of appels.keys()) if (hauteur(appels, symbole, 1) > PROFONDEUR_MAX) fautes.push(`« ${symbole} » : emboîtement en boucle, ou plus profond que ${PROFONDEUR_MAX}`);
  return fautes;
}

const sansAccord = (texte: string) =>
  casesDe(texte).every(({ emboite, cle }) => {
    const c = emboite || !estAccordee(cle) ? null : lireLaCase(cle);
    return !c || !veutLeGenre(c);
  });

/** Bornée : une boucle dépasse la limite et s'arrête là. */
function hauteur(appels: ReadonlyMap<string, ReadonlySet<string>>, symbole: string, niveau: number): number {
  if (niveau > PROFONDEUR_MAX) return niveau;
  return Math.max(niveau, ...[...(appels.get(symbole) ?? [])].map((s) => hauteur(appels, s, niveau + 1)));
}
