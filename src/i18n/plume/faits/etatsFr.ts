import { a, accorde, de, contre, js, nom, parmi, puis, quoi, qui, s, type F, type Phrases } from "./morceaux";

/** « du poison », « de la fièvre des égouts », « de Peste » : le nom d'un mal, avec son article s'il en porte un. */
const duMal = (f: F) => de(quoi(f));
const auMal = (f: F) => a(quoi(f));
const bas = (f: F) => quoi(f).toLowerCase();
const cite = (f: F) => `« ${quoi(f)} »`;
const surCombien = (f: F) => `${f.mesures?.compte} sur ${f.mesures?.sur}`;
/** « 4 dégâts de poison », s'il y en a. */
const poison = (f: F) => (f.mesures?.degats === undefined ? undefined : `${f.mesures.degats} dégâts de poison`);
const nature = (f: F) => `Intelligence (Nature) ${contre(f)}`;

/** Le remède, tel que la règle le nomme. */
const REMEDES: Readonly<Record<string, string>> = { heal: "Guérison", "lesser-restoration": "Restauration partielle", "greater-restoration": "Restauration suprême" };

/** Poisons, contagions, dépendances, peurs : ce qui prend quelqu'un, le tient et le quitte. */
export const ETATS = {
  // Poisons. Ignoré, le mal n'a que le nom montré (« le mal », « un poison »).
  resiste_au_poison_basique: (f) => `${qui(f)} résiste au ${bas(f)} (sauvegarde ${contre(f)}).`,
  subit_le_poison: (f) => `${qui(f)} subit le ${bas(f)} : ${f.mesures?.degats} dégâts de poison.`,
  ne_craint_pas_le_poison: (f) => `${qui(f)} ne craint pas le poison : ${f.moyen ? `${quoi(f)} reste sans effet` : "rien ne se passe"}.`,
  poison_differe: (f) => `${qui(f)} a pris des ${bas(f)} : rien avant les douze coups de minuit.`,
  minuit_sonne: () => `Minuit sonne.`,
  resiste_au_mal: (f) => `${qui(f)} résiste ${auMal(f)} (${js(f)})${puis(poison(f))}.`,
  succombe_au_mal: (f) => `${qui(f)} succombe ${auMal(f)} (${js(f)})${puis([poison(f), f.texte].filter(Boolean).join(", "))}.`,
  se_remet_du_mal: (f) => `${qui(f)} se remet ${duMal(f)} (${js(f)}, ${f.mesures?.compte} réussite${s(f.mesures?.compte)}).`,
  tient_bon_contre_le_mal: (f) => `${qui(f)} tient bon contre ${quoi(f)} (${js(f)}, ${surCombien(f)}).`,
  souffre_du_mal: (f) => `${qui(f)} souffre encore ${duMal(f)} (${js(f)})${puis(poison(f))}.`,
  mal_dissipe: (f) => `${quoi(f)} se dissipe.`,
  reprend_conscience: (f) => `${qui(f)} reprend conscience${f.circonstances?.includes("secoue") ? `, ${accorde(f.acteur, "secoué")}` : ""}.`,
  mal_neutralise: (f) => `${quoi(f)} ne fait plus effet chez ${nom(f.cible)}.`,
  mal_quitte: (f) => `${quoi(f)} quitte ${nom(f.cible)}.`,
  // Contagions.
  echappe_au_mal: (f) => `${qui(f)} échappe ${auMal(f)} (${js(f)}).`,
  contracte_le_mal: (f) => `${qui(f)} contracte ${quoi(f)} (${js(f)}).`,
  tombe_malade: (f) => {
    const niveaux = f.mesures?.epuisement;
    return `${qui(f)} tombe malade${puis(f.moyen?.nom)}${parmi(niveaux === undefined ? undefined : `${niveaux} niveau d'Épuisement`, f.texte)}.`;
  },
  // Vaincue par un jet (au Repos long, le compte), ou par un remède, dit par sa clé.
  guerit_du_mal: (f) => `${qui(f)} guérit ${duMal(f)} (${(f.texte && (REMEDES[f.texte] ?? f.texte)) ?? `${js(f)}${f.mesures?.compte === undefined ? "" : `, ${f.mesures.compte} réussite${s(f.mesures.compte)}`}`}).`,
  guerit_par_onguent: (f) => `${qui(f)} guérit ${duMal(f)} : l'onguent a fait son œuvre.`,
  mal_reprend: (f) => `L'onguent ne fait plus effet : ${quoi(f)} reprend ${nom(f.cible)}.`,
  va_mieux_a_l_aube: (f) => `À l'aube, ${qui(f)} va mieux (${js(f)}) : Épuisement ${f.mesures?.epuisement}.`,
  s_affaiblit_a_l_aube: (f) => `À l'aube, ${qui(f)} s'affaiblit (${js(f)}) : Épuisement ${f.mesures?.epuisement}.`,
  lutte_contre_le_mal: (f) => `${qui(f)} lutte encore contre ${quoi(f)} (${js(f)}).`,
  gagne_sur_le_mal: (f) => `${qui(f)} gagne du terrain sur ${quoi(f)} (${js(f)}, ${surCombien(f)}).`,
  reprime_un_fou_rire: (f) => `${qui(f)} réprime un fou rire (${js(f)}).`,
  pris_d_un_fou_rire: (f) => `${qui(f)} part d'un fou rire incontrôlable (${js(f)}) : ${f.mesures?.degats} dégâts psychiques, ${f.texte}.`,
  onguent_reprime: (f) => `L'onguent réprime ${quoi(f)} chez ${nom(f.cible)} pour ${f.mesures?.heures} heures (${f.mesures?.compte} heures de suite sur ${f.mesures?.sur}).`,
  repos_sans_dessus: (f) => `${qui(f)} se repose, sans prendre le dessus (${js(f)}).`,
  sort_de_convalescence: (f) => `${qui(f)} sort de sa convalescence avec plus de forces (${js(f)}) : Avantage contre la maladie pendant ${f.mesures?.heures} heures.`,
  epuisement_actuel: (f) => `${qui(f)} : Épuisement ${f.mesures?.epuisement}.`,
  // Arme enduite et récolte.
  enduit_une_arme: (f) => {
    const n = f.mesures?.quantite;
    return `${qui(f)} enduit ${n === undefined ? "son arme" : n > 1 ? `${n} projectiles` : "un projectile"} de ${bas(f)}.`;
  },
  recueille_du_poison: (f) => `${qui(f)} recueille une dose de ${bas(f)} (${nature(f)}).`,
  se_pique_au_poison: (f) => `${qui(f)} se pique en voulant recueillir le poison (${nature(f)}).`,
  manque_la_recolte: (f) => `${qui(f)} ne parvient pas à extraire le poison (${nature(f)}).`,
  // Peur et grand stress.
  garde_son_sang_froid: (f) => `${qui(f)} garde son sang-froid devant ${nom(f.cible)} (${js(f)}).`,
  saisi_d_effroi: (f) => `${qui(f)} est ${accorde(f.acteur, "saisi")} d'effroi devant ${nom(f.cible)} (${js(f)}) : Effrayé.`,
  assaut_sur_l_esprit: (f) => `${nom(f.cible)} assaille l'esprit ${de(f.acteur)} (${js(f)})${f.mesures?.degats === undefined ? " : l'esprit tient bon" : ` : ${f.mesures.degats} dégâts psychiques`}.`,
  effet_court_refuse: () => `Un effet à court terme est Effrayé, Neutralisé ou Étourdi.`,
  ebranle: (f) => `${qui(f)} est ${accorde(f.acteur, "ébranlé")} : ${f.texte} pendant ${f.mesures?.minutes} minutes.`,
  garde_une_sequelle: (f) => `${qui(f)} garde une séquelle : Désavantage aux tests de ${quoi(f)}${f.mesures?.heures === undefined ? ", jusqu'à Restauration suprême" : ` pendant ${f.mesures.heures} heures`}.`,
  // Dépendance.
  manque_quitte: (f) => `Le manque quitte ${qui(f)} aussitôt.`,
  rechute: (f) => `${qui(f)} rechute : le sevrage de ${cite(f)} est à reprendre.`,
  envie_sans_dependre: (f) => `${qui(f)} en a envie d'une autre, sans en dépendre (${js(f)}).`,
  devient_dependant: (f) => `${qui(f)} dépend maintenant de ${cite(f)} (${js(f)}).`,
  ne_depend_plus: (f) => `${qui(f)} ne dépend plus de ${cite(f)} (${f.texte ?? `${js(f)}, ${f.mesures?.compte} réussite${s(f.mesures?.compte)} d'affilée`}).`,
  tient_sans_sa_substance: (f) => `À l'aube, ${qui(f)} tient sans ${cite(f)} (${js(f)}, ${surCombien(f)}).`,
  en_manque: (f) => `À l'aube, ${qui(f)} est en manque de ${cite(f)} (${js(f)}) : ${f.texte} jusqu'à la prochaine aube.`,
  soin_apaise: (f) => `Le soin apaise ${qui(f)}, qui tient mieux sans ${cite(f)} (${surCombien(f)}).`,
  soins_sans_effet: (f) => `Les soins n'aident pas ${qui(f)} à se passer de ${cite(f)} (Médecine ${contre(f)}).`,
  soins_aident: (f) => `Les soins aident ${qui(f)} à se passer de ${cite(f)} (Médecine ${contre(f)}) : Avantage au prochain jet.`,
} satisfies Phrases;
