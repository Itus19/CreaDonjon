import { z } from "zod";

/**
 * V4-60 (ADR 0160) — les vitesses d'une créature, typées.
 *
 * Avant, `stat_block.speed` était un texte par mode (« 40 ft. », « 90 ft.
 * (hover) ») que chaque lecteur relisait à sa façon. Désormais, une
 * `Quantity` en mètres par mode de déplacement (`specs/regles-blocs.md` §3,
 * primitive `Quantity`), le vol stationnaire en drapeau, et une note pour ce
 * que le nombre ne dit pas (« 12 m sous forme d'ours » : quatre lycanthropes
 * du SRD). Le moteur lit les mètres ; l'écran les met en phrase.
 */

export const SPEED_MODES = ["walk", "burrow", "climb", "fly", "swim"] as const;
export type SpeedMode = (typeof SPEED_MODES)[number];

export const zSpeed = z.object({ value: z.number().min(0).max(300), unit: z.literal("m") }).strict();
export type Speed = z.infer<typeof zSpeed>;

export const zCreatureSpeeds = z
  .object({
    walk: zSpeed.optional(),
    burrow: zSpeed.optional(),
    climb: zSpeed.optional(),
    fly: zSpeed.optional(),
    swim: zSpeed.optional(),
    /** « Fly 90 ft. (hover) » : la créature reste en l'air sans bouger. */
    hover: z.boolean().optional(),
    /** Ce que les nombres ne disent pas, tel que la fiche l'écrit. */
    note: z.string().trim().min(1).max(200).optional(),
  })
  .strict();
export type CreatureSpeeds = z.infer<typeof zCreatureSpeeds>;

const MODE_DU_MOT: Readonly<Record<string, SpeedMode>> = {
  walk: "walk",
  marche: "walk",
  burrow: "burrow",
  creusement: "burrow",
  fouissement: "burrow",
  climb: "climb",
  escalade: "climb",
  fly: "fly",
  vol: "fly",
  swim: "swim",
  nage: "swim",
};

/** « 40 ft. », « 12 m », « 1,5 m » au début d'un texte : des mètres, ou `null`. */
function metresEnTete(texte: string): { metres: number; reste: string } | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(ft\.?|feet|pieds?|m\b|mètres?)/i.exec(texte);
  if (!m) return null;
  const n = Number(m[1]!.replace(",", "."));
  // 1 pied = 0,3 m, la conversion du SRD français (même règle que `feetToMeters`, sans en dépendre : ce module est lu par le schéma des blocs).
  const metres = /^(ft|feet|pied)/i.test(m[2]!) ? Math.round(n * 0.3 * 100) / 100 : n;
  return { metres, reste: texte.slice(m[0].length) };
}

/**
 * La relecture de la forme 1 : un texte par mode (`{ walk: "40 ft.", fly:
 * "80 ft. (hover)" }`). Ce qui ne se lit pas sans doute (« or Fly 20 ft.
 * (GM's choice) », « 30 ft., 40 ft. (bear form only) ») va dans la note, en
 * entier : jamais un nombre deviné. Un numéro de page collé par l'extraction
 * du PDF (« 30 ft.  313 ») est écarté.
 */
export function vitessesDuTexte(speed: Readonly<Record<string, unknown>>): CreatureSpeeds {
  const out: CreatureSpeeds = {};
  const notes: string[] = [];
  for (const [mot, brut] of Object.entries(speed)) {
    const mode = MODE_DU_MOT[mot.toLowerCase()];
    const texte = typeof brut === "string" ? brut : typeof brut === "number" ? `${brut} ft.` : "";
    if (!mode || !texte.trim()) continue;
    const lu = metresEnTete(texte);
    if (!lu) {
      notes.push(`${mot} ${texte.trim()}`);
      continue;
    }
    out[mode] = { value: lu.metres, unit: "m" };
    const reste = lu.reste.replace(/\s+\d+\s*$/, "").replace(/\s+\f[\s\S]*$/, "").trim();
    if (/^\((?:hover|vol stationnaire|stationnaire)\)$/i.test(reste)) out.hover = true;
    else if (reste) notes.push(`${mot} ${texte.replace(/\s+\d+\s*$/, "").trim()}`);
  }
  if (notes.length > 0) out.note = notes.join(" ; ").slice(0, 200);
  return out;
}

/** La forme 2 ou la forme 1, rendue en forme 2 (lecture tolérante, `specs/editeur-de-fiche.md` §3). */
export function vitessesDe(speed: unknown): CreatureSpeeds {
  const v2 = zCreatureSpeeds.safeParse(speed);
  if (v2.success) return v2.data;
  if (speed && typeof speed === "object") return vitessesDuTexte(speed as Record<string, unknown>);
  return {};
}

/** La vitesse d'un mode en mètres (0 : la créature ne se déplace pas ainsi). */
export function metresDe(speeds: CreatureSpeeds, mode: SpeedMode = "walk"): number {
  return speeds[mode]?.value ?? 0;
}

/** La meilleure vitesse au sol ou en l'air, pour un déplacement sur le plan (la marche d'abord, le vol à défaut). */
export function vitesseDeDeplacement(speeds: CreatureSpeeds): number {
  return Math.max(metresDe(speeds, "walk"), metresDe(speeds, "fly"), 0);
}

const LIBELLE_MODE: Readonly<Record<SpeedMode, string>> = { walk: "", burrow: "creusement", climb: "escalade", fly: "vol", swim: "nage" };

/** « 1,5 » et non « 1.5 » : le nombre comme on l'écrit en français. */
function nombreFr(n: number): string {
  return String(Math.round(n * 100) / 100).replace(".", ",");
}

/** En phrase : « 12 m, escalade 12 m, vol 24 m (stationnaire) ». Vide : « — ». */
export function vitessesEnPhrase(speeds: CreatureSpeeds): string {
  const morceaux = SPEED_MODES.flatMap((mode) => {
    const v = speeds[mode];
    if (!v) return [];
    const nombre = `${nombreFr(v.value)} m`;
    const libelle = LIBELLE_MODE[mode];
    const stationnaire = mode === "fly" && speeds.hover ? " (stationnaire)" : "";
    return [`${libelle ? `${libelle} ` : ""}${nombre}${stationnaire}`];
  });
  const phrase = morceaux.join(", ");
  if (speeds.note) return phrase ? `${phrase} ; ${speeds.note}` : speeds.note;
  return phrase || "—";
}

/** Les vitesses d'une forme au choix (V4-121) par-dessus celles de la créature : un mode nommé remplace celui de la fiche. */
export function vitessesAvecVariante(base: CreatureSpeeds, variante: CreatureSpeeds | undefined): CreatureSpeeds {
  return variante ? { ...base, ...variante } : base;
}

/**
 * V4-60 — la relecture `stat_block` v1 → v2 (`blockVersions.ts`) : les
 * vitesses de la fiche et celles de ses formes au choix (V4-121) deviennent
 * typées. Idempotente : l'import SRD écrit la forme 2 sur une ligne restée en
 * version 1 (la fonction Postgres ne pose pas `schema_version`).
 */
export function statBlockV1ToV2(data: unknown): unknown {
  if (!data || typeof data !== "object") throw new Error("stat_block sans objet");
  const d = data as Record<string, unknown>;
  const pf = d.profile_formulas as { variants?: Record<string, unknown>[] } | undefined;
  return {
    ...d,
    speed: vitessesDe(d.speed),
    ...(pf && Array.isArray(pf.variants)
      ? { profile_formulas: { ...pf, variants: pf.variants.map((v) => (v.speed === undefined ? v : { ...v, speed: vitessesDe(v.speed) })) } }
      : {}),
  };
}

/** « 9 m, vol 18 m (stationnaire), nage 6 m » ou « 30 ft., fly 60 ft. » : une phrase de vitesses, mode par mode (le premier sans mot : la marche). */
export function vitessesDeLaPhrase(phrase: string): CreatureSpeeds {
  const parMode: Record<string, string> = {};
  for (const morceau of phrase.split(/;|,(?!\d)/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\p{L}+)\s+(.+)$/u.exec(morceau);
    const mot = m && MODE_DU_MOT[m[1]!.toLowerCase()] ? m[1]!.toLowerCase() : "walk";
    parMode[mot] = m && MODE_DU_MOT[m[1]!.toLowerCase()] ? m[2]! : morceau;
  }
  return vitessesDuTexte(parMode);
}
