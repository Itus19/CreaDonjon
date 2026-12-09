import type { EffectArea } from "../schemas/rule-blocks/effectVocabulary";
import type { SpellCastingTime, SpellDuration, SpellMaterial, SpellRange } from "../schemas/rule-blocks/spellBlocks";

/**
 * V4-55 — la fiche de sort v2 dite en français, pour l'affichage (fiche du
 * wiki, création de personnage, onglet Magie) et pour le formulaire maison,
 * qui garde des champs de texte jusqu'à l'éditeur de V4-63. Chaque texte se
 * relit à l'identique par `spellForm.ts` (`parseCastingTime`, `parseRange`,
 * `parseDuration`) : le formulaire peut rouvrir une fiche sans la changer.
 */

/** 1,5 → « 1,50 » ; 45 → « 45 » ; 4,5 → « 4,50 », comme le SRD français. */
export function metres(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(".", ",");
}

function pluriel(n: number, un: string, plusieurs: string): string {
  return `${n} ${n > 1 ? plusieurs : un}`;
}

function declencheur(t: SpellCastingTime): string {
  const texte = t.trigger?.fr ?? t.trigger?.en ?? Object.values(t.trigger ?? {})[0];
  return texte ? `, ${texte}` : "";
}

export function formatCastingTime(t: SpellCastingTime): string {
  switch (t.unit) {
    case "action":
      return "Action";
    case "bonus_action":
      return `Action bonus${declencheur(t)}`;
    case "reaction":
      return `Réaction${declencheur(t)}`;
    case "minute":
      return pluriel(t.amount, "minute", "minutes");
    case "hour":
      return pluriel(t.amount, "heure", "heures");
  }
}

export function formatRange(r: SpellRange): string {
  switch (r.kind) {
    case "self":
      return "Personnelle";
    case "touch":
      return "Contact";
    case "sight":
      return "Champ de vision";
    case "unlimited":
      return "Illimitée";
    case "special":
      return "Spéciale";
    case "distance":
      return r.value >= 1000 && r.value % 1000 === 0 ? `${r.value / 1000} km` : `${metres(r.value)} m`;
  }
}

const FORMES: Record<EffectArea["shape"], (a: EffectArea) => string> = {
  sphere: (a) => `Sphère de ${metres(a.size)} m de rayon`,
  cube: (a) => `Cube de ${metres(a.size)} m d'arête`,
  cone: (a) => `Cône de ${metres(a.size)} m`,
  line: (a) => `Ligne de ${metres(a.size)} m sur ${metres(a.width ?? 1.5)} m de large`,
  cylinder: (a) => `Cylindre de ${metres(a.size)} m de rayon${a.height ? ` sur ${metres(a.height)} m de haut` : ""}`,
  emanation: (a) => `Émanation de ${metres(a.size)} m`,
};

export function formatArea(a: EffectArea): string {
  return FORMES[a.shape](a);
}

export function formatDuration(d: SpellDuration, concentration = false): string {
  const base = (() => {
    switch (d.unit) {
      case "instantaneous":
        return "Instantanée";
      case "round":
        return pluriel(d.amount, "round", "rounds");
      case "minute":
        return pluriel(d.amount, "minute", "minutes");
      case "hour":
        return pluriel(d.amount, "heure", "heures");
      case "day":
        return pluriel(d.amount, "jour", "jours");
      case "until_dispelled":
        return d.or_triggered ? "Jusqu'à dissipation ou déclenchement" : "Jusqu'à dissipation";
      case "special":
        return "Spéciale";
    }
  })();
  return concentration ? `Concentration, jusqu'à ${base.charAt(0).toLowerCase()}${base.slice(1)}` : base;
}

export function formatComponents(components: readonly string[], material: SpellMaterial | undefined): string {
  const liste = components.join(", ");
  return material && components.includes("M") ? `${liste} (${material.text})` : liste;
}
