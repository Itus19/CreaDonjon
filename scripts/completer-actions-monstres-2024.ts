// V4-135 — Les actions bonus, réactions et actions légendaires des monstres
// du SRD 2024, que `data/srd/srd-2024.json` n'avait pas (l'extraction de V1-D6
// s'arrêtait à la section « Actions »), et leur traduction officielle.
//
// Lit seulement des fichiers, jamais la base :
// - le texte anglais du SRD 5.2.1 (`data/srd/en-source/srd-5.2.1-en.txt`) ;
// - le texte français (`data/srd/fr-source/srd-5.2.1-fr.txt`) ;
// - les noms français des sorts (`scripts/data/spell-fr.json`), pour apparier.
//
// Écrit, avec --write :
// - `bonus_actions`, `reactions`, `legendary_actions` et `legendary_desc` dans
//   chaque monstre de `data/srd/srd-2024.json` ;
// - `data/srd/monstres-actions-fr-2024.json` : pour chaque monstre, les mêmes
//   entrées en français, chacune avec l'`id` de l'entrée anglaise (ADR 0160 :
//   la traduction ne change que les mots, appariés par `id`). `ingest-srd.ts`
//   les verse dans la traduction de la fiche.
//
// La zone d'un monstre va de son nom (la ligne au-dessus de sa ligne de type)
// au nom du monstre suivant, par position dans le texte. La zone française
// s'apparie à l'anglaise par la CA, les PV et leurs dés. Les entrées
// françaises s'apparient aux anglaises par ce qu'elles ont en commun : dés,
// DD, bonus, distances converties, usages, noms d'actions et de sorts cités.
// Une section dont les comptes diffèrent, ou dont l'appariement hésite, est
// listée et laissée en anglais seul : jamais devinée.
//
// Lancement : npx tsx scripts/completer-actions-monstres-2024.ts [--write]

import { readFileSync, writeFileSync } from "node:fs";
import { idDeCreature } from "../src/core/rules/actionDeCreature";
import { parseMonster, toRawMonster } from "./lib/statblock-en";

const WRITE = process.argv.includes("--write");
const SRD_FILE = "data/srd/srd-2024.json";
const FR_OUT = "data/srd/monstres-actions-fr-2024.json";

// Le texte anglais est en Windows-1252 (« · » en 0xB7) ; latin1 en est assez proche pour les en-têtes.
const EN = readFileSync("data/srd/en-source/srd-5.2.1-en.txt", "latin1").replace(/\r/g, "").split("\n");
const FR = readFileSync("data/srd/fr-source/srd-5.2.1-fr.txt", "utf-8").replace(/\r/g, "").split("\n");
const SORTS_FR = JSON.parse(readFileSync("scripts/data/spell-fr.json", "utf-8")) as Record<string, string>;

const SIZE = "(?:Tiny|Small|Medium|Large|Huge|Gargantuan)";
const TYPE = "(?:Aberration|Beast|Celestial|Construct|Dragon|Elemental|Fey|Fiend|Giant|Humanoid|Monstrosity|Ooze|Plant|Undead)";
const TYPE_EN = new RegExp(`^(${SIZE}(?: or ${SIZE})?) (?:Swarm of ${SIZE} )?${TYPE}s?(?:\\s*\\([^)]*\\))?,\\s*.+$`);
const TYPE_FR =
  /^(?:[A-ZÀ-Ö].* de taille (?:TP|P|M|G|TG|Gig)(?: ou (?:TP|P|M|G|TG|Gig))?,\s*(?:Loyale?|Neutre|Chaotique|Sans alignement|Tout alignement|N’importe|non align)|Nuée de taille (?:P|M|G|TG) de .* de taille (?:TP|P),$)/;

/** Les noms de la donnée anglaise qui diffèrent de leur titre dans le SRD 2024. */
const ALIAS: Record<string, string> = {
  Azer: "Azer Sentinel",
  Centaur: "Centaur Trooper",
  Gnoll: "Gnoll Warrior",
  Kobold: "Kobold Warrior",
  Merfolk: "Merfolk Skirmisher",
  Sahuagin: "Sahuagin Warrior",
};

const bruit = (l: string) =>
  /^=== page \d+ ===$/.test(l) ||
  /^\d+$/.test(l) ||
  /System Reference Document 5\.2\.1$/.test(l) ||
  /Document de Référence du Système 5\.2\.1$/.test(l) ||
  l.startsWith("Interdit à la revente") ||
  l.startsWith("ce document pour votre strict usage personnel");

interface Zone {
  nom: string;
  lignes: string[];
}

function zones(lignes: string[], typeRe: RegExp): Zone[] {
  const types = lignes.flatMap((l, i) => (typeRe.test(l.trim()) ? [i] : []));
  const nomAvant = (i: number) => {
    let j = i - 1;
    while (j >= 0 && (lignes[j]!.trim() === "" || bruit(lignes[j]!.trim()))) j--;
    return j;
  };
  return types.map((t, k) => {
    const debut = nomAvant(t);
    const fin = k + 1 < types.length ? nomAvant(types[k + 1]!) : lignes.length;
    return { nom: lignes[debut]!.trim(), lignes: lignes.slice(debut, fin).map((l) => l.trim()) };
  });
}

type Section = "bonus" | "reaction" | "legendary";
const ENTETES_EN: Record<string, Section | "autre"> = { "Bonus Actions": "bonus", Reactions: "reaction", "Legendary Actions": "legendary", Actions: "autre", Traits: "autre", "Lair Actions": "autre" };
const ENTETES_FR: Record<string, Section | "autre"> = {
  "Actions Bonus": "bonus",
  "Action Bonus": "bonus",
  Réactions: "reaction",
  Réaction: "reaction",
  "Actions Légendaires": "legendary",
  "Actions légendaires": "legendary",
  Actions: "autre",
  Action: "autre",
  Traits: "autre",
};

interface Entree {
  name: string;
  desc: string;
}
interface Sections {
  bonus: Entree[];
  reaction: Entree[];
  legendary: Entree[];
  legendaryDesc?: string;
  actions: Entree[];
  traits: Entree[];
}

const ENTETE = /^([A-ZÀ-ÖØ-Þ][^.!?:]{1,89}?)\.(?:\s+(.*))?$/;
const FRAGMENT_EN = /^(The|A|An|If|When|While|This|It|They|You|Once|After|As|In|On|At|Each|Any)\b/;
const FRAGMENT_FR = /^(Le|La|Les|L’|Si|Quand|Lorsque|Une?|Il|Elle|Chaque|Au|À|Dans|En|Sur|Touché)\b/;

/** Un nom d'entrée coupé en deux lignes (« Fantasmagories (recharge après un Repos court ou » / « long). Le manteleur… ») : on recolle tant qu'une parenthèse reste ouverte. */
function recoller(lignes: string[]): string[] {
  const out: string[] = [];
  for (const l of lignes) {
    const prec = out[out.length - 1];
    if (prec !== undefined && (prec.match(/\(/g)?.length ?? 0) > (prec.match(/\)/g)?.length ?? 0) && l && !bruit(l)) out[out.length - 1] = `${prec} ${l}`;
    else out.push(l);
  }
  return out;
}

/** Les titres de groupe qui précèdent le monstre suivant (« Werewolf », « Dragons blancs ») restent en fin de zone : on les retire. */
function sansTitresDeFin(lignes: string[]): string[] {
  const out = [...lignes];
  for (let k = 0; k < 3; k++) {
    while (out.length && (out[out.length - 1] === "" || bruit(out[out.length - 1]!))) out.pop();
    const der = out[out.length - 1];
    if (der === undefined || der.length > 40 || /[.)!:;,]$/.test(der) || /^[a-zà-ÿ\d]/.test(der)) break;
    let j = out.length - 2;
    while (j >= 0 && (out[j] === "" || bruit(out[j]!))) j--;
    if (j < 0 || !/[.)!]$/.test(out[j]!)) break;
    out.pop();
  }
  return out;
}

/** Les entrées d'une section : un en-tête « Nom. texte » ouvre une entrée, à condition que la ligne d'avant finisse une phrase (le texte français est coupé en lignes). */
function entrees(brutes: string[], fragment: RegExp): { avant: string; liste: Entree[] } {
  const lignes = recoller(sansTitresDeFin(brutes));
  const liste: Entree[] = [];
  const avant: string[] = [];
  let precedente = "";
  for (const l of lignes) {
    if (!l || bruit(l)) continue;
    const m = ENTETE.exec(l);
    const finDePhrase = precedente === "" || /[.)!»]\s*$/.test(precedente);
    if (m && finDePhrase && !fragment.test(m[1]!) && !/^(Utilisations|Legendary Action Uses)/.test(l)) {
      liste.push({ name: m[1]!.trim(), desc: (m[2] ?? "").trim() });
    } else if (liste.length > 0) {
      liste[liste.length - 1]!.desc = `${liste[liste.length - 1]!.desc} ${l}`.replace(/\s+/g, " ").trim();
    } else {
      avant.push(l);
    }
    precedente = l;
  }
  // Une phrase courte seule sur sa ligne (« Rien de ce qu’il porte n’est transformé. ») n'est pas une entrée : elle finit la précédente.
  for (let i = liste.length - 1; i > 0; i--) {
    if (liste[i]!.desc === "") {
      liste[i - 1]!.desc = `${liste[i - 1]!.desc} ${liste[i]!.name}.`;
      liste.splice(i, 1);
    }
  }
  // Coupure du PDF français : « attaque- » + « s » ; mots coupés en fin de ligne.
  for (const e of liste) e.desc = e.desc.replace(/(\p{L})- (\p{Ll})/gu, "$1$2");
  // Parenthèse ouvrante perdue dans le PDF français : « Arme spirituelle 2/jour) ».
  for (const e of liste) if (!e.name.includes("(")) e.name = e.name.replace(/ (\d+\/jour)\)$/, " ($1)");
  return { avant: avant.join(" ").replace(/\s+/g, " ").trim(), liste };
}

function sections(z: Zone, entetes: Record<string, Section | "autre">, fragment: RegExp): Sections {
  const out: Sections = { bonus: [], reaction: [], legendary: [], actions: [], traits: [] };
  let courante: Section | "autre" | "actions" | "traits" | null = null;
  let tampon: string[] = [];
  const vider = () => {
    if (courante === null || courante === "autre") return;
    const { avant, liste } = entrees(tampon, fragment);
    if (courante === "actions") out.actions = liste;
    else if (courante === "traits") out.traits = liste;
    else {
      out[courante] = liste;
      if (courante === "legendary" && avant) out.legendaryDesc = avant;
    }
  };
  for (const l of z.lignes) {
    if (l in entetes) {
      vider();
      courante = l === "Actions" || l === "Action" ? "actions" : l === "Traits" ? "traits" : entetes[l]!;
      tampon = [];
      continue;
    }
    if (courante !== null) tampon.push(l);
  }
  vider();
  return out;
}

/** La CA, les PV et leurs dés : de quoi reconnaître le même monstre dans les deux textes. */
function empreinte(z: Zone, langue: "en" | "fr"): string | null {
  const t = z.lignes.slice(0, 14).join(" ");
  const ca = langue === "en" ? /\bAC (\d+)/.exec(t) : /\bCA (\d+)/.exec(t);
  const pv = langue === "en" ? /\bHP (\d+) \(([^)]+)\)/.exec(t) : /\bPv (\d+) \(([^)]+)\)/.exec(t);
  if (!ca || !pv) return null;
  const t2 = z.lignes.slice(0, 30).join(" ");
  const force = langue === "en" ? /\bStr\s*(\d+)/.exec(t2) : /\bFor\s*(\d+)/.exec(t2);
  const sag = langue === "en" ? /\bWis\s*(\d+)/.exec(t2) : /\bSag\s*(\d+)/.exec(t2);
  const fp = langue === "en" ? /\bCR ([\d/]+)/.exec(t2) : /\bFP ([\d/]+)/.exec(t2);
  return `${ca[1]}|${pv[1]}|${pv[2]!.replace(/\s+/g, "").replace("−", "-")}|${force?.[1]}|${sag?.[1]}|${fp?.[1]}`;
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Ce qu'une entrée dit en nombres, comparable d'une langue à l'autre. */
function nombres(texte: string, langue: "en" | "fr"): Set<string> {
  const s = new Set<string>();
  for (const m of texte.matchAll(/(\d+)d(\d+)/g)) s.add(`d:${m[1]}d${m[2]}`);
  for (const m of texte.matchAll(langue === "en" ? /\bDC (\d+)/g : /\bDD (\d+)/g)) s.add(`dd:${m[1]}`);
  for (const m of texte.matchAll(/\+(\d+)\b/g)) s.add(`b:${m[1]}`);
  for (const m of texte.matchAll(/(\d+)\s*\(\d+d/g)) s.add(`moy:${m[1]}`);
  if (langue === "en") {
    for (const m of texte.matchAll(/(\d+)(?:-foot|-ft\.| feet| ft\.)/g)) s.add(`m:${Math.round(Number(m[1]) * 0.3 * 10) / 10}`);
    for (const m of texte.matchAll(/(\d+)\/Day/gi)) s.add(`j:${m[1]}`);
  } else {
    for (const m of texte.matchAll(/(\d+(?:,\d+)?)\s*m\b/g)) s.add(`m:${Number(m[1]!.replace(",", "."))}`);
    for (const m of texte.matchAll(/(\d+)\/jour/gi)) s.add(`j:${m[1]}`);
  }
  return s;
}

/** Les noms cités (actions de la créature, sorts), ramenés en français sans accents. */
function cites(texte: string, langue: "en" | "fr", nomsActions: Map<string, string>): Set<string> {
  const s = new Set<string>();
  const t = langue === "en" ? texte : sansAccents(texte);
  if (langue === "en") {
    for (const [en, fr] of nomsActions) if (new RegExp(`\\b${en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(texte)) s.add(sansAccents(fr));
    for (const [en, fr] of Object.entries(SORTS_FR)) if (new RegExp(`\\b${en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(texte)) s.add(sansAccents(fr));
    if (/\bSpellcasting\b/.test(texte)) s.add("incantation");
  } else {
    for (const fr of nomsActions.values()) if (t.includes(sansAccents(fr))) s.add(sansAccents(fr));
    for (const fr of Object.values(SORTS_FR)) if (t.includes(sansAccents(fr))) s.add(sansAccents(fr));
    if (t.includes("incantation")) s.add("incantation");
  }
  return s;
}

/** Des mots de règle qui se répondent d'une langue à l'autre : un indice de plus quand les nombres ne départagent pas. */
const LEXIQUE: [RegExp, RegExp][] = [
  [/\bHide\b/, /furtivit/],
  [/\bDash\b/, /foncer/],
  [/\bDisengage\b/, /desengag/],
  [/\bDodge\b/, /esquiv/],
  [/\bOpportunity Attack/, /attaques? d.opportunite/],
  [/\bshape-shift/i, /aspect/],
  [/\bteleport/i, /telepor/],
  [/\bHit Points\b/, /points de vie/],
  [/\bSpeed\b/, /vitesse/],
  [/\bFrightened\b/, /effraye/],
  [/\bCharmed\b/, /charme/],
  [/\bGrappled\b/, /agrippe/],
  [/\bProne\b/, /a terre/],
  [/\bRestrained\b/, /entrave/],
  [/\bInvisible\b/, /invisible/],
  [/\bPoisoned\b/, /empoisonne/],
  [/\bStunned\b/, /etourdi/],
  [/\bParalyzed\b/, /paralyse/],
  [/\bIncapacitated\b/, /neutralise/],
  [/\bBlinded\b/, /aveugle/],
];

function lexique(en: string, fr: string): number {
  const f = sansAccents(fr);
  return LEXIQUE.reduce((acc, [e, r]) => acc + (e.test(en) && r.test(f) ? 1 : 0), 0);
}

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}

/** L'appariement des entrées françaises aux anglaises (indice français pour chaque anglaise), ou `null` s'il hésite. */
function apparier(en: Entree[], fr: Entree[], nomsActions: Map<string, string>): number[] | null {
  const n = en.length;
  if (n !== fr.length) return null;
  if (n === 0) return [];
  if (n > 7) return null;
  const score = en.map((e) => {
    const ne = nombres(`${e.name}. ${e.desc}`, "en");
    const ce = cites(e.desc, "en", nomsActions);
    return fr.map((f) => {
      const nf = nombres(`${f.name}. ${f.desc}`, "fr");
      const cf = cites(f.desc, "fr", nomsActions);
      let s = 0;
      for (const x of ne) if (nf.has(x)) s += 3;
      for (const x of ce) if (cf.has(x)) s += 2;
      s += lexique(e.desc, f.desc);
      // Une longueur de texte voisine (le français est ~1,2 fois plus long).
      s -= Math.abs(Math.log((f.desc.length + 20) / (1.2 * (e.desc.length + 20))));
      return s;
    });
  });
  let meilleure: { p: number[]; s: number } | null = null;
  let seconde = -Infinity;
  for (const p of permutations(n)) {
    const s = p.reduce((acc, j, i) => acc + score[i]![j]!, 0);
    if (!meilleure || s > meilleure.s) {
      if (meilleure) seconde = Math.max(seconde, meilleure.s);
      meilleure = { p, s };
    } else seconde = Math.max(seconde, s);
  }
  if (!meilleure) return null;
  // Un seul candidat : rien à départager. Sinon, un écart net d'au moins un point.
  if (n > 1 && meilleure.s - seconde < 1) return null;
  return meilleure.p;
}

/**
 * V4-139 — les blocs du texte anglais qui ne sont pas des créatures à
 * ajouter au bestiaire : chacun avec sa raison. Les autres blocs absents de
 * `srd-2024.json` y entrent, avec leur traduction.
 */
const ECARTEES: Record<string, string> = {
  "Otherworldly Steed": "créature convoquée, déjà dans summoned-creatures-2024.json",
  "Draconic Spirit": "créature convoquée, déjà dans summoned-creatures-2024.json",
  "Giant Insect": "créature du sort Insecte géant : CA et PV dépendent du niveau du sort",
  "Avatar of Death": "créature de la carte Crâne du Paquet merveilleux : ses PV valent la moitié de ceux de qui la tire",
};

/**
 * Le texte anglais met parfois deux entrées sur une ligne (« Multiattack. The
 * archelon makes two Bite attacks. Bite. Melee Attack Roll: +6… ») : on coupe
 * avant un nom suivi d'un jet d'attaque ou de sauvegarde, seul début d'entrée
 * qu'on ne confond pas avec une phrase.
 */
const scinder = (z: Zone): Zone => ({
  nom: z.nom,
  lignes: z.lignes.flatMap((l) =>
    l
      .replace(
        /([.)])\s+([A-Z][A-Za-z' ()/,-]{1,40}?)\.\s+(?=(?:Melee or Ranged|Melee|Ranged) Attack Roll|(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw)/g,
        "$1\n$2. ",
      )
      .split("\n"),
  ),
});

const slugDe = (nom: string) => nom.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

interface MonstreSrd {
  index: string;
  name: string;
  actions: { name: string; desc?: string }[];
  bonus_actions?: Entree[];
  reactions?: Entree[];
  legendary_actions?: Entree[];
  legendary_desc?: string;
}

function main() {
  const srd = JSON.parse(readFileSync(SRD_FILE, "utf-8")) as Record<string, unknown> & { Monsters: MonstreSrd[] };
  const zonesEn = new Map(zones(EN, TYPE_EN).map((z) => [z.nom, z]));
  const zonesFr = zones(FR, TYPE_FR);
  const frParEmpreinte = new Map<string, Zone[]>();
  for (const z of zonesFr) {
    const e = empreinte(z, "fr");
    if (e) frParEmpreinte.set(e, [...(frParEmpreinte.get(e) ?? []), z]);
  }

  type Traduites = (Entree & { id: string })[];
  const traductions: Record<
    string,
    { name_en: string; name?: string; traits?: Traduites; actions?: Traduites; bonus_actions?: Traduites; reactions?: Traduites; legendary_actions?: Traduites }
  > = {};

  // V4-139 : les créatures du texte anglais absentes du bestiaire.
  const connus = new Set(srd.Monsters.map((m) => ALIAS[m.name] ?? m.name));
  const nouveaux = new Set<string>();
  const ecartees: string[] = [];
  for (const [nom, z] of zonesEn) {
    if (connus.has(nom)) continue;
    if (ECARTEES[nom]) {
      ecartees.push(`${nom} : ${ECARTEES[nom]}`);
      continue;
    }
    const index = slugDe(nom);
    const lu = parseMonster(index, nom, sansTitresDeFin(scinder(z).lignes));
    if (!lu.monster) {
      ecartees.push(`${nom} : ${lu.error}`);
      continue;
    }
    const brut = toRawMonster(lu.monster, index) as unknown as MonstreSrd;
    const deja = srd.Monsters.findIndex((m) => m.index === index);
    if (deja >= 0) srd.Monsters[deja] = brut;
    else srd.Monsters.push(brut);
    nouveaux.add(index);
  }
  const compte = { bonus: 0, reaction: 0, legendary: 0, frBonus: 0, frReaction: 0, frLegendary: 0 };
  const ecarts: string[] = [];

  for (const m of srd.Monsters) {
    const zEn = zonesEn.get(ALIAS[m.name] ?? m.name);
    if (!zEn) {
      ecarts.push(`${m.name} : zone anglaise introuvable`);
      continue;
    }
    const nouveau = nouveaux.has(m.index);
    const sEn = sections(nouveau ? scinder(zEn) : zEn, ENTETES_EN, FRAGMENT_EN);
    if (!nouveau && sEn.bonus.length + sEn.reaction.length + sEn.legendary.length === 0) continue;
    if (sEn.bonus.length) m.bonus_actions = sEn.bonus;
    if (sEn.reaction.length) m.reactions = sEn.reaction;
    if (sEn.legendary.length) {
      // Les trois monstres qui avaient déjà leurs actions légendaires (avec DD et dégâts chiffrés) les gardent.
      if (!m.legendary_actions?.length) m.legendary_actions = sEn.legendary;
      if (sEn.legendaryDesc) m.legendary_desc = sEn.legendaryDesc;
    }
    compte.bonus += sEn.bonus.length;
    compte.reaction += sEn.reaction.length;
    compte.legendary += sEn.legendary.length ? 1 : 0;

    const e = empreinte(zEn, "en");
    const candidats = e ? (frParEmpreinte.get(e) ?? []) : [];
    if (candidats.length !== 1) {
      ecarts.push(`${m.name} : ${candidats.length} zone(s) française(s) pour l'empreinte ${e}`);
      continue;
    }
    const sFr = sections(candidats[0]!, ENTETES_FR, FRAGMENT_FR);
    // Les noms des actions, pour reconnaître une action citée (« one Rend attack » / « une attaque de Saignée »).
    const nomsActions = new Map<string, string>();
    const pa = apparier(
      sEn.actions.map((a) => ({ name: a.name, desc: a.desc })),
      sFr.actions,
      new Map(),
    );
    if (pa) sEn.actions.forEach((a, i) => nomsActions.set(a.name.replace(/\s*\(.*$/, ""), sFr.actions[pa[i]!]!.name.replace(/\s*\(.*$/, "")));
    const t: (typeof traductions)[string] = { name_en: m.name };
    if (nouveau) {
      // Une créature ajoutée n'a encore aucune traduction : son nom, ses traits et ses actions aussi.
      t.name = candidats[0]!.nom;
      for (const [en, fr, champ] of [
        [sEn.traits, sFr.traits, "traits"],
        [sEn.actions, sFr.actions, "actions"],
      ] as const) {
        const p = champ === "actions" ? pa : apparier(en, fr, nomsActions);
        if (!p) {
          ecarts.push(`${m.name} / ${champ} : ${en.length} en anglais, ${fr.length} en français${en.length === fr.length ? ", appariement incertain" : ""}`);
          continue;
        }
        t[champ] = en.map((a, i) => ({ id: idDeCreature(a.name), name: fr[p[i]!]!.name, desc: fr[p[i]!]!.desc }));
      }
    }
    for (const [cle, champ] of [
      ["bonus", "bonus_actions"],
      ["reaction", "reactions"],
      ["legendary", "legendary_actions"],
    ] as const) {
      const en = sEn[cle];
      if (!en.length) continue;
      const fr = sFr[cle];
      const p = apparier(en, fr, nomsActions);
      if (!p) {
        ecarts.push(`${m.name} / ${cle} : ${en.length} en anglais, ${fr.length} en français${en.length === fr.length ? ", appariement incertain" : ""}`);
        continue;
      }
      if (process.env.PAIRES && en.length > 1) console.log(`${m.name} / ${cle} : ${en.map((a, i) => `${a.name} → ${fr[p[i]!]!.name}`).join(" ; ")}`);
      t[champ] = en.map((a, i) => ({ id: idDeCreature(a.name), name: fr[p[i]!]!.name, desc: fr[p[i]!]!.desc }));
      if (cle === "bonus") compte.frBonus += en.length;
      if (cle === "reaction") compte.frReaction += en.length;
      if (cle === "legendary") compte.frLegendary += 1;
    }
    if (t.name || t.bonus_actions || t.reactions || t.legendary_actions) traductions[m.index] = t;
  }

  console.log(
    `Anglais : ${compte.bonus} actions bonus, ${compte.reaction} réactions, ${compte.legendary} blocs légendaires.\n` +
      `Français appariés : ${compte.frBonus} actions bonus, ${compte.frReaction} réactions, ${compte.frLegendary} blocs légendaires.`,
  );
  console.log(`Créatures ajoutées au bestiaire : ${nouveaux.size} (${[...nouveaux].join(", ")}).`);
  if (ecartees.length) console.log(`Blocs écartés (${ecartees.length}) :\n- ${ecartees.join("\n- ")}`);
  if (ecarts.length) console.log(`\nÀ relire (${ecarts.length}) :\n- ${ecarts.join("\n- ")}`);
  if (process.env.DETAIL) {
    const cle = process.env.DETAIL;
    const m = srd.Monsters.find((x) => x.index === cle);
    console.log(JSON.stringify({ en: { b: m?.bonus_actions, r: m?.reactions, l: m?.legendary_actions, d: m?.legendary_desc }, fr: traductions[cle] }, null, 1));
  }
  if (!WRITE) {
    console.log("\nÀ blanc : rien d'écrit (--write pour écrire).");
    return;
  }
  writeFileSync(SRD_FILE, `${JSON.stringify(srd, null, 2)}\n`);
  writeFileSync(FR_OUT, `${JSON.stringify(traductions, null, 2)}\n`);
  console.log(`Écrit : ${SRD_FILE}, ${FR_OUT}.`);
}

main();
