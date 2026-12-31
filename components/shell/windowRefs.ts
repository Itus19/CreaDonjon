import { ecrireDisposition, type Disposition } from "@/lib/ui/volets";
import type { EntityWindowData } from "@/src/server/services/entityWindow";
import type { RuleEntryDetail } from "@/src/server/services/rules";
import type { MjToolWindowData } from "./mjToolWindows";

/** Cles fixes des neuf outils MJ (retour utilisateur, V2-M7 suite : "les fenetres des outils MJ [...] comme celles des regles ou du wiki") — jamais dynamiques (contrairement a une entite/regle, tirees d'une table), donc une union litterale plutot qu'un `string` libre. */
export const MJ_TOOL_KEYS = [
  "chat",
  "gestion-campagne",
  "journal-historique",
  "probabilites",
  "rencontres",
  "initiative",
  "creation-personnage",
  "calendrier",
  "personnalisation",
  "regles-actives",
  "publication",
  "generateurs",
  "notes",
  "calendrier-reel",
  "livre-de-sessions",
  "table",
  "afflictions",
  "milieu",
] as const;
export type MjToolKey = (typeof MJ_TOOL_KEYS)[number];

export const MJ_TOOL_LABELS: Record<MjToolKey, string> = {
  chat: "Chat",
  "gestion-campagne": "Gestion de campagne",
  "journal-historique": "Journal d'historique",
  probabilites: "Probabilités",
  rencontres: "Rencontres",
  initiative: "Initiative",
  "creation-personnage": "Création de personnage",
  calendrier: "Calendrier",
  personnalisation: "Personnalisation",
  "regles-actives": "Règles actives",
  publication: "Publication",
  generateurs: "Générateurs",
  notes: "Bloc-notes",
  "calendrier-reel": "Calendrier réel",
  "livre-de-sessions": "Livre de sessions",
  table: "Table",
  afflictions: "Afflictions",
  milieu: "Milieu",
};

/**
 * Cles fixes des formulaires de creation de regle maison (retour
 * utilisateur : "que cette fenetre de creation d'historique, de don ou de
 * n'importe quelle regle soit une fenetre mobile comme les autres fiches" —
 * pouvoir ouvrir "creer un don" par-dessus "creer un historique" sans perdre
 * son brouillon) — meme motif ferme que `MJ_TOOL_KEYS` : ces formulaires ne
 * sont pas tires d'une table, une union litterale suffit.
 */
export const RULE_TOOL_KEYS = ["nouvel-historique", "nouveau-don", "nouvelle-arme", "nouvelle-sous-classe", "nouveau-sort", "nouvel-etat", "nouvelle-espece", "nouvelle-langue", "nouvel-objet", "nouvelle-creature", "nouvelle-classe", "bac-a-sable", "bac-a-sable-declencheurs"] as const;
export type RuleToolKey = (typeof RULE_TOOL_KEYS)[number];

export const RULE_TOOL_LABELS: Record<RuleToolKey, string> = {
  "nouvel-historique": "Créer un historique personnalisé",
  "nouveau-don": "Créer un don ou une aptitude",
  "nouvelle-arme": "Créer une arme maison",
  "nouvelle-sous-classe": "Créer une sous-classe",
  "nouveau-sort": "Créer un sort",
  "nouvel-etat": "Créer un état",
  "nouvelle-espece": "Créer une espèce ou un lignage",
  "nouvelle-langue": "Créer une langue",
  "nouvel-objet": "Créer un objet",
  "nouvelle-creature": "Créer une créature",
  "nouvelle-classe": "Créer une classe",
  "bac-a-sable": "Bac à sable de formule",
  "bac-a-sable-declencheurs": "Bac à sable de déclencheurs",
};

/**
 * Adressage d'une fenetre ouverte (ADR-0011) : `?avec=` melange desormais
 * des entites de monde, des entrees de regle et des outils MJ. Prefixe
 * explicite (`entite:`/`regle:`/`outil:`) plutot que deviner le type en
 * cherchant la cle dans plusieurs tables — plus rapide, jamais ambigu si un
 * slug existe des deux cotes.
 */
export type WindowRef =
  | { kind: "entity"; key: string }
  | { kind: "rule"; key: string }
  | { kind: "mj"; key: MjToolKey }
  | { kind: "rule-tool"; key: RuleToolKey };

const PREFIX: Record<WindowRef["kind"], string> = {
  entity: "entite",
  rule: "regle",
  mj: "outil",
  "rule-tool": "outil-regle",
};

export function refId(ref: WindowRef): string {
  return `${PREFIX[ref.kind]}:${ref.key}`;
}

export function parseRefId(id: string): WindowRef | null {
  const sep = id.indexOf(":");
  if (sep < 0) return null;
  const prefix = id.slice(0, sep);
  const key = id.slice(sep + 1);
  if (key.length === 0) return null;
  if (prefix === PREFIX.entity) return { kind: "entity", key };
  if (prefix === PREFIX.rule) return { kind: "rule", key };
  if (prefix === PREFIX.mj && (MJ_TOOL_KEYS as readonly string[]).includes(key)) return { kind: "mj", key: key as MjToolKey };
  if (prefix === PREFIX["rule-tool"] && (RULE_TOOL_KEYS as readonly string[]).includes(key)) {
    return { kind: "rule-tool", key: key as RuleToolKey };
  }
  return null;
}

export function parseAvecParam(value: string | null): WindowRef[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(parseRefId)
    .filter((ref): ref is WindowRef => ref !== null);
}

export function serializeAvecParam(refs: WindowRef[]): string {
  return refs.map(refId).join(",");
}

/**
 * La requête (`?avec=…&volets=…`, vide sans fiche) qui emporte les fiches
 * `refs` et leur place dans les volets (V3.1-20) vers une autre page.
 */
export function requeteFenetres(refs: WindowRef[], disposition: Disposition | null): string {
  if (refs.length === 0) return "";
  const params = new URLSearchParams({ avec: serializeAvecParam(refs) });
  const volets = disposition ? ecrireDisposition(disposition) : null;
  if (volets) params.set("volets", volets);
  return `?${params.toString()}`;
}

export function refsEqual(a: WindowRef, b: WindowRef): boolean {
  return a.kind === b.kind && a.key === b.key;
}

export function mjToolHref(worldSlug: string, key: MjToolKey): string {
  // `/mj` (racine) est desormais l'accueil neutre de la section, jamais un
  // outil precis (retour utilisateur : "les boutons rouges pour fermer les
  // fenetres MJ ne fonctionnent pas" — "Gestion de campagne" vivait sur
  // cette racine, donc fermer sa fenetre y renaviguait vers elle-meme).
  return `/m/${worldSlug}/mj/${key}`;
}

export function windowHref(worldSlug: string, ref: WindowRef): string {
  if (ref.kind === "entity") return `/m/${worldSlug}/f/${ref.key}`;
  if (ref.kind === "rule") return `/m/${worldSlug}/regles/${ref.key}`;
  if (ref.kind === "rule-tool") return `/m/${worldSlug}/regles/${ref.key}`;
  return mjToolHref(worldSlug, ref.key);
}

export function sectionHomeHref(worldSlug: string, kind: WindowRef["kind"]): string {
  if (kind === "entity") return `/m/${worldSlug}`;
  if (kind === "rule" || kind === "rule-tool") return `/m/${worldSlug}/regles`;
  return `/m/${worldSlug}/mj`;
}

/** Nom/badge d'une fenetre a partir de son ref et, pour entite/regle, de sa donnee recuperee — le meme calcul servait deux fois (rendu, onglet reduit V2-K4). Un outil MJ a un nom fixe (`MJ_TOOL_LABELS`), jamais de badge — il n'a pas de "type" au sens d'une entite/regle. */
export function windowContentLabel(
  ref: WindowRef,
  data: EntityWindowData | RuleEntryDetail | MjToolWindowData | undefined
): { name: string; badge: string | null } {
  if (ref.kind === "mj") return { name: MJ_TOOL_LABELS[ref.key], badge: null };
  if (ref.kind === "rule-tool") return { name: RULE_TOOL_LABELS[ref.key], badge: null };
  if (!data || !("entity" in data || "entryType" in data)) return { name: ref.key, badge: null };
  if ("entity" in data) return { name: data.entity.name, badge: data.entity.entity_kind };
  return { name: data.name, badge: data.entryType };
}
