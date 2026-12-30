import type { Lot } from "@/src/core/plume/grammaire";

/**
 * V4-226, passées sur la grammaire de tournures par V4-304 — Les tournures de
 * la scène dite par le moteur, lues par `src/core/rules/texteDeScene.ts`. Des
 * données, jamais du code.
 *
 * Les règles d'écriture (`specs/moteur-de-jeu.md` §7 bis), vérifiées par
 * `texteDeScene.test.ts` :
 * - au moins trois tournures par sorte, pour ne pas redire celle du tour d'avant ;
 *   six pour un geste, qui peut servir trois fois dans un tour ;
 * - une tournure ne dit que ce que le moteur a décidé : ni odeur, ni bruit, ni
 *   objet sans cause ;
 * - sans « tu » ni « il » : la phrase tient quelle que soit la personne du récit ;
 * - une case toute faite (`{nom}`) ne reçoit ni accord ni préposition ; une case
 *   accordée (`{a:lieu}`, `{v.passe:entrer:qui}`, V4-305) porte les siens, et ne
 *   sort que si le moteur sait accorder ce nom.
 */
export const SCENE: readonly Lot[] = [
  // `{duree}` : « une heure », « trois heures », « deux jours ».
  { lot: "passage", symbole: "passage", textes: ["Le temps a passé : {duree}.", "Il s'est écoulé {duree}.", "{duree} plus tard."] },
  // `{ou}` : le lieu, ou la pièce et son lieu.
  { lot: "arrivee", symbole: "arrivee", textes: ["Voici {ou}.", "L'arrivée se fait ici : {ou}.", "Un pas de plus, et c'est là : {ou}.", "Le décor change : {ou}.", "Nouvel endroit : {ou}."] },
  { lot: "arrivee-lieu", symbole: "arrivee", textes: ["Tout autour, {le:lieu}.", "Le chemin mène {a:lieu}.", "Voici donc {le:lieu}.", "Les pas s'arrêtent {a:lieu}."] },
  // L'arrivée et son heure, d'un trait (V4-306).
  { lot: "arrivee-moment", symbole: "arrivee.moment", textes: ["{ou}, {#a_cette_heure}.", "Voici {ou}, {#a_cette_heure}.", "L'arrivée se fait {#a_cette_heure} : {ou}.", "Les pas s'arrêtent {a:lieu}, {#a_cette_heure}.", "Le chemin mène {a:lieu}, {#a_cette_heure}.", "Un pas de plus, et c'est là, {#a_cette_heure} : {ou}."] },
  { lot: "heure-aube", symbole: "a_cette_heure", si: ["moment:aube"], textes: ["au petit jour", "à l'aube", "dès l'aube"] },
  { lot: "heure-matin", symbole: "a_cette_heure", si: ["moment:matin"], textes: ["dans la matinée", "au matin", "le matin"] },
  { lot: "heure-midi", symbole: "a_cette_heure", si: ["moment:midi"], textes: ["vers midi", "au milieu du jour", "à l'heure de midi"] },
  { lot: "heure-apres_midi", symbole: "a_cette_heure", si: ["moment:apres_midi"], textes: ["dans l'après-midi", "au cours de l'après-midi", "l'après-midi"] },
  { lot: "heure-soir", symbole: "a_cette_heure", si: ["moment:soir"], textes: ["au soir", "à la fin du jour", "le soir venu"] },
  { lot: "heure-nuit", symbole: "a_cette_heure", si: ["moment:nuit"], textes: ["de nuit", "en pleine nuit", "à la nuit tombée"] },
  // `{fond}` : une touche sensible en complément, « dans la pénombre » (V4-307).
  { lot: "arrivee-fond", symbole: "arrivee", si: ["fond"], textes: ["Voici {ou}, {fond}.", "{ou}, {fond}.", "Un pas de plus, et c'est là, {fond} : {ou}."] },
  { lot: "geste-fond", symbole: "geste.sans_air", si: ["fond"], textes: ["{fond}, {nom} {geste}.", "{nom} {geste}, {fond}.", "{nom}, {fond}, {geste}."] },
  { lot: "geste-air-fond", symbole: "geste.avec_air", si: ["fond"], textes: ["{fond}, {nom} {geste}, l'air {air}.", "L'air {air}, {nom} {geste}, {fond}.", "{nom}, {fond}, {geste}, l'air {air}."] },
  // Une touche seule : les mots viennent de `champsFr.ts`.
  { lot: "touche", symbole: "touche", textes: ["{nom} {verbe}.", "{nom}, {adjectif}, {verbe}.", "{image}."] },
  { lot: "moment-aube", symbole: "moment", si: ["moment:aube"], textes: ["Le jour commence à peine.", "C'est l'heure où l'on se lève.", "L'aube est encore proche."] },
  { lot: "moment-matin", symbole: "moment", si: ["moment:matin"], textes: ["La matinée suit son cours.", "On est au matin.", "La journée est encore longue."] },
  { lot: "moment-midi", symbole: "moment", si: ["moment:midi"], textes: ["Midi est là, ou tout proche.", "On est au milieu de la journée.", "La journée en est à sa moitié."] },
  { lot: "moment-apres_midi", symbole: "moment", si: ["moment:apres_midi"], textes: ["L'après-midi s'étire.", "On est dans l'après-midi.", "La journée a passé son milieu."] },
  { lot: "moment-soir", symbole: "moment", si: ["moment:soir"], textes: ["Le soir est là.", "La journée touche à sa fin.", "On est à l'heure où l'ouvrage s'arrête."] },
  { lot: "moment-nuit", symbole: "moment", si: ["moment:nuit"], textes: ["Il fait nuit.", "C'est la nuit.", "À cette heure, d'ordinaire, on dort."] },
  // Ce qu'on y voit, quand ce n'est pas le plein jour.
  { lot: "lumiere-dim", symbole: "lumiere", si: ["lumiere:dim"], textes: ["On y voit à moitié.", "La lumière est faible.", "La pénombre mange les détails."] },
  { lot: "lumiere-dark", symbole: "lumiere", si: ["lumiere:dark"], textes: ["On n'y voit rien.", "L'obscurité est complète.", "Tout est noir."] },
  // Dehors, ce qui tombe du ciel.
  { lot: "precipitation-drizzle", symbole: "temps.precipitation", si: ["precipitation:drizzle"], textes: ["Une bruine tombe.", "Il bruine.", "Une pluie très fine mouille tout."] },
  { lot: "precipitation-rain", symbole: "temps.precipitation", si: ["precipitation:rain"], textes: ["Il pleut.", "La pluie tombe.", "Une pluie régulière mouille tout."] },
  { lot: "precipitation-downpour", symbole: "temps.precipitation", si: ["precipitation:downpour"], textes: ["Il pleut à verse.", "La pluie tombe dru.", "Une pluie battante noie les alentours."] },
  { lot: "precipitation-thunderstorm", symbole: "temps.precipitation", si: ["precipitation:thunderstorm"], textes: ["L'orage est là.", "Il pleut à verse, et le tonnerre gronde.", "Un orage éclate au-dessus des têtes."] },
  { lot: "precipitation-snow", symbole: "temps.precipitation", si: ["precipitation:snow"], textes: ["Il neige.", "La neige tombe.", "Des flocons descendent."] },
  { lot: "precipitation-sleet", symbole: "temps.precipitation", si: ["precipitation:sleet"], textes: ["Un grésil cingle les visages.", "Il tombe du grésil.", "Pluie et neige tombent mêlées."] },
  { lot: "precipitation-hail", symbole: "temps.precipitation", si: ["precipitation:hail"], textes: ["Il grêle.", "La grêle tombe.", "Des grêlons rebondissent partout."] },
  { lot: "brouillard", symbole: "temps.brouillard", textes: ["Le brouillard cache les lointains.", "Un brouillard enveloppe tout.", "On n'y voit pas loin : le brouillard est là."] },
  { lot: "vent-wind", symbole: "temps.vent", si: ["vent:wind"], textes: ["Le vent souffle.", "Un vent soutenu passe.", "Il y a du vent."] },
  { lot: "vent-gale", symbole: "temps.vent", si: ["vent:gale"], textes: ["Le vent souffle en tempête.", "Il faut lutter contre le vent.", "Une tempête de vent balaie les alentours."] },
  // Dehors, quand rien ne tombe. Le ciel de nuit n'a pas les mêmes mots.
  { lot: "ciel-jour-clear", symbole: "temps.ciel", si: ["periode:jour", "ciel:clear"], textes: ["Le ciel est dégagé.", "Pas un nuage.", "Le ciel est clair."] },
  { lot: "ciel-jour-hazy", symbole: "temps.ciel", si: ["periode:jour", "ciel:hazy"], textes: ["Un voile couvre le ciel.", "Le ciel est voilé.", "Le ciel est pâle, sous un voile."] },
  { lot: "ciel-jour-cloudy", symbole: "temps.ciel", si: ["periode:jour", "ciel:cloudy"], textes: ["Des nuages passent.", "Le ciel est nuageux.", "Les nuages occupent le ciel."] },
  { lot: "ciel-jour-overcast", symbole: "temps.ciel", si: ["periode:jour", "ciel:overcast"], textes: ["Le ciel est couvert.", "Le ciel est bas et gris.", "Les nuages ne laissent aucun trou."] },
  { lot: "ciel-nuit-clear", symbole: "temps.ciel", si: ["periode:nuit", "ciel:clear"], textes: ["Les étoiles sont là.", "La nuit est claire.", "Aucun nuage ne cache les étoiles."] },
  { lot: "ciel-nuit-hazy", symbole: "temps.ciel", si: ["periode:nuit", "ciel:hazy"], textes: ["Un voile brouille les étoiles.", "Les étoiles se devinent à peine.", "Le ciel de nuit est voilé."] },
  { lot: "ciel-nuit-cloudy", symbole: "temps.ciel", si: ["periode:nuit", "ciel:cloudy"], textes: ["Des nuages passent devant les étoiles.", "Le ciel de nuit est nuageux.", "Les étoiles vont et viennent entre les nuages."] },
  { lot: "ciel-nuit-overcast", symbole: "temps.ciel", si: ["periode:nuit", "ciel:overcast"], textes: ["Aucune étoile : le ciel est couvert.", "La nuit est sans étoiles.", "Les nuages cachent tout le ciel."] },
  // Dedans ou à l'abri : seulement ce qui traverse les murs, ou tombe à côté.
  { lot: "percu-rain_on_roof", symbole: "temps.percu", si: ["percu:rain_on_roof"], textes: ["La pluie tambourine sur le toit.", "On entend la pluie au-dehors.", "La pluie bat les volets."] },
  { lot: "percu-hail_on_roof", symbole: "temps.percu", si: ["percu:hail_on_roof"], textes: ["La grêle crépite sur le toit.", "On entend la grêle au-dehors.", "La grêle frappe les volets."] },
  { lot: "percu-thunder", symbole: "temps.percu", si: ["percu:thunder"], textes: ["Le tonnerre gronde au-dehors.", "La pluie bat les murs, et le tonnerre roule.", "On entend l'orage."] },
  { lot: "percu-snow_light", symbole: "temps.percu", si: ["percu:snow_light"], textes: ["Dehors, il neige.", "La neige éclaire les fenêtres d'une lumière blanche.", "La neige étouffe les bruits du dehors."] },
  { lot: "percu-sleet_on_windows", symbole: "temps.percu", si: ["percu:sleet_on_windows"], textes: ["Le grésil cingle les vitres.", "Dehors, il tombe du grésil.", "On entend le grésil contre les fenêtres."] },
  { lot: "percu-wind_howls", symbole: "temps.percu", si: ["percu:wind_howls"], textes: ["Le vent hurle au-dehors.", "Les volets tremblent sous le vent.", "La tempête secoue les murs."] },
  { lot: "percu-wind_whistles", symbole: "temps.percu", si: ["percu:wind_whistles"], textes: ["Le vent siffle sous la porte.", "On entend le vent au-dehors.", "Le vent cherche les fentes."] },
  { lot: "percu-fog_at_windows", symbole: "temps.percu", si: ["percu:fog_at_windows"], textes: ["Le brouillard colle aux fenêtres.", "Dehors, le brouillard cache tout.", "Les fenêtres donnent sur du brouillard."] },
  { lot: "percu-cold_seeps", symbole: "temps.percu", si: ["percu:cold_seeps"], textes: ["Le froid passe les murs.", "Il fait froid, même ici.", "Un froid mordant entre malgré les murs."] },
  { lot: "percu-stifling_heat", symbole: "temps.percu", si: ["percu:stifling_heat"], textes: ["La chaleur est étouffante.", "Il fait trop chaud, même à l'ombre.", "L'air est lourd de chaleur."] },
  { lot: "percu-precipitation_nearby", symbole: "temps.percu", si: ["percu:precipitation_nearby"], textes: ["Cela tombe juste à côté, sans atteindre l'abri.", "L'abri tient : rien ne tombe ici.", "Le ciel se vide à deux pas de l'abri."] },
  { lot: "percu-wind_felt", symbole: "temps.percu", si: ["percu:wind_felt"], textes: ["Le vent atteint l'abri.", "Le vent passe jusqu'ici.", "L'abri n'arrête pas le vent."] },
  // `{reperes}` : ce que le plan de la pièce montre.
  { lot: "decor", symbole: "decor", textes: ["Ce qui se remarque d'abord : {reperes}.", "Au premier regard : {reperes}.", "À portée de vue : {reperes}."] },
  // Combien de monde. `{nombre}` : « deux », « cinq », « une dizaine de ».
  { lot: "personne", symbole: "presences.aucune", textes: ["Personne d'autre ici.", "L'endroit est désert.", "Aucune autre présence."] },
  { lot: "une-presence", symbole: "presences.une", textes: ["Une seule personne est là.", "Il y a quelqu'un.", "Une présence, une seule."] },
  { lot: "presences", symbole: "presences.plusieurs", textes: ["Il y a {nombre} personnes.", "{nombre} personnes sont là.", "On compte {nombre} personnes."] },
  // Le compte des gens, et ce que fait l'une de ces personnes.
  { lot: "presences-geste", symbole: "presences.et_geste", textes: ["{nombre} personnes sont là, et {nom} {geste}.", "Il y a {nombre} personnes ; {nom} {geste}.", "On compte {nombre} personnes, dont une se remarque : {nom} {geste}.", "Sur {nombre} personnes, une attire l'œil : {nom} {geste}."] },
  { lot: "une-presence-geste", symbole: "presences.une_et_geste", textes: ["Une seule personne est là : {nom} {geste}.", "Il y a quelqu'un : {nom} {geste}.", "Une présence, une seule : {nom} {geste}."] },
  // `{noms}` : une personne, ou plusieurs.
  { lot: "depart-une", symbole: "depart.une", textes: ["{noms} s'en va.", "{noms} quitte les lieux.", "Un départ : {noms}."] },
  { lot: "depart-une-accord", symbole: "depart.une", textes: ["{nom:qui} {v.passe:repartir:qui}.", "On ne voit plus {nom:qui}.", "La place {de:qui} est vide."] },
  { lot: "depart-plusieurs", symbole: "depart.plusieurs", textes: ["{noms} s'en vont.", "{noms} quittent les lieux.", "Des départs : {noms}."] },
  { lot: "venue-une", symbole: "venue.une", textes: ["{noms} arrive.", "{noms} entre dans la scène.", "Une arrivée : {noms}."] },
  { lot: "venue-une-accord", symbole: "venue.une", textes: ["{nom:qui} vient d'arriver.", "{nom:qui} {v.passe:entrer:qui}.", "Voilà {nom:qui}."] },
  { lot: "venue-plusieurs", symbole: "venue.plusieurs", textes: ["{noms} arrivent.", "{noms} entrent dans la scène.", "Des arrivées : {noms}."] },
  // Arriver, et faire quelque chose.
  { lot: "venue-geste", symbole: "venue.et_geste", textes: ["{nom} arrive et {geste}.", "À peine là, {nom} {geste}.", "{nom:qui} vient d'arriver et {geste}.", "Une arrivée : {nom}, qui {geste}."] },
  // Ce que fait un présent. `{air}` : « las », « méfiant » ; sans air quand il n'a pas changé.
  { lot: "geste-air", symbole: "geste.avec_air", textes: [
    "{nom} {geste}, l'air {air}.",
    "{nom}, l'air {air}, {geste}.",
    "L'air {air}, {nom} {geste}.",
    "{nom} a l'air {air} et {geste}.",
    "Pendant ce temps, {nom} {geste}, l'air {air}.",
    "De son côté, {nom}, l'air {air}, {geste}.",
  ] },
  { lot: "geste", symbole: "geste.sans_air", textes: [
    "{nom} {geste}.",
    "Pendant ce temps, {nom} {geste}.",
    "Au même moment, {nom} {geste}.",
    "De son côté, {nom} {geste}.",
    "À cet instant, {nom} {geste}.",
    "{nom}, de son côté, {geste}.",
  ] },
  { lot: "geste-deux", symbole: "geste.deux", textes: ["{nom} {geste}, puis {suite}.", "{nom} {geste} et {suite}.", "D'abord, {nom} {geste} ; ensuite, {suite}.", "{nom} {geste} et, l'instant d'après, {suite}."] },
  // Deux personnes au même moment.
  { lot: "geste-ensemble", symbole: "geste.ensemble", textes: [
    "{nom:qui} {geste} tandis que {nom:autre} {suite}.",
    "{nom:qui} {geste} pendant que {nom:autre} {suite}.",
    "Pendant que {nom:qui} {geste}, {nom:autre} {suite}.",
    "Au même moment, {nom:qui} {geste} et {nom:autre} {suite}.",
    "{nom:qui} {geste} ; {nom:autre}, de son côté, {suite}.",
    "{nom:qui} {geste}, et {nom:autre} {suite}.",
    "D'un côté, {nom:qui} {geste} ; de l'autre, {nom:autre} {suite}.",
    "Ici, {nom:qui} {geste} ; là, {nom:autre} {suite}.",
    "On voit que {nom:qui} {geste} et que {nom:autre} {suite}.",
    "Tandis que {nom:qui} {geste}, {nom:autre} {suite}.",
    "Dans le même temps, {nom:qui} {geste} et {nom:autre} {suite}.",
    "{nom:qui} {geste} alors que {nom:autre} {suite}.",
  ] },
  // Quand la même personne parle ensuite : un seul nom pour deux verbes.
  { lot: "geste-parole", symbole: "geste.puis_parole", textes: ["{nom} {geste}, puis {suite}", "D'abord, {nom} {geste} ; puis {suite}", "{nom} {geste} et, l'instant d'après, {suite}"] },
  // `{voix}` : sa façon de parler, la première fois qu'on l'entend.
  { lot: "voix", symbole: "voix", textes: ["Sa façon de parler : {voix}.", "À l'oreille : {voix}.", "On remarque sa voix : {voix}."] },
];

export const NOMBRES: readonly string[] = ["zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
export const UNE_DIZAINE = "une dizaine de";
export const BEAUCOUP = "plus d'une douzaine de";
/** Au-delà de trois, on ne nomme plus. */
export const TROP_DE_NOMS = "plusieurs personnes";
/** « tics : » est un mot de fiche : dans la scène, ce sont des mots qui reviennent. */
export const TICS: readonly [string, string] = [" ; tics : ", ", avec des mots qui reviennent : "];
