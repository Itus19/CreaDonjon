import type { SymboleDuTempsLong } from "@/src/core/plume/symboles";
import { deuxRegistres } from "./deuxRegistres";

/** V4-308 — La route, le repos et le commerce aux registres `apre` et `soutenu`, sous les règles de `../routeFr.ts`, `../reposFr.ts` et `../commerceFr.ts`. */
export const REGISTRES_DU_TEMPS_LONG = deuxRegistres<SymboleDuTempsLong>([
  { lot: "route-depart", symbole: "pc_route_depart",
    apre: [
      "{sujet} [pars|partez|part]. {nom:lieu}, puisqu'il le faut.",
      "En route pour {nom:lieu}. Personne n'agite de mouchoir.",
    ],
    soutenu: [
      "La route s'ouvre, et au bout de la route il y a {nom:lieu}.",
      "{sujet} [laisses|laissez|laisse] ce qui ne voyage pas ; devant, {nom:lieu}.",
    ],
  },
  { lot: "route-depart-longue", symbole: "pc_route_depart", si: ["longue"],
    apre: [
      "{jours} à user ses semelles jusqu'à voir {nom:lieu}. Autant partir maintenant.",
    ],
    soutenu: [
      "Un long ruban de route, {jours} peut-être, et {nom:lieu} à l'autre bout.",
    ],
  },
  { lot: "route-depart-mer", symbole: "pc_route_depart", si: ["mer"],
    apre: [
      "On largue les amarres. {nom:lieu}, si la mer veut bien.",
    ],
    soutenu: [
      "La terre s'éloigne, et la mer promet {nom:lieu}.",
    ],
  },
  { lot: "marche", symbole: "pc_route_marche",
    apre: [
      "{duree} de route. Les pieds comptent.",
      "{duree} à marcher. Rien à en dire de plus.",
    ],
    soutenu: [
      "{duree} durant, la route se déroule et le paysage tourne ses pages.",
      "Le chemin prend {duree}, et ne rend que des pas.",
    ],
  },
  { lot: "marche-foret", symbole: "pc_route_marche", si: ["terrain:forest"],
    apre: [
      "{duree} de forêt. Des troncs, encore des troncs.",
    ],
    soutenu: [
      "{duree} durant, la forêt tient sa voûte au-dessus du chemin.",
    ],
  },
  { lot: "marche-plaine", symbole: "pc_route_marche", si: ["terrain:grassland"],
    apre: [
      "{duree} de plaine. Rien pour se cacher, rien à regarder.",
    ],
    soutenu: [
      "La plaine déroule ses herbes, {duree} durant, comme une mer sans rivage.",
    ],
  },
  { lot: "marche-collines", symbole: "pc_route_marche", si: ["terrain:hill"],
    apre: [
      "{duree} de côtes. Ça monte plus que ça ne descend.",
    ],
    soutenu: [
      "De colline en colline, {duree} durant, le chemin respire.",
    ],
  },
  { lot: "marche-montagne", symbole: "pc_route_marche", si: ["terrain:mountain"],
    apre: [
      "{duree} de caillasse et de pente. Les jambes s'en souviendront.",
    ],
    soutenu: [
      "{duree} durant, la montagne mesure chaque pas à sa propre grandeur.",
    ],
  },
  { lot: "marche-marais", symbole: "pc_route_marche", si: ["terrain:swamp"],
    apre: [
      "{duree} de boue. Elle rend les bottes à regret.",
    ],
    soutenu: [
      "{duree} durant, l'eau et la terre se disputent le chemin.",
    ],
  },
  { lot: "marche-desert", symbole: "pc_route_marche", si: ["terrain:desert"],
    apre: [
      "{duree} de désert. Il n'y a que lui qui gagne à ce jeu.",
    ],
    soutenu: [
      "Le désert étend son silence, {duree} durant, à perte de regard.",
    ],
  },
  { lot: "marche-cote", symbole: "pc_route_marche", si: ["terrain:coastal"],
    apre: [
      "{duree} de côte et de sel.",
    ],
    soutenu: [
      "{duree} durant, la mer accompagne la marche de son long murmure.",
    ],
  },
  { lot: "marche-glace", symbole: "pc_route_marche", si: ["terrain:arctic"],
    apre: [
      "{duree} de glace. S'arrêter serait une mauvaise idée.",
    ],
    soutenu: [
      "{duree} durant, il n'y a au monde que du blanc et un chemin à y tracer.",
    ],
  },
  { lot: "marche-mer", symbole: "pc_route_marche", si: ["mer"],
    apre: [
      "{duree} de mer. De l'eau, de l'eau, de l'eau.",
    ],
    soutenu: [
      "{duree} durant, le navire écrit sur la mer un sillage aussitôt effacé.",
    ],
  },
  { lot: "trafic-desert", symbole: "pc_route_trafic", si: ["trafic:desert"],
    apre: [
      "Pas un chat sur cette route. Il y a sûrement une raison.",
    ],
    soutenu: [
      "La route a oublié les voyageurs, et l'herbe y écrit son histoire.",
    ],
  },
  { lot: "trafic-peu", symbole: "pc_route_trafic", si: ["trafic:peu_frequente"],
    apre: [
      "Peu de monde, et des saluts prudents.",
    ],
    soutenu: [
      "De loin en loin, une silhouette, puis de nouveau le chemin seul.",
    ],
  },
  { lot: "trafic-ordinaire", symbole: "pc_route_trafic", si: ["trafic:ordinaire"],
    apre: [
      "Des gens passent. Chaque charrette regarde ses roues.",
    ],
    soutenu: [
      "La route a ses habitués, et les saluts s'y échangent comme une petite monnaie.",
    ],
  },
  { lot: "trafic-frequente", symbole: "pc_route_trafic", si: ["trafic:frequente"],
    apre: [
      "Du monde, des bêtes, des roues. On joue des coudes.",
    ],
    soutenu: [
      "La route charrie son peuple de marcheurs et de chariots, sans jamais se vider.",
    ],
  },
  { lot: "trafic-axe", symbole: "pc_route_trafic", si: ["trafic:grand_axe"],
    apre: [
      "Convoi sur convoi. On avance au pas du plus lent.",
    ],
    soutenu: [
      "Le pays entier semble avoir choisi cette route le même jour.",
    ],
  },
  { lot: "traverse", symbole: "pc_route_traverse",
    apre: [
      "{nom:lieu}. On traverse, on ne s'arrête pas.",
    ],
    soutenu: [
      "{nom:lieu} s'ouvre un instant, et se referme derrière les pas.",
    ],
  },
  { lot: "force-tient", symbole: "pc_route_force", si: ["issue:reussite"],
    apre: [
      "Une heure de trop. Les jambes râlent et tiennent.",
    ],
    soutenu: [
      "La fatigue plaide sa cause, et la volonté passe outre.",
    ],
  },
  { lot: "force-cede", symbole: "pc_route_force", si: ["issue:echec"],
    apre: [
      "{sujet} [tires|tirez|tire] trop sur la corde. Le corps présente la note.",
    ],
    soutenu: [
      "La volonté demandait encore une heure ; le corps a répondu non.",
    ],
  },
  { lot: "halte", symbole: "pc_route_halte",
    apre: [
      "On pose le camp là. Ni pire ni mieux qu'ailleurs.",
    ],
    soutenu: [
      "Un coin de terre devient, pour une nuit, une demeure.",
    ],
  },
  { lot: "relais", symbole: "pc_route_relais",
    apre: [
      "{nom:lieu}. Un toit, ça ne se refuse pas.",
    ],
    soutenu: [
      "{nom:lieu} paraît au bord du chemin, comme une faveur de la route.",
    ],
  },
  { lot: "reste", symbole: "pc_route_reste",
    apre: [
      "{nom:lieu} ? Encore {reste}. Autant ne pas y penser.",
    ],
    soutenu: [
      "Encore {reste} avant que {nom:lieu} ne se laisse voir.",
    ],
  },
  { lot: "demi-tour", symbole: "pc_route_demi_tour",
    apre: [
      "Demi-tour. {nom:lieu}, encore.",
    ],
    soutenu: [
      "{sujet} [rends|rendez|rend] au chemin ses pas, et [retournes|retournez|retourne] vers {nom:lieu}.",
    ],
  },
  { lot: "cap", symbole: "pc_route_cap",
    apre: [
      "Changement de plan. {nom:lieu}, donc.",
    ],
    soutenu: [
      "Le voyage change de promesse : ce sera {nom:lieu}.",
    ],
  },
  { lot: "bilan", symbole: "pc_route_bilan",
    apre: [
      "{jours} de route, et {nom:lieu} au bout. On y est, c'est déjà ça.",
    ],
    soutenu: [
      "Il aura fallu {jours} avant que {nom:lieu} ne se lève enfin à l'horizon.",
    ],
  },
  { lot: "bilan-mer", symbole: "pc_route_bilan", si: ["mer"],
    apre: [
      "{jours} de mer, et un sol qui ne bouge plus : {nom:lieu}.",
    ],
    soutenu: [
      "Après {jours} de ciel et d'eau, {nom:lieu} sort enfin de la mer.",
    ],
  },
  { lot: "temps-beau", symbole: "pc_route_temps", si: ["temps_du_voyage:beau"],
    apre: [
      "Du beau temps. Pour une fois.",
    ],
    soutenu: [
      "Le ciel a prêté au voyage ses plus beaux jours.",
    ],
  },
  { lot: "temps-gris", symbole: "pc_route_temps", si: ["temps_du_voyage:gris"],
    apre: [
      "Du gris, tous les jours le même.",
    ],
    soutenu: [
      "Un ciel de cendre a veillé sur tout le chemin.",
    ],
  },
  { lot: "temps-pluie", symbole: "pc_route_temps", si: ["temps_du_voyage:pluie"],
    apre: [
      "De la flotte, du départ à l'arrivée ou presque.",
    ],
    soutenu: [
      "La pluie s'est faite compagne de route, bavarde et fidèle.",
    ],
  },
  { lot: "temps-neige", symbole: "pc_route_temps", si: ["temps_du_voyage:neige"],
    apre: [
      "De la neige, et chaque pas à payer deux fois.",
    ],
    soutenu: [
      "La neige a brodé de blanc chaque lieue du voyage.",
    ],
  },
  { lot: "temps", symbole: "pc_route_temps",
    apre: [
      "Le temps a fait n'importe quoi.",
    ],
    soutenu: [
      "Le ciel a essayé tour à tour toutes ses humeurs.",
    ],
  },
  { lot: "marquant", symbole: "pc_route_marquant",
    apre: [
      "{quand} : {marquant}. Le reste s'oublie.",
    ],
    soutenu: [
      "De tout ce chemin, la mémoire ne gardera peut-être qu'une image, {quand} : {marquant}.",
    ],
  },
  { lot: "nuit", symbole: "pc_nuit",
    apre: [
      "{sujet} [dors|dormez|dort] comme une souche.",
      "Un sommeil lourd, sans rien dedans.",
    ],
    soutenu: [
      "Le sommeil vient, profond, et rend au corps ce que le jour lui avait pris.",
      "{sujet} [glisses|glissez|glisse] dans un sommeil sans rivage.",
    ],
  },
  { lot: "nuit-dehors", symbole: "pc_nuit", si: ["dehors"],
    apre: [
      "La terre est dure, et {sujet} [dors|dormez|dort] quand même.",
    ],
    soutenu: [
      "La terre pour lit, le ciel pour toit, et le sommeil par-dessus tout.",
    ],
  },
  { lot: "nuit-courte", symbole: "pc_nuit_courte",
    apre: [
      "Trop court. {sujet} [te lèves|vous levez|se lève] avec la même fatigue qu'au coucher.",
    ],
    soutenu: [
      "Le sommeil n'a fait que passer, et la fatigue a gardé la place.",
    ],
  },
  { lot: "nuit-de-trop", symbole: "pc_nuit_de_trop",
    apre: [
      "Dormir encore ? Le corps n'en veut plus.",
    ],
    soutenu: [
      "Le sommeil, trop tôt rappelé, ne vient qu'à contrecœur et ne donne rien.",
    ],
  },
  { lot: "reveil", symbole: "pc_reveil",
    apre: [
      "Debout, d'un coup. Fini de dormir.",
    ],
    soutenu: [
      "Le sommeil se déchire, et le monde revient d'un seul bloc.",
    ],
  },
  { lot: "nuit-hantee", symbole: "pc_nuit_hantee",
    apre: [
      "Une sale nuit. Les cauchemars ont pris tout le lit.",
    ],
    soutenu: [
      "La nuit s'est peuplée de songes noirs, et n'a rien rendu du repos promis.",
    ],
  },
  { lot: "pause", symbole: "pc_pause",
    apre: [
      "Une heure de pause. C'est toujours ça de pris.",
    ],
    soutenu: [
      "Une heure s'offre, vide et bonne, et le souffle revient.",
    ],
  },
  { lot: "cueillette", symbole: "pc_cueillette", si: ["issue:reussite"],
    apre: [
      "Pas les mains vides : {trouvaille}.",
      "Bonne pioche : {trouvaille}.",
    ],
    soutenu: [
      "La nature, à qui sait demander, accorde ceci : {trouvaille}.",
    ],
  },
  { lot: "cueillette-rien", symbole: "pc_cueillette", si: ["issue:echec"],
    apre: [
      "Rien. Une heure de fichue.",
    ],
    soutenu: [
      "La nature garde ses présents, et {sujet} [t'en retournes|vous en retournez|s'en retourne] les mains vides.",
    ],
  },
  { lot: "cueillette-etrange", symbole: "pc_cueillette_etrange",
    apre: [
      "Et puis il y a ce truc, dont {sujet} ne [sais|savez|sait] que faire.",
    ],
    soutenu: [
      "Parmi la récolte, une chose sans nom attend qu'on lui en trouve un.",
    ],
  },
  { lot: "traque", symbole: "pc_traque", si: ["issue:reussite"],
    apre: [
      "Des heures le nez au sol. Au bout, {nom:bete}.",
    ],
    soutenu: [
      "De signe en signe, la piste se lit comme un livre, et sa dernière page montre {nom:bete}.",
    ],
  },
  { lot: "traque-rien", symbole: "pc_traque", si: ["issue:echec"],
    apre: [
      "Des heures à tourner. Pas une trace qui vaille.",
    ],
    soutenu: [
      "Le pays entier a gardé le secret : pas une trace.",
    ],
  },
  { lot: "chasse-approche", symbole: "pc_approche", si: ["issue:reussite"],
    apre: [
      "Pas un bruit. La bête ne sait rien.",
    ],
    soutenu: [
      "{sujet} [avances|avancez|avance] avec la patience des ombres, et rien ne se trouble.",
    ],
  },
  { lot: "chasse-face", symbole: "pc_approche_face",
    apre: [
      "La bête a entendu. Elle ne part pas : elle attend.",
    ],
    soutenu: [
      "La bête se retourne, et son regard dit qu'elle ne cédera pas la place.",
    ],
  },
  { lot: "chasse-fuite", symbole: "pc_approche_fuite",
    apre: [
      "Un bruit de trop. La bête file.",
    ],
    soutenu: [
      "Un bruit infime, et la bête n'est déjà plus qu'un mouvement au loin.",
    ],
  },
  { lot: "depecage", symbole: "pc_depecage", si: ["issue:reussite"],
    apre: [
      "{sujet} [dépeces|dépecez|dépèce]. Sale travail, bien fait.",
    ],
    soutenu: [
      "Avec lenteur et sans dégoût, {sujet} [rends|rendez|rend] utile ce que la chasse a donné.",
    ],
  },
  { lot: "depecage-rien", symbole: "pc_depecage", si: ["issue:echec"],
    apre: [
      "Plus de place dans le sac. Les corbeaux diront merci.",
    ],
    soutenu: [
      "Le sac refuse ce surcroît, et la carcasse reste à la terre.",
    ],
  },
  { lot: "marchandage", symbole: "pc_marchandage", si: ["negoce:reussite"],
    apre: [
      "Ça discute, ça râle, et le prix descend.",
    ],
    soutenu: [
      "De phrase en phrase, le prix perd de sa superbe.",
    ],
  },
  { lot: "marchandage-belle", symbole: "pc_marchandage", si: ["negoce:belle"],
    apre: [
      "Une affaire comme on n'en fait pas deux.",
    ],
    soutenu: [
      "Le marchandage tourne à la conquête, et la bourse en sourit.",
    ],
  },
  { lot: "marchandage-tenu", symbole: "pc_marchandage", si: ["negoce:tenu"],
    apre: [
      "Non, c'est non. Le prix reste.",
    ],
    soutenu: [
      "Le prix résiste à toute éloquence.",
    ],
  },
  { lot: "marchandage-vexe", symbole: "pc_marchandage", si: ["negoce:vexe"],
    apre: [
      "Un mot de trop, et l'ambiance est morte.",
    ],
    soutenu: [
      "Une parole malheureuse, et toute la bonne volonté d'en face se retire.",
    ],
  },
  { lot: "ouvrage", symbole: "pc_ouvrage",
    apre: [
      "{sujet} [bosses|bossez|bosse] toute la journée. {ouvrage}, et ce n'est pas fini.",
    ],
    soutenu: [
      "Heure après heure, l'ouvrage avance sous les mains : {ouvrage}.",
    ],
  },
  { lot: "ouvrage-long", symbole: "pc_ouvrage", si: ["longue"],
    apre: [
      "{jours} le nez sur l'ouvrage. {ouvrage} : ça vient.",
    ],
    soutenu: [
      "{jours} de patience, et l'ouvrage sort peu à peu de la matière : {ouvrage}.",
    ],
  },
  { lot: "ouvrage-fini", symbole: "pc_ouvrage_fini",
    apre: [
      "Fini. {ouvrage}. Ça tiendra.",
    ],
    soutenu: [
      "Le dernier geste est donné : {ouvrage}, là où il n'y avait que de la matière.",
    ],
  },
  { lot: "ouvrage-fini-long", symbole: "pc_ouvrage_fini", si: ["longue"],
    apre: [
      "{jours} de sueur. {ouvrage} : terminé.",
    ],
    soutenu: [
      "{jours} de travail trouvent ici leur récompense : {ouvrage}.",
    ],
  },
  { lot: "semaine", symbole: "pc_semaine",
    apre: [
      "Une semaine de tirée.",
    ],
    soutenu: [
      "Une semaine s'en va rejoindre les autres, sans laisser de nom.",
    ],
  },
  { lot: "semaine-basse", symbole: "pc_semaine", si: ["palier:mendiant"],
    apre: [
      "Sept jours à la rue. La rue ne fait pas crédit.",
    ],
    soutenu: [
      "Une semaine à vivre de la charité des passants, denrée rare.",
    ],
  },
  { lot: "semaine-miserable", symbole: "pc_semaine", si: ["palier:miserable"],
    apre: [
      "Une semaine de misère, de celles qui collent.",
    ],
    soutenu: [
      "Une semaine où la misère a tenu les comptes et le reste.",
    ],
  },
  { lot: "semaine-pauvre", symbole: "pc_semaine", si: ["palier:pauvre"],
    apre: [
      "Une semaine de pauvre. On mange, c'est tout.",
    ],
    soutenu: [
      "Une semaine étroite, où chaque pièce fut pesée deux fois.",
    ],
  },
  { lot: "semaine-modeste", symbole: "pc_semaine", si: ["palier:modeste"],
    apre: [
      "Une semaine correcte. On a connu pire.",
    ],
    soutenu: [
      "Une semaine modeste, de celles dont on bâtit une vie paisible.",
    ],
  },
  { lot: "semaine-confortable", symbole: "pc_semaine", si: ["palier:confortable"],
    apre: [
      "Une semaine au chaud, le ventre plein. Ça ramollit.",
    ],
    soutenu: [
      "Une semaine d'aises tranquilles, où rien n'a manqué.",
    ],
  },
  { lot: "semaine-riche", symbole: "pc_semaine", si: ["palier:riche"],
    apre: [
      "Une semaine de riche. L'argent coule, et vite.",
    ],
    soutenu: [
      "Une semaine d'abondance, où chaque désir trouva sa table mise.",
    ],
  },
  { lot: "semaine-aristocratique", symbole: "pc_semaine", si: ["palier:aristocratique"],
    apre: [
      "Une semaine chez les grands. Belles nappes, longs couteaux.",
    ],
    soutenu: [
      "Une semaine de fastes, où la soie elle-même semblait prêter l'oreille.",
    ],
  },
  { lot: "semaine-descendue", symbole: "pc_semaine", si: ["descendu"],
    apre: [
      "Plus assez en bourse. On se serre la ceinture.",
    ],
    soutenu: [
      "La bourse, à bout de souffle, a choisi pour cette semaine un train plus humble.",
    ],
  },
  { lot: "gages-finis", symbole: "pc_gages_finis", si: ["issue:echec"],
    apre: [
      "Pas d'argent, plus personne. {nom:qui} s'en va.",
    ],
    soutenu: [
      "La loyauté {de:qui} avait un prix, et la bourse ne le connaît plus.",
    ],
  },
  { lot: "gages-finis-fache", symbole: "pc_gages_finis",
    apre: [
      "{nom:qui} s'en va. Pas la peine de courir après.",
    ],
    soutenu: [
      "{nom:qui} reprend sa route, qui n'est plus la même.",
    ],
  },
  { lot: "nouvelle", symbole: "pc_nouvelle",
    apre: [
      "Ça parle. {sujet} [écoutes|écoutez|écoute].",
    ],
    soutenu: [
      "Une nouvelle passe de bouche en bouche, et vient jusqu'ici.",
    ],
  },
  { lot: "annonce", symbole: "pc_annonce",
    apre: [
      "La nouvelle tombe. Plus un mot, puis tout le monde à la fois.",
    ],
    soutenu: [
      "La nouvelle fait son chemin dans les regards avant d'atteindre les voix.",
    ],
  },
]);
