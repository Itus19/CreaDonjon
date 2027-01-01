import { z } from "zod";
import { VOIX_ECRITES, type VoixEcrites } from "../plume/voix";

/**
 * V3.2-5 (élargi le 26 novembre 2026) — Le réglage « Récit » d'une partie :
 * comment la narration s'adresse à la personne qui joue, sur quel registre,
 * si les scènes intimes sont permises, et (V3.2-91) la violence crue et les
 * thèmes durs, coupés par défaut comme elles. Il vit dans
 * `campaigns.table_settings.recit` (jsonb, aucune migration) et ne voyage
 * que jusqu'à la consigne du modèle : le moteur n'en lit rien, sauf ce que
 * la plume lit pour écrire : `personne`, `voix` (V4-309), `registre_plume` (V4-308), `richesse_plume` et `causes_plume` (V4-316), `violence_crue`, et le ton de l'intime (V4-388).
 *
 * V3.2-174 — Chaque contenu mature a un ton préréglé (`MATURE_TONES` :
 * pudique, romancé, cru) qui choisit une consigne écrite d'avance
 * (`narrationPrompt.ts`), et un champ libre pour l'affiner. Les identifiants
 * des tons sont en anglais (règle 15) ; les clés gardent le français du
 * réglage, comme leurs voisines.
 *
 * Le registre est une consigne de la personne qui possède la partie, pas un
 * contenu du wiki : il entre dans la consigne système, sans balise de données
 * (règle 10, qui vise le contenu du monde).
 */

/**
 * V4-17, V4-225 — Le cran du récit (ADR 0148) : combien l'IA raconte, selon la
 * machine. `aucun` : « sans récit », aucun appel d'IA ne part (ni récit, ni
 * classement, ni portrait), le fil montre les faits du moteur. `petit`, `moyen`,
 * `grand` : l'IA conte, plus ou moins longuement et avec plus ou moins de
 * matière (`src/core/ai/cransDuRecit.ts`). `reformule` (V4-317) : le moteur
 * raconte, comme à `aucun`, et un modèle minuscule récrit son texte quand il
 * répond (`src/core/plume/reformulation.ts`). Le jeu est le même à tous les crans :
 * le cran ne change que ce qui est raconté.
 */
export const RECIT_CRANS = ["aucun", "reformule", "petit", "moyen", "grand"] as const;
export type RecitCran = (typeof RECIT_CRANS)[number];
/** Les crans où l'IA raconte. */
export type CranConte = Exclude<RecitCran, "aucun" | "reformule">;
export const DEFAULT_RECIT_CRAN: RecitCran = "grand";

export const RECIT_PERSONNES = ["tu", "vous", "il"] as const;
export type RecitPersonne = (typeof RECIT_PERSONNES)[number];

/** V4-308 — Le ton du texte que le moteur écrit lui-même (`specs/plume-du-moteur.md` §8). Le champ libre `registre` reste la consigne du modèle. */
export const REGISTRES_DU_RECIT = ["sobre", "apre", "soutenu"] as const;
export type RegistreDuRecit = (typeof REGISTRES_DU_RECIT)[number];

/** V4-316 — Combien la plume en dit : `breve` retire une phrase à chaque longueur visée et tait ce qui se sent ; les faits restent. */
export const RICHESSES_DE_LA_PLUME = ["breve", "detaillee"] as const;
export type RichesseDeLaPlume = (typeof RICHESSES_DE_LA_PLUME)[number];

/** Bornes de colonne : de quoi écrire une page de consignes, pas un roman. */
export const REGISTRE_MAX = 2000;
export const STYLE_INTIME_MAX = 4000;
/** V3.2-174 — la même borne pour les précisions de chaque contenu mature. */
export const STYLE_MATURE_MAX = STYLE_INTIME_MAX;

/** V3.2-174 — le ton d'un contenu mature : pudique, romancé ou cru. */
export const MATURE_TONES = ["modest", "romantic", "raw"] as const;
export type MatureTone = (typeof MATURE_TONES)[number];
/** Le ton d'un contenu qu'on allume sans rien choisir : le milieu. */
export const DEFAULT_MATURE_TONE: MatureTone = "romantic";
const zMatureTone = z.enum(MATURE_TONES);

/** V3.2-174 — les trois contenus matures, avec le nom de leurs trois champs. */
export const MATURE_CONTENTS = {
  intime: { actif: "scenes_intimes", ton: "ton_intime", style: "style_intime" },
  violence: { actif: "violence_crue", ton: "ton_violence", style: "style_violence" },
  durs: { actif: "themes_durs", ton: "ton_durs", style: "style_durs" },
} as const;
export type MatureContent = keyof typeof MATURE_CONTENTS;

/** V4-390 — Ce que la plume montre d'un contenu mature. Éteint, il force le cran sobre : l'issue sans le détail. */
export type CranDeViolence = MatureTone;
export const cranDeViolence = (r: Pick<RecitSettings, "violence_crue" | "ton_violence">): CranDeViolence => (r.violence_crue ? r.ton_violence : "modest");

/** V4-388 — Le ton des scènes intimes ; `null` : le réglage est éteint, l'issue se dit en une phrase et rien de plus. */
export const cranDeLIntime = (r: Pick<RecitSettings, "scenes_intimes" | "ton_intime">): MatureTone | null => (r.scenes_intimes ? r.ton_intime : null);
/** V4-388 — Les étapes d'une nuit se jouent une à une aux deux tons qui les racontent ; le pudique s'arrête au seuil. */
export const joueLesEtapes = (r: Pick<RecitSettings, "scenes_intimes" | "ton_intime">): boolean => r.scenes_intimes && r.ton_intime !== "modest";

export interface RecitSettings {
  /** V4-225 — `aucun` : le moteur seul, aucune IA appelée. V4-317 — `reformule` : le moteur seul, son texte récrit ensuite. */
  cran: RecitCran;
  /**
   * V4-17 — au cran `grand` seulement, l'ancien récit structuré, qui propose
   * aussi au moteur (quêtes, rumeurs, rendez-vous…). Une transition : il
   * disparaît quand le moteur aura repris ces familles (V4-21 à V4-24). Aux
   * autres crans il est sans effet (`iaPropose`).
   */
  ia_propose: boolean;
  personne: RecitPersonne;
  /** V4-309 — les façons de prononcer dans les répliques : bien marquées, légères, ou dites en une phrase à côté. Vaut à tous les crans. */
  voix: VoixEcrites;
  /** V4-308 — le ton de la plume du moteur. Vaut à tous les crans. */
  registre_plume: RegistreDuRecit;
  /** V4-316 — la longueur de la plume du moteur. */
  richesse_plume: RichesseDeLaPlume;
  /** V4-316 — sous la scène, pourquoi elle a le droit de dire un détail sensible (« la nuit, dedans, sans lumière »). Coupé par défaut. */
  causes_plume: boolean;
  /** Le ton général, en texte libre : la consigne du modèle. */
  registre: string;
  /** Coupé par défaut. Allumé, `style_intime` rejoint la consigne. */
  scenes_intimes: boolean;
  /** V3.2-174 — le ton préréglé des scènes intimes. */
  ton_intime: MatureTone;
  /** V4-388 — au ton cru : les tournures les plus explicites, celles que l'auteur a fournies (V4-389). Coupé par défaut. */
  intime_explicite: boolean;
  /** Les précisions de la table, ajoutées au ton. */
  style_intime: string;
  /** V3.2-91 — la violence montrée (blessures, sang). Coupée par défaut. */
  violence_crue: boolean;
  ton_violence: MatureTone;
  style_violence: string;
  /** V3.2-91 — thèmes durs (torture, maltraitance, cruauté) mis en scène plutôt qu'évités. Coupés par défaut. */
  themes_durs: boolean;
  ton_durs: MatureTone;
  style_durs: string;
}

/** Le registre écrit par l'auteur le 26 novembre 2026, valeur de départ de toute partie. */
export const REGISTRE_PAR_DEFAUT =
  "Sombre et réaliste, inspiré du Witcher : monde moralement ambigu, choix coûteux, victoires qui se paient d'un prix. " +
  "Violence, politique, désir et mort sont traités avec la même honnêteté brute. " +
  "La lumière et l'obscurité coexistent : ni utopie, ni désespoir permanent. " +
  "L'humour naît naturellement des situations et des personnalités, sans jamais forcer le trait.";

export const DEFAULT_RECIT: RecitSettings = {
  cran: DEFAULT_RECIT_CRAN,
  ia_propose: true,
  personne: "tu",
  voix: "marquees",
  // Celui du réglage « Récit » de l'auteur, `REGISTRE_PAR_DEFAUT`.
  registre_plume: "apre",
  richesse_plume: "detaillee",
  causes_plume: false,
  registre: REGISTRE_PAR_DEFAUT,
  scenes_intimes: false,
  ton_intime: DEFAULT_MATURE_TONE,
  intime_explicite: false,
  style_intime: "",
  violence_crue: false,
  ton_violence: DEFAULT_MATURE_TONE,
  style_violence: "",
  themes_durs: false,
  ton_durs: DEFAULT_MATURE_TONE,
  style_durs: "",
};

/** Schéma d'ÉCRITURE : partiel, strict, borné. Un texte vide est permis (le registre retombe alors sur rien). */
export const zRecitPatch = z
  .object({
    cran: z.enum(RECIT_CRANS).optional(),
    ia_propose: z.boolean().optional(),
    personne: z.enum(RECIT_PERSONNES).optional(),
    voix: z.enum(VOIX_ECRITES).optional(),
    registre_plume: z.enum(REGISTRES_DU_RECIT).optional(),
    richesse_plume: z.enum(RICHESSES_DE_LA_PLUME).optional(),
    causes_plume: z.boolean().optional(),
    registre: z.string().max(REGISTRE_MAX).optional(),
    scenes_intimes: z.boolean().optional(),
    ton_intime: zMatureTone.optional(),
    intime_explicite: z.boolean().optional(),
    style_intime: z.string().max(STYLE_MATURE_MAX).optional(),
    violence_crue: z.boolean().optional(),
    ton_violence: zMatureTone.optional(),
    style_violence: z.string().max(STYLE_MATURE_MAX).optional(),
    themes_durs: z.boolean().optional(),
    ton_durs: zMatureTone.optional(),
    style_durs: z.string().max(STYLE_MATURE_MAX).optional(),
  })
  .strict();
export type RecitPatch = z.infer<typeof zRecitPatch>;

const lireTon = (v: unknown): MatureTone => zMatureTone.safeParse(v).data ?? DEFAULT_MATURE_TONE;
const lireStyle = (v: unknown): string => (typeof v === "string" ? v.slice(0, STYLE_MATURE_MAX) : "");

/**
 * LECTURE : champ par champ, une valeur illisible retombe sur le défaut
 * (contenus coupés, ton romancé). Une partie d'avant V3.2-174 n'a pas de ton :
 * elle lit « romancé », et son style des scènes intimes est gardé. Une partie
 * d'avant V4-17 porte le cran `recit`, ou aucun : elle lit `grand`, où l'IA
 * propose encore, c'est-à-dire exactement le récit qu'elle avait.
 */
export function parseRecit(raw: unknown): RecitSettings {
  const source = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const personne = z.enum(RECIT_PERSONNES).safeParse(source.personne);
  const cran = z.enum(RECIT_CRANS).safeParse(source.cran);
  return {
    cran: cran.success ? cran.data : DEFAULT_RECIT_CRAN,
    ia_propose: source.ia_propose !== false,
    personne: personne.success ? personne.data : DEFAULT_RECIT.personne,
    voix: z.enum(VOIX_ECRITES).safeParse(source.voix).data ?? DEFAULT_RECIT.voix,
    registre_plume: z.enum(REGISTRES_DU_RECIT).safeParse(source.registre_plume).data ?? DEFAULT_RECIT.registre_plume,
    richesse_plume: z.enum(RICHESSES_DE_LA_PLUME).safeParse(source.richesse_plume).data ?? DEFAULT_RECIT.richesse_plume,
    causes_plume: source.causes_plume === true,
    registre: typeof source.registre === "string" ? source.registre.slice(0, REGISTRE_MAX) : DEFAULT_RECIT.registre,
    scenes_intimes: source.scenes_intimes === true,
    ton_intime: lireTon(source.ton_intime),
    intime_explicite: source.intime_explicite === true,
    style_intime: lireStyle(source.style_intime),
    violence_crue: source.violence_crue === true,
    ton_violence: lireTon(source.ton_violence),
    style_violence: lireStyle(source.style_violence),
    themes_durs: source.themes_durs === true,
    ton_durs: lireTon(source.ton_durs),
    style_durs: lireStyle(source.style_durs),
  };
}

export function mergeRecit(current: RecitSettings, patch: RecitPatch | undefined): RecitSettings {
  if (!patch) return current;
  return {
    cran: patch.cran ?? current.cran,
    ia_propose: patch.ia_propose ?? current.ia_propose,
    personne: patch.personne ?? current.personne,
    voix: patch.voix ?? current.voix,
    registre_plume: patch.registre_plume ?? current.registre_plume,
    richesse_plume: patch.richesse_plume ?? current.richesse_plume,
    causes_plume: patch.causes_plume ?? current.causes_plume,
    registre: patch.registre ?? current.registre,
    scenes_intimes: patch.scenes_intimes ?? current.scenes_intimes,
    ton_intime: patch.ton_intime ?? current.ton_intime,
    intime_explicite: patch.intime_explicite ?? current.intime_explicite,
    style_intime: patch.style_intime ?? current.style_intime,
    violence_crue: patch.violence_crue ?? current.violence_crue,
    ton_violence: patch.ton_violence ?? current.ton_violence,
    style_violence: patch.style_violence ?? current.style_violence,
    themes_durs: patch.themes_durs ?? current.themes_durs,
    ton_durs: patch.ton_durs ?? current.ton_durs,
    style_durs: patch.style_durs ?? current.style_durs,
  };
}

/**
 * V4-225 — Vrai quand le moteur raconte seul : rien du jeu n'attend une IA. Au cran `reformule` aussi (V4-317),
 * où le seul appel qui part récrit un texte déjà à l'écran (`src/server/ai/soloReformulation.ts`).
 */
export function sansRecit(recit: Pick<RecitSettings, "cran">): recit is { cran: "aucun" | "reformule" } {
  return recit.cran === "aucun" || recit.cran === "reformule";
}

/** V4-17 — Vrai quand le tour passe encore par l'ancien récit structuré ; sinon l'IA conte en texte simple. */
export function iaPropose(recit: Pick<RecitSettings, "cran" | "ia_propose">): boolean {
  return recit.cran === "grand" && recit.ia_propose;
}
