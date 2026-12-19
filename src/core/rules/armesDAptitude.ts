/**
 * V4-197 — les armes qu'une règle donne sans objet du sac (Lames psychiques de
 * l'Âme acérée), en fonctions PURES. Elles se jouent par le chemin des armes,
 * sous l'identifiant `aptitude:<id>` ; leur attaque en plus (`extra`, la
 * seconde lame) sous `aptitude:<id>:bonus`, payée comme l'attaque en plus
 * d'une arme Légère (une action Bonus, après une attaque avec elle ce tour).
 * Aucune règle ici : les dés et propriétés viennent de la fiche (en base).
 */
import type { ArmeDAptitude } from "../schemas/rule-blocks/blocks";
import type { WeaponData } from "./srdMapping";

export const PREFIXE_ARME_D_APTITUDE = "aptitude:";
const SUFFIXE_BONUS = ":bonus";

export interface ArmeDAptitudeJouable {
  /** `aptitude:<id>` ou `aptitude:<id>:bonus`. */
  id: string;
  label: string;
  weapon: WeaponData;
  /** L'attaque en plus (action Bonus), après une attaque avec l'arme `de` ce tour. */
  bonus?: { de: string };
  /** La botte se joue sans maîtrise choisie (Lames psychiques : Ouverture). */
  botteLibre: boolean;
}

/** Mètres → pieds, comme les portées du SRD (12 m = 40 pieds). */
const enPieds = (m: number) => Math.round((m * 10) / 3);

function arme(a: ArmeDAptitude, des: string): WeaponData {
  return {
    damageDice: des,
    damageType: a.damage_type,
    versatileDamageDice: null,
    properties: [...a.properties],
    isRanged: false,
    masteryKey: a.mastery ?? null,
    ...(a.category ? { category: a.category } : {}),
    ...(a.thrown_m ? { range: { normalFt: enPieds(a.thrown_m.normal), longFt: enPieds(a.thrown_m.long) } } : {}),
  };
}

/** Les armes des règles du personnage, avec leur attaque en plus. */
export function armesDAptitude(features: readonly { weapons?: readonly ArmeDAptitude[] }[], locale: "fr" | "en" = "fr"): ArmeDAptitudeJouable[] {
  return features.flatMap((f) =>
    (f.weapons ?? []).flatMap((a): ArmeDAptitudeJouable[] => {
      const id = `${PREFIXE_ARME_D_APTITUDE}${a.id}`;
      const nom = a.label[locale] ?? a.label.fr ?? a.id;
      const principale: ArmeDAptitudeJouable = { id, label: nom, weapon: arme(a, a.damage_dice), botteLibre: a.mastery_free === true };
      if (!a.extra) return [principale];
      return [principale, { id: `${id}${SUFFIXE_BONUS}`, label: a.extra.label[locale] ?? a.extra.label.fr ?? nom, weapon: arme(a, a.extra.damage_dice), bonus: { de: id }, botteLibre: a.mastery_free === true }];
    })
  );
}

export function estArmeDAptitude(id: string): boolean {
  return id.startsWith(PREFIXE_ARME_D_APTITUDE);
}

/** L'arme d'aptitude de cet identifiant ; `null` : un autre identifiant, ou une règle que le personnage n'a pas. */
export function armeDAptitude(features: readonly { weapons?: readonly ArmeDAptitude[] }[], id: string): ArmeDAptitudeJouable | null {
  if (!estArmeDAptitude(id)) return null;
  return armesDAptitude(features).find((a) => a.id === id) ?? null;
}

/** Une attaque avec une arme d'aptitude qui a une attaque en plus ouvre celle-ci, comme une arme Légère. */
export function ouvreUneAttaqueEnPlus(features: readonly { weapons?: readonly ArmeDAptitude[] }[], id: string): boolean {
  const a = armeDAptitude(features, id);
  return a !== null && !a.bonus && armesDAptitude(features).some((b) => b.bonus?.de === a.id);
}
