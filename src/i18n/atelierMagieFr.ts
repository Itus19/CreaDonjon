import type { Composition, Poste } from "@/src/core/rules/composer";
import type { CleDePouvoir, EtatMagique } from "@/src/core/rules/pouvoirsMagiques";
import { CONDITION_LABELS_FR, DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";

/** V5-33 — l'atelier de sorts : le vocabulaire fermé de la magie composée, en français. Les textes de l'écran sont dans `messages/`. */
export const POUVOIR_FR: Readonly<Record<CleDePouvoir, string>> = {
  damage: "blesser", heal: "rendre des points de vie", cure: "lever un état", revive: "relever un mort récent",
  ward: "protéger d'une réserve de vie", resist: "résister à des dégâts", shield: "durcir la peau", armor: "se couvrir d'une armure magique", lock: "verrouiller",
  hinder: "imposer un état", freeze: "figer hors du temps", slow: "ralentir", push: "repousser", pull: "attirer", fly: "faire voler", blink: "se déplacer d'un clignement", jump: "se téléporter en vue", journey: "voyager au loin", plane: "changer de plan",
  sense_magic: "sentir la magie", darksight: "voir dans le noir", see_unseen: "voir l'invisible", see_through: "voir à travers", read_mind: "lire les pensées",
  unseen: "rendre invisible", image: "faire apparaître une image", forget: "effacer un souvenir",
  sway: "gagner ou troubler l'esprit", command: "donner un ordre",
  enlarge: "agrandir", shrink: "rapetisser", mend: "réparer", transmute: "changer une matière en une autre", age: "faire vieillir",
  light: "éclairer", weather: "commander au ciel",
  dispel: "dissiper la magie", lift_curse: "lever une malédiction", unlock: "ouvrir", shatter: "briser", rewind: "remonter le temps",
  bless: "bénir", weaken: "affaiblir", haste: "accélérer",
};
export const POSTE_FR: Readonly<Record<Poste, string>> = { force: "force", etat: "état", poussee: "poussée", cible: "cibles", zone: "zone", portee: "portée", duree: "durée", garantie: "sans échappatoire", vitesse: "vitesse" };
export const PORTEE_FR: Readonly<Record<Composition["portee"], string>> = { near: "45 m", far: "500 m", horizon: "à vue" };
export const DUREE_FR: Readonly<Record<Composition["duree"], string>> = { instant: "un instant", minute: "une minute (concentration)", hour: "une heure", day: "un jour", permanent: "jusqu'à dissipation" };
export const JET_FR: Readonly<Record<Composition["jet"], string>> = { save: "une sauvegarde", attack: "un jet d'attaque", sure: "rien : il touche à coup sûr" };
export const VITESSE_FR: Readonly<Record<Composition["vitesse"], string>> = { action: "une action", bonus_action: "une action Bonus", reaction: "une réaction" };
export const ORDRE_DONNE_FR: Readonly<Record<NonNullable<Composition["ordre"]>, string>> = { approach: "approche", drop: "lâche", flee: "fuis", grovel: "rampe", halt: "arrête" };
export const CIEL_FR: Readonly<Record<NonNullable<Composition["ciel"]>, string>> = { clear: "ciel dégagé", rain: "pluie", fog: "brouillard", storm: "orage" };
export const ZONE_FR = { cone: "un cône", line: "une ligne", sphere: "un rayon" } as const;
export const etatFr = (e: EtatMagique): string => CONDITION_LABELS_FR[e.charAt(0).toUpperCase() + e.slice(1)] ?? e;
export const typeDeDegatsFr = (t: string): string => DAMAGE_TYPE_LABELS_FR[t] ?? t;
