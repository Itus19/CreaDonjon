import type { z } from "zod";
import { zMultiattackStep, type Multiattack } from "../schemas/rule-blocks/creatureBlocks";
import { moyenneDegats, npcAttacks, type ActionDeFiche, type NpcAttack } from "./npcRolls";
import { idDeCreature } from "./creatureRecharge";
import { nomSansForme } from "./formesDeMonstre";

/**
 * V4-104 (brique F2) — la multiattaque d'une créature : une action qui
 * enchaîne des attaques nommées (« une Morsure et une Griffe », « trois
 * attaques de Dague »), avec ses variantes (« ou deux attaques de Flamme »,
 * « peut remplacer une attaque par une attaque de Serres »).
 *
 * La brique est de la donnée (`zMultiattack`) : V4-60 la portera dans la
 * fiche de créature standard. D'ici là, elle se lit dans le texte de
 * l'action « Multiattack » du SRD 2024 (`readMultiattack`), comme les
 * attaques se lisent dans le leur (`npcAttackFromAction`). Ce qui ne se lit
 * pas avec certitude rend `null` : la créature garde une attaque par tour,
 * jamais une attaque devinée.
 *
 * Module PUR (règle 19). Le choix de l'attaque à chaque pas est la tactique
 * fixe du moteur (ADR 0121) : l'IA n'en décide rien (ADR 0148).
 */

// V4-60 : le schéma vit avec les autres briques de la fiche de créature (`creatureBlocks.ts`), sans dépendance du moteur.
export { zMultiattack, zMultiattackStep, type Multiattack } from "../schemas/rule-blocks/creatureBlocks";

const NOMBRES: Readonly<Record<string, number>> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const nombre = (mot: string): number | null => NOMBRES[mot.toLowerCase()] ?? (/^\d+$/.test(mot) ? Number(mot) : null);

/** Les noms d'une énumération « A, B, or C » / « A and B », rendus tels que la fiche les écrit ; `null` si l'un est inconnu. */
function nomsConnus(liste: string, connus: readonly string[]): string[] | null {
  const morceaux = liste
    .split(/\s*,\s*(?:or\s+|and\s+)?|\s+or\s+|\s+and\s+/i)
    .map((m) => m.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const m of morceaux) {
    // V4-184 : « Bite » cite « Bite (Wolf or Hybrid Form Only) » (lycanthropes, vampire).
    const trouve = connus.find((c) => c.toLowerCase() === m.toLowerCase()) ?? connus.find((c) => nomSansForme(c).toLowerCase() === m.toLowerCase());
    if (!trouve) return null;
    if (!out.includes(trouve)) out.push(trouve);
  }
  return out.length > 0 ? out : null;
}

/** Les noms de capacités d'un « uses X, Y, or Z [twice] [if available] » (sans vérification : ce ne sont pas des attaques). */
function nomsDUsage(liste: string): string[] {
  return liste
    // V4-60 : « uses either Consume Memories or Dominate Mind » (Aboleth).
    .replace(/^either\s+/i, "")
    .replace(/\s+(?:twice|if available|this turn).*$/i, "")
    .replace(/\s+to cast\b.*$/i, "")
    .replace(/\(([A-Z])\)\s*/g, "")
    .split(/\s*,\s*(?:or\s+|and\s+)?|\s+or\s+|\s+and\s+/i)
    .map((m) => m.trim())
    .filter(Boolean);
}

type Pas = z.infer<typeof zMultiattackStep>;

/** Une variante : « one Bite attack and three other attacks, using Claw or Tail in any combination, and uses Constrict ». */
function lireVariante(texte: string, connus: readonly string[], usages: string[]): Pas[] | null {
  const steps: Pas[] = [];
  let reste = texte.trim();
  // « N [other] attacks, using A or B in any combination » contient des virgules : on le lit d'abord.
  const combinaison = /\b(\w+)\s+(?:other\s+)?attacks?,\s+using\s+(.+?)\s+in any combination/i;
  const morceaux: string[] = [];
  for (;;) {
    const m = combinaison.exec(reste);
    if (!m) break;
    morceaux.push(reste.slice(0, m.index), `@@${m[1]}|${m[2]}`);
    reste = reste.slice(m.index + m[0].length);
  }
  morceaux.push(reste);
  for (const bloc of morceaux) {
    if (bloc.startsWith("@@")) {
      const [n, liste] = bloc.slice(2).split("|") as [string, string];
      const count = nombre(n);
      const attacks = nomsConnus(liste, connus);
      if (count === null || !attacks) return null;
      steps.push({ attacks, count });
      continue;
    }
    for (const brut of bloc.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)) {
      const p = brut.trim().replace(/^(?:it\s+)?(?:makes\s+)?/i, "");
      if (!p) continue;
      const usage = /^(?:it\s+)?(?:can\s+)?uses?\s+(.+)$/i.exec(p);
      if (usage) {
        usages.push(...nomsDUsage(usage[1]!));
        continue;
      }
      const attaque = /^(\w+)\s+(.+?)\s+attacks?$/i.exec(p);
      if (!attaque) {
        // Un nom de capacité seul, suite d'une énumération d'usages (« uses Fling, Lightning Strike, or Swallow »).
        if (usages.length > 0 && /^(?:or\s+)?[A-Z]/.test(p)) {
          usages.push(...nomsDUsage(p.replace(/^or\s+/i, "")));
          continue;
        }
        return null;
      }
      const count = nombre(attaque[1]!);
      const attacks = nomsConnus(attaque[2]!, connus);
      if (count === null || !attacks) return null;
      steps.push({ attacks, count });
    }
  }
  return steps.length > 0 ? steps : null;
}

/**
 * Lit le texte d'une action « Multiattack » du SRD 2024. `actionNames` : les
 * noms des actions de la même fiche ; une attaque citée qui n'y est pas rend
 * `null`. Une variante sous condition (« if it used Hasten this turn ») n'est
 * pas retenue.
 */
export function readMultiattack(text: string, actionNames: readonly string[]): Multiattack | null {
  const phrases = text
    .split(/(?<=\.)\s+(?=[A-Z])/)
    .map((p) => p.trim().replace(/\.$/, ""))
    .filter(Boolean);
  const premiere = phrases[0];
  if (!premiere) return null;
  const corps = /^the\s+.+?\s+makes\s+(.+)$/i.exec(premiere)?.[1];
  if (!corps || /\bas many\b/i.test(corps)) return null;

  const uses: string[] = [];
  const options: { steps: Pas[] }[] = [];
  // « …, or it makes two Hurl Flame attacks » ; « … or uses Holy Burst twice » (une variante sans attaque : un usage).
  const variantes = corps.split(/,?\s+or\s+(?=it\s+makes\b|uses\b)/i);
  for (const [i, v] of variantes.entries()) {
    const net = v.replace(/^it\s+makes\s+/i, "");
    if (i > 0 && /\bif\b/i.test(net)) continue;
    if (i > 0 && /^uses?\b/i.test(net)) {
      uses.push(...nomsDUsage(net.replace(/^uses?\s+/i, "")));
      continue;
    }
    const steps = lireVariante(net, actionNames, uses);
    if (!steps) return null;
    options.push({ steps });
  }
  if (options.length === 0) return null;

  let replace: Multiattack["replace"];
  for (const p of phrases.slice(1)) {
    const r = /^it can replace (one|two|three|any) attacks?\s+with\s+(.+)$/i.exec(p) ?? /^it can replace the .+? attack with (?:(a use of .+))$/i.exec(p);
    if (!r) continue;
    const quoi = r.length === 3 ? r[2]! : r[1]!;
    const combien = r.length === 3 ? r[1]!.toLowerCase() : "one";
    const usage = /^a use of\s+(.+)$/i.exec(quoi);
    if (usage) {
      uses.push(...nomsDUsage(usage[1]!));
      continue;
    }
    const attaque = /^an?\s+(.+?)\s+attack$/i.exec(quoi);
    const noms = attaque ? nomsConnus(attaque[1]!, actionNames) : null;
    if (noms) replace = { count: combien === "any" ? null : nombre(combien), with: noms };
  }

  const uniques = [...new Set(uses)];
  return { options, ...(replace ? { replace } : {}), ...(uniques.length > 0 ? { uses: uniques } : {}) };
}

/**
 * V4-60 (ADR 0160) — une multiattaque écrite en briques cite les actions par
 * leur `id` (stable, gardé par la traduction) ; le moteur, lui, les cherche
 * par le nom affiché. `null` si un `id` ne désigne aucune action de la fiche.
 */
export function multiattaqueEnNoms(m: Multiattack, actions: readonly { name: string; id?: string }[]): Multiattack | null {
  const nom = (id: string): string | null => actions.find((a) => (a.id ?? idDeCreature(a.name)) === id)?.name ?? null;
  const noms = (ids: readonly string[]): string[] | null => {
    const out = ids.map(nom);
    return out.every((n): n is string => n !== null) ? out : null;
  };
  const options: Multiattack["options"] = [];
  for (const o of m.options) {
    const steps: Multiattack["options"][number]["steps"] = [];
    for (const p of o.steps) {
      const attacks = noms(p.attacks);
      if (!attacks) return null;
      steps.push({ attacks, count: p.count });
    }
    options.push({ steps });
  }
  const remplacants = m.replace ? noms(m.replace.with) : null;
  if (m.replace && !remplacants) return null;
  const uses = m.uses?.map((u) => nom(u) ?? u);
  return { options, ...(m.replace && remplacants ? { replace: { count: m.replace.count, with: remplacants } } : {}), ...(uses?.length ? { uses } : {}) };
}

const NOMBRES_FR: Readonly<Record<string, number>> = { une: 1, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8 };

/**
 * V4-60 — la multiattaque d'une fiche saisie en français, dans ses formes
 * simples : « Le dragon effectue trois attaques de Saignée », « … une attaque
 * de Morsure et deux attaques de Griffe ». Une forme plus riche (choix,
 * remplacement, usages) rend `null` : une attaque par tour, jamais devinée.
 */
export function readMultiattackFr(text: string, actionNames: readonly string[]): Multiattack | null {
  const brut = text.trim();
  // « Le dragon effectue trois attaques de Saignée » (SRD officiel) ou « deux attaques de Poing ou deux de Javeline » (saisie personnelle).
  const corps = (/\beffectue\s+(.+?)(?:\.|$)/i.exec(brut)?.[1] ?? /^(.+?)(?:\.|$)/.exec(brut)?.[1])?.trim();
  if (!corps || /\b(?:autant|remplacer|utilise|niveau)\b/i.test(corps)) return null;
  const options: Multiattack["options"] = [];
  for (const variante of corps.split(/\s+ou\s+(?=(?:une?|deux|trois|quatre|cinq|six|sept|huit|\d+)\s)/i)) {
    const steps: z.infer<typeof zMultiattackStep>[] = [];
    for (const morceau of variante.split(/\s*,\s*|\s+et\s+/i)) {
      const m = /^(\w+)\s+(?:attaques?\s+)?(?:de\s+|d['’])(.+)$/i.exec(morceau.trim());
      const count = m ? (NOMBRES_FR[m[1]!.toLowerCase()] ?? (/^\d+$/.test(m[1]!) ? Number(m[1]) : undefined)) : undefined;
      const attacks = m ? nomsConnus(m[2]!, actionNames) : null;
      if (!count || !attacks) return null;
      steps.push({ attacks, count });
    }
    if (steps.length === 0) return null;
    options.push({ steps });
  }
  return options.length > 0 ? { options } : null;
}

/** La multiattaque d'une liste d'actions de fiche : ses briques (`play.multiattack`) d'abord, sinon son texte anglais, puis français. */
export function multiattaqueDesActions(actions: readonly ActionDeFiche[]): Multiattack | null {
  const enBriques = actions.find((a) => a.play?.multiattack);
  if (enBriques?.play?.multiattack) return multiattaqueEnNoms(enBriques.play.multiattack, actions);
  const action = actions.find((a) => /^(multiattack|attaques multiples)\b/i.test(a.name.trim()));
  if (!action) return null;
  const noms = actions.map((a) => a.name);
  return readMultiattack(action.text, noms) ?? readMultiattackFr(action.text, noms);
}

/** Le nombre d'attaques qu'une action Attaque permet : la variante la plus longue (le budget de la table, V3.1-165). */
export function attaquesParAction(m: Multiattack): number {
  return Math.max(...m.options.map((o) => o.steps.reduce((s, p) => s + p.count, 0)));
}

/** Le nombre d'attaques d'une action Attaque pour une fiche de créature : sa multiattaque, sinon 1. */
export function attaquesParActionDesActions(actions: readonly ActionDeFiche[]): number {
  const m = multiattaqueDesActions(actions);
  return m ? attaquesParAction(m) : 1;
}

/**
 * La séquence d'attaques qu'une créature joue dans son tour : pour chaque
 * variante, à chaque pas, l'attaque `utilisable` qui fait le plus de dégâts
 * en moyenne ; un pas sans attaque utilisable est passé. La variante qui
 * totalise le plus de dégâts l'emporte. Puis le remplacement permis, s'il
 * frappe plus fort que l'attaque qu'il remplace. Rien d'utilisable : `[]`.
 */
export function sequenceDeMultiattaque(m: Multiattack, attaques: readonly NpcAttack[], utilisable: (a: NpcAttack) => boolean): NpcAttack[] {
  const parNom = (nom: string) => attaques.find((a) => a.name.toLowerCase() === nom.toLowerCase() && utilisable(a));
  const meilleure = (noms: readonly string[]) =>
    noms
      .map(parNom)
      .filter((a): a is NpcAttack => a !== undefined)
      .sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0];
  let choisie: NpcAttack[] = [];
  for (const option of m.options) {
    const seq: NpcAttack[] = [];
    for (const pas of option.steps) {
      const a = meilleure(pas.attacks);
      if (a) for (let i = 0; i < pas.count; i++) seq.push(a);
    }
    const total = (s: NpcAttack[]) => s.reduce((t, a) => t + moyenneDegats(a), 0);
    if (total(seq) > total(choisie)) choisie = seq;
  }
  const remplacant = m.replace ? meilleure(m.replace.with) : undefined;
  if (m.replace && remplacant) {
    let restant = m.replace.count ?? choisie.length;
    choisie = choisie.map((a) => {
      if (restant > 0 && moyenneDegats(remplacant) > moyenneDegats(a)) {
        restant--;
        return remplacant;
      }
      return a;
    });
  }
  return choisie;
}

/** Les attaques et la multiattaque d'une fiche allégée, lues une fois. */
export function attaquesDeLaFiche(actions: readonly ActionDeFiche[]): { attaques: NpcAttack[]; multiattaque: Multiattack | null } {
  return { attaques: npcAttacks(actions), multiattaque: multiattaqueDesActions(actions) };
}
