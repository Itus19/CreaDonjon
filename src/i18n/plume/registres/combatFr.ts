import type { SymboleDuCombat } from "@/src/core/plume/symboles";
import { deuxRegistres } from "./deuxRegistres";

/**
 * V4-308 — Le combat aux registres `apre` et `soutenu`, sous les règles de `../combatFr.ts` :
 * ni chiffre, ni partie du corps, ni mort sans le symbole `mort`.
 *
 * Âpre n'est pas sanglant : le sang ne se montre qu'au réglage de violence crue (condition
 * `crue`), à tous les registres. Le réglage coupe la mise en scène, jamais le fait.
 */
export const REGISTRES_DU_COMBAT = deuxRegistres<SymboleDuCombat>([
  { lot: "pc-touche-juste", symbole: "pc_frappe", si: ["issue:reussite", "marge:de_justesse"],
    apre: [
      "C'est laid, c'est de peu, et ça passe : {nom:cible} prend le coup.",
      "{sujet} [touches|touchez|touche] {nom:cible}. Pas de quoi s'en vanter.",
    ],
    soutenu: [
      "Le hasard tient la porte entrouverte, et {sujet} [passes|passez|passe] : {nom:cible} reçoit le coup.",
      "D'un souffle, d'un rien, le coup trouve {nom:cible}.",
    ],
  },
  { lot: "pc-touche-net", symbole: "pc_frappe", si: ["issue:reussite", "marge:net"],
    apre: [
      "{sujet} [cognes|cognez|cogne]. {nom:cible} encaisse.",
      "Le coup rentre. {nom:cible} le sent.",
      "{sujet} [frappes|frappez|frappe] {nom:cible}, sans façons.",
    ],
    soutenu: [
      "Le geste est juste, et {nom:cible} en paie le prix.",
      "{sujet} [portes|portez|porte] le coup avec sûreté, et {nom:cible} ne s'y dérobe pas.",
      "L'attaque trace son chemin et trouve {nom:cible} au bout.",
    ],
  },
  { lot: "pc-touche-loin", symbole: "pc_frappe", si: ["issue:reussite", "marge:haut_la_main"],
    apre: [
      "{nom:cible} s'ouvre comme une porte sans verrou. {sujet} [entres|entrez|entre].",
      "Trop facile. {nom:cible} prend tout.",
    ],
    soutenu: [
      "Le coup s'accomplit comme une phrase mille fois répétée, et {nom:cible} n'y peut rien.",
      "{sujet} [frappes|frappez|frappe] {nom:cible} avec une aisance qui ressemble à de la grâce.",
    ],
  },
  { lot: "pc-touche", symbole: "pc_frappe", si: ["issue:reussite"],
    apre: [
      "Ça touche. {nom:cible} le prend.",
    ],
    soutenu: [
      "Le coup atteint son but, et ce but est {nom:cible}.",
    ],
  },
  { lot: "pc-touche-tir", symbole: "pc_frappe", si: ["issue:reussite", "tir"],
    apre: [
      "Le trait part. {nom:cible} l'arrête, à ses dépens.",
      "Un tir, une touche : {nom:cible}.",
    ],
    soutenu: [
      "Le trait décrit sa courbe et s'achève sur {nom:cible}.",
      "{sujet} [libères|libérez|libère] le trait, qui trouve {nom:cible} au bout de sa course.",
    ],
  },
  { lot: "pc-touche-sort", symbole: "pc_frappe", si: ["issue:reussite", "sort"],
    apre: [
      "Le sort part et cogne {nom:cible}.",
      "La magie ne demande pas son avis {a:cible}.",
    ],
    soutenu: [
      "Le sort se déploie et vient se clore sur {nom:cible}.",
      "La magie, docile, prend forme et frappe {nom:cible}.",
    ],
  },
  { lot: "pc-critique", symbole: "pc_frappe", si: ["issue:critique"],
    apre: [
      "En plein dedans. {nom:cible} prend tout, d'un coup.",
      "Un coup comme on en réussit peu. {nom:cible} le prend de plein fouet.",
    ],
    soutenu: [
      "Il est des coups que l'on n'oublie pas : {nom:cible} reçoit celui-ci dans toute sa plénitude.",
      "Tout s'accorde, l'élan, l'instant, la mesure, et {nom:cible} en porte le poids entier.",
    ],
  },
  { lot: "pc-rate-peu", symbole: "pc_frappe", si: ["issue:echec", "marge:de_peu"],
    apre: [
      "Raté, d'un rien. {nom:cible} a eu chaud.",
      "Presque. Ça ne compte pas.",
    ],
    soutenu: [
      "Un souffle sépare le coup {de:cible}, et ce souffle suffit.",
      "Le coup caresse l'air où {nom:cible} se tenait encore.",
    ],
  },
  { lot: "pc-rate-net", symbole: "pc_frappe", si: ["issue:echec", "marge:net"],
    apre: [
      "À côté. {nom:cible} n'a rien.",
      "Du vent. {nom:cible} est toujours là.",
    ],
    soutenu: [
      "Le coup se perd, et {nom:cible} demeure hors d'atteinte.",
      "L'attaque s'achève dans le vide, sans avoir rien trouvé.",
    ],
  },
  { lot: "pc-rate-loin", symbole: "pc_frappe", si: ["issue:echec", "marge:de_loin"],
    apre: [
      "Lamentable. Le coup passe à une lieue {de:cible}.",
      "{sujet} [frappes|frappez|frappe] l'air. L'air ne se plaint pas.",
    ],
    soutenu: [
      "Le coup s'égare si loin {de:cible} qu'on le croirait destiné à autre chose.",
      "L'élan se dépense en pure perte, bien loin {de:cible}.",
    ],
  },
  { lot: "pc-rate", symbole: "pc_frappe", si: ["issue:echec"],
    apre: [
      "Raté.",
    ],
    soutenu: [
      "Le coup ne trouve pas {nom:cible}.",
    ],
  },
  { lot: "pc-rate-tir", symbole: "pc_frappe", si: ["issue:echec", "tir"],
    apre: [
      "Un trait de perdu. {nom:cible} n'a rien.",
    ],
    soutenu: [
      "Le trait poursuit sa route sans rencontrer {nom:cible}.",
    ],
  },
  { lot: "pc-rate-sort", symbole: "pc_frappe", si: ["issue:echec", "sort"],
    apre: [
      "Beaucoup de magie pour rien. {nom:cible} n'a rien.",
    ],
    soutenu: [
      "La magie s'effiloche dans l'air avant d'atteindre {nom:cible}.",
    ],
  },
  { lot: "pc-fumble", symbole: "pc_frappe", si: ["issue:fumble"],
    apre: [
      "Tout va de travers. {nom:cible} n'en demandait pas tant.",
      "{sujet} [rates|ratez|rate] tout : le pas, le geste, {nom:cible}.",
    ],
    soutenu: [
      "Le geste se défait en chemin, et {nom:cible} n'a pas même à l'esquiver.",
      "Tout ce qui pouvait trahir trahit, et le coup sombre dans le ridicule.",
    ],
  },
  { lot: "pc-pare", symbole: "pc_frappe", si: ["pare"],
    apre: [
      "{nom:cible} arrête le coup. Rien à dire, c'est bien fait.",
    ],
    soutenu: [
      "Le coup touchait au but ; {nom:cible}, d'un geste, lui ferme la route.",
    ],
  },
  { lot: "pc-plaie", symbole: "pc_plaie", si: ["grave"],
    apre: [
      "Pas de quartier : le coup {#blesse}.",
    ],
    soutenu: [
      "Et le coup, dans toute sa rigueur, {#blesse}.",
    ],
  },
  { lot: "garde-juste", symbole: "pc_garde", si: ["marge:de_justesse"],
    apre: [
      "Une faille, une seule : {nom:qui} s'y engouffre",
    ],
    soutenu: [
      "À l'instant où [ta|votre|sa] garde se referme, le coup {de:qui} s'y glisse",
    ],
  },
  { lot: "garde-net", symbole: "pc_garde", si: ["marge:net"],
    apre: [
      "{nom:qui} cogne, passe",
      "Le coup {de:qui} rentre",
    ],
    soutenu: [
      "Le coup {de:qui} franchit [ta|votre|sa] garde sans la forcer",
      "{nom:qui} trouve le chemin [de ta|de votre|de sa] garde",
    ],
  },
  { lot: "garde-loin", symbole: "pc_garde", si: ["marge:haut_la_main"],
    apre: [
      "{nom:qui} passe comme s'il n'y avait personne en face",
    ],
    soutenu: [
      "{nom:qui} défait [ta|votre|sa] garde comme on écarte un rideau",
    ],
  },
  { lot: "garde-critique", symbole: "pc_garde", si: ["issue:critique"],
    apre: [
      "{nom:qui} met tout dans ce coup-là",
    ],
    soutenu: [
      "Le coup {de:qui} tombe avec la justesse des catastrophes",
    ],
  },
  { lot: "garde", symbole: "pc_garde",
    apre: [
      "{nom:qui} cogne",
    ],
    soutenu: [
      "Le coup {de:qui} arrive à destination",
    ],
  },
  { lot: "pc-evite-peu", symbole: "pc_recoit", si: ["issue:echec", "marge:de_peu"],
    apre: [
      "{nom:qui} manque son coup d'un rien. La prochaine fois, qui sait.",
      "Il s'en est fallu d'un rien. {nom:qui} le sait aussi.",
    ],
    soutenu: [
      "Le coup {de:qui} passe si près qu'on en sent le souffle.",
      "Un instant plus tard, et le coup {de:qui} portait.",
    ],
  },
  { lot: "pc-evite-net", symbole: "pc_recoit", si: ["issue:echec", "marge:net"],
    apre: [
      "{nom:qui} cogne le vide.",
      "{sujet} [t'écartes|vous écartez|s'écarte]. Le coup {de:qui} se perd.",
    ],
    soutenu: [
      "{sujet} [te dérobes|vous dérobez|se dérobe], et le coup {de:qui} n'embrasse que l'air.",
      "Le coup {de:qui} s'éteint avant d'avoir rien touché.",
    ],
  },
  { lot: "pc-evite-loin", symbole: "pc_recoit", si: ["issue:echec", "marge:de_loin"],
    apre: [
      "{nom:qui} frappe n'importe où. Tant mieux.",
    ],
    soutenu: [
      "Le coup {de:qui} s'en va si loin du but qu'il semble avoir changé d'avis.",
    ],
  },
  { lot: "pc-evite", symbole: "pc_recoit", si: ["issue:echec"],
    apre: [
      "{nom:qui} rate.",
    ],
    soutenu: [
      "L'attaque {de:qui} demeure sans effet.",
    ],
  },
  { lot: "pc-evite-bouclier", symbole: "pc_recoit", si: ["issue:echec", "bouclier"],
    apre: [
      "Le bouclier prend le coup {de:qui}. Il est là pour ça.",
    ],
    soutenu: [
      "Le bouclier répond pour [toi|vous|qui le porte], et le coup {de:qui} s'y brise.",
    ],
  },
  { lot: "pc-evite-armure", symbole: "pc_recoit", si: ["issue:echec", "armure"],
    apre: [
      "L'armure prend le coup {de:qui}. De l'argent bien placé.",
    ],
    soutenu: [
      "L'armure reçoit le coup {de:qui} et n'en laisse rien passer.",
    ],
  },
  { lot: "pc-evite-abri", symbole: "pc_recoit", si: ["issue:echec", "abri"],
    apre: [
      "L'abri encaisse à [ta|votre|sa] place le coup {de:qui}.",
    ],
    soutenu: [
      "L'abri se tient là où il faut, sur le chemin du coup {de:qui}, et c'est assez.",
    ],
  },
  { lot: "pc-evite-fumble", symbole: "pc_recoit", si: ["issue:fumble"],
    apre: [
      "{nom:qui} s'emmêle dans son propre coup.",
    ],
    soutenu: [
      "Le coup {de:qui} se retourne en maladresse, et l'on en rirait ailleurs.",
    ],
  },
  { lot: "pc-pare-coup", symbole: "pc_recoit", si: ["pare"],
    apre: [
      "{sujet} [bloques|bloquez|bloque] le coup {de:qui}. De peu.",
    ],
    soutenu: [
      "Le coup {de:qui} venait droit ; {sujet} [l'arrêtes|l'arrêtez|l'arrête] à la dernière extrémité.",
    ],
  },
  { lot: "coup-garde", symbole: "coup_garde",
    apre: [
      "{nom:qui} cogne {nom:cible}",
      "{nom:cible} prend le coup {de:qui}",
    ],
    soutenu: [
      "Le coup {de:qui} vient chercher {nom:cible}",
      "{nom:qui} trouve {nom:cible} au bout de son geste",
    ],
  },
  { lot: "coup-garde-critique", symbole: "coup_garde", si: ["issue:critique"],
    apre: [
      "{nom:qui} met tout ce qu'il faut dans ce coup contre {nom:cible}",
    ],
    soutenu: [
      "Le coup {de:qui} s'abat sur {nom:cible} avec une justesse terrible",
    ],
  },
  { lot: "coup-rate", symbole: "coup", si: ["issue:echec"],
    apre: [
      "{nom:qui} rate {nom:cible}.",
      "{nom:qui} cogne à côté ; {nom:cible} n'a rien.",
    ],
    soutenu: [
      "Le coup {de:qui} ne rencontre pas {nom:cible}.",
      "{nom:cible} se dérobe, et {nom:qui} frappe l'absence.",
    ],
  },
  { lot: "coup-fumble", symbole: "coup", si: ["issue:fumble"],
    apre: [
      "{nom:qui} gâche tout contre {nom:cible}.",
    ],
    soutenu: [
      "Le geste {de:qui} se défait avant d'atteindre {nom:cible}.",
    ],
  },
  { lot: "coup-pare", symbole: "coup", si: ["pare"],
    apre: [
      "{nom:cible} bloque {nom:qui}. Bien fait.",
    ],
    soutenu: [
      "Le coup {de:qui} allait aboutir ; {nom:cible} lui oppose un refus.",
    ],
  },
  { lot: "blesse-egratignure", symbole: "blesse", si: ["part_pv:egratignure"],
    apre: [
      "{lui:cible} laisse à peine une marque",
      "{lui:cible} laisse de quoi râler, rien de plus",
      "ne {lui:cible} fait pas grand-chose",
      "{cod:cible} touche pour la forme",
      "{lui:cible} fait mal une seconde",
      "ne {lui:cible} fait pas grand mal",
    ],
    soutenu: [
      "ne {lui:cible} laisse qu'une trace à peine écrite",
      "{cod:cible} effleure, sans vraiment blesser",
      "ne {lui:cible} laisse qu'un mal sans conséquence",
      "{lui:cible} laisse une marque que l'on oubliera",
      "{cod:cible} blesse à peine, d'une trace légère",
      "ne {lui:cible} inscrit qu'un souvenir de douleur",
    ],
  },
  { lot: "blesse-leger", symbole: "blesse", si: ["part_pv:leger"],
    apre: [
      "{lui:cible} fait mal, juste assez",
      "{lui:cible} laisse une marque qui restera",
      "{lui:cible} laisse une petite blessure",
      "{lui:cible} fait une blessure sans gravité",
      "{cod:cible} blesse un peu, pas assez",
      "{lui:cible} laisse une douleur qui passera",
    ],
    soutenu: [
      "{lui:cible} laisse une blessure que le temps effacera",
      "{lui:cible} arrache une douleur brève",
      "{lui:cible} laisse une blessure légère, que l'on sent pourtant",
      "{lui:cible} fait une blessure sans profondeur",
      "{lui:cible} inflige une douleur mesurée",
      "{cod:cible} blesse sans gravité, non sans douleur",
    ],
  },
  { lot: "blesse-serieux", symbole: "blesse", si: ["part_pv:serieux"],
    apre: [
      "{lui:cible} fait de sales dégâts",
      "{lui:cible} laisse une sale blessure",
      "{lui:cible} fait une vraie blessure",
      "{cod:cible} blesse pour de bon",
      "{lui:cible} laisse une blessure qui ne plaisante pas",
      "{lui:cible} fait très mal, et ça se voit",
    ],
    soutenu: [
      "{lui:cible} laisse une blessure dont il faudra se souvenir",
      "{lui:cible} porte la douleur bien au-delà de la surface",
      "{lui:cible} inflige une blessure profonde",
      "{lui:cible} laisse une blessure grave, de celles qui pèsent",
      "{cod:cible} blesse durement, et la douleur s'installe",
      "{lui:cible} cause une blessure que l'on ne saurait ignorer",
    ],
  },
  { lot: "blesse-terrible", symbole: "blesse", si: ["part_pv:terrible"],
    apre: [
      "{lui:cible} fait un mal de tous les diables",
      "{cod:cible} met dans un sale état",
      "{lui:cible} laisse une blessure affreuse",
      "{lui:cible} fait une blessure à ne pas regarder",
      "{cod:cible} blesse presque à mort",
      "{lui:cible} laisse une blessure dont on ne se relève pas vite",
    ],
    soutenu: [
      "{lui:cible} cause une blessure à faire vaciller les plus solides courages",
      "{lui:cible} emporte une part de ce qui tenait encore",
      "{lui:cible} inflige une blessure terrible",
      "{lui:cible} laisse une blessure d'une gravité extrême",
      "{cod:cible} blesse si durement que tout chancelle",
      "{lui:cible} fait une blessure qui touche à l'irréparable",
    ],
  },
  { lot: "blesse", symbole: "blesse",
    apre: [
      "{lui:cible} fait mal, comme prévu",
      "{lui:cible} laisse une blessure",
      "{lui:cible} fait une blessure",
      "{cod:cible} blesse, et ça suffit",
      "{lui:cible} laisse une douleur bien nette",
      "{lui:cible} fait mal pour de vrai",
    ],
    soutenu: [
      "{lui:cible} laisse sa douleur en partant",
      "{lui:cible} inflige une blessure",
      "{lui:cible} laisse une blessure derrière lui",
      "{cod:cible} blesse, et la douleur le fait savoir",
      "{lui:cible} cause une blessure franche",
      "{lui:cible} éveille une douleur franche",
    ],
  },
  { lot: "blesse-crue", symbole: "blesse", si: ["crue", "grave", "sanglant"],
    apre: [
      "{cod:cible} change en boucherie",
      "{lui:cible} fait pisser le sang",
    ],
    soutenu: [
      "{lui:cible} fait monter le sang en une fleur sombre",
      "{lui:cible} tire un flot de sang que rien ne presse de s'arrêter",
    ],
  },
  { lot: "blesse-slashing-benin", symbole: "blesse", si: ["degats:slashing", "benin"],
    apre: [
      "{cod:cible} entaille, sans plus",
      "{lui:cible} fait une coupure bête",
      "{cod:cible} égratigne, et basta",
    ],
    soutenu: [
      "{cod:cible} entaille d'un trait léger",
      "{lui:cible} laisse une estafilade presque élégante",
      "{lui:cible} ouvre une plaie sans profondeur",
    ],
  },
  { lot: "blesse-slashing-grave", symbole: "blesse", si: ["degats:slashing", "grave"],
    apre: [
      "{cod:cible} taillade salement",
      "{lui:cible} ouvre une sale plaie",
      "{lui:cible} fait une entaille à recoudre",
    ],
    soutenu: [
      "{lui:cible} ouvre une plaie longue et profonde",
      "{cod:cible} entaille avec une rigueur terrible",
      "{lui:cible} trace une entaille que rien ne refermera de sitôt",
    ],
  },
  { lot: "blesse-piercing-benin", symbole: "blesse", si: ["degats:piercing", "benin"],
    apre: [
      "{cod:cible} pique, sans plus",
      "{lui:cible} fait un petit trou",
      "{cod:cible} perce à peine",
    ],
    soutenu: [
      "{cod:cible} pique d'une douleur aiguë et brève",
      "{lui:cible} laisse une plaie étroite, vite refermée",
      "ne {cod:cible} perce qu'à la surface",
    ],
  },
  { lot: "blesse-piercing-grave", symbole: "blesse", si: ["degats:piercing", "grave"],
    apre: [
      "{cod:cible} troue salement",
      "{lui:cible} fait un sale trou",
      "{cod:cible} transperce, et ça se voit",
    ],
    soutenu: [
      "{cod:cible} transperce d'une douleur étroite et sans fond",
      "{lui:cible} laisse une plaie étroite, et bien trop profonde",
      "{cod:cible} perce aussi loin que l'on peut percer",
    ],
  },
  { lot: "blesse-bludgeoning-benin", symbole: "blesse", si: ["degats:bludgeoning", "benin"],
    apre: [
      "{cod:cible} cogne, sans plus",
      "{lui:cible} laisse un bleu, voilà tout",
      "{cod:cible} secoue un peu",
    ],
    soutenu: [
      "{cod:cible} ébranle à peine",
      "{lui:cible} laisse une meurtrissure que l'on oubliera",
      "{cod:cible} heurte sans grande conséquence",
    ],
  },
  { lot: "blesse-bludgeoning-grave", symbole: "blesse", si: ["degats:bludgeoning", "grave"],
    apre: [
      "{cod:cible} cogne salement",
      "{cod:cible} écrase sans finesse",
      "{lui:cible} laisse une sale contusion",
    ],
    soutenu: [
      "{cod:cible} ébranle jusqu'au plus profond",
      "{lui:cible} laisse une vaste meurtrissure",
      "{cod:cible} écrase de tout son poids",
    ],
  },
  { lot: "encaisse-benin", symbole: "encaisse", si: ["benin"],
    apre: [
      "en a vu d'autres",
    ],
    soutenu: [
      "n'accorde à la douleur qu'un regard",
    ],
  },
  { lot: "encaisse-grave", symbole: "encaisse", si: ["grave"],
    apre: [
      "prend cher",
    ],
    soutenu: [
      "vacille sous le poids du coup",
    ],
  },
  { lot: "encaisse", symbole: "encaisse",
    apre: [
      "prend le coup",
    ],
    soutenu: [
      "reçoit le coup sans un mot",
    ],
  },
  { lot: "abat", symbole: "abat",
    apre: [
      "{nom:cible} tombe. Un problème de moins.",
      "{nom:cible} s'écroule, et c'est réglé.",
    ],
    soutenu: [
      "{nom:cible} ploie, puis tombe, comme un arbre à bout de saisons.",
      "Les forces {de:cible} se retirent, et le sol fait le reste.",
    ],
  },
  { lot: "abat-repris", symbole: "abat", si: ["repris"],
    apre: [
      "{il:cible} tombe. C'est réglé.",
    ],
    soutenu: [
      "{il:cible} ploie, puis tombe, et le sol fait le reste.",
    ],
  },
  { lot: "abat-crue", symbole: "abat", si: ["crue", "sanglant"],
    apre: [
      "{nom:cible} s'écroule dans une mare de sang.",
    ],
    soutenu: [
      "{nom:cible} tombe, et le sang dessine autour sa lente carte.",
    ],
  },
  { lot: "allie-tombe", symbole: "allie_tombe",
    apre: [
      "{nom:cible} tombe. Et ça, c'est mauvais.",
    ],
    soutenu: [
      "{nom:cible} tombe, et quelque chose se défait dans la bataille.",
    ],
  },
  { lot: "pc-tombe", symbole: "pc_tombe",
    apre: [
      "{sujet} [tombes|tombez|tombe]. Le sol est dur, et puis plus rien.",
    ],
    soutenu: [
      "Le monde s'incline, se brouille, et {sujet} [tombes|tombez|tombe] avec lui.",
    ],
  },
  { lot: "mort", symbole: "mort",
    apre: [
      "{nom:cible} crève là.",
      "{nom:cible} meurt. C'est fini.",
    ],
    soutenu: [
      "Le dernier souffle {de:cible} s'en va, et rien ne le rappellera.",
    ],
  },
  { lot: "allie-meurt", symbole: "allie_meurt",
    apre: [
      "{nom:cible} meurt. On fera les comptes plus tard.",
    ],
    soutenu: [
      "{nom:cible} s'éteint, et le monde compte une lumière de moins.",
    ],
  },
  { lot: "fuite", symbole: "fuite",
    apre: [
      "{nom:qui} détale. Ce n'est pas un crime.",
      "{nom:qui} fiche le camp.",
    ],
    soutenu: [
      "Le courage {de:qui} se rompt, et la fuite l'emporte.",
      "{nom:qui} quitte le combat et s'en remet à sa course.",
    ],
  },
  { lot: "fuite-retenue", symbole: "fuite_retenue",
    apre: [
      "{nom:qui} voudrait détaler. Pas moyen.",
    ],
    soutenu: [
      "Le regard {de:qui} appelle la fuite, et rien ne la permet.",
    ],
  },
  { lot: "reddition", symbole: "reddition",
    apre: [
      "{nom:qui} se rend. C'est encore ce qu'il y a de plus malin.",
    ],
    soutenu: [
      "{nom:qui} renonce à la lutte et s'en remet à la clémence.",
    ],
  },
  { lot: "tient-bon", symbole: "tient_bon",
    apre: [
      "{nom:qui} pense à filer, serre les dents, reste.",
    ],
    soutenu: [
      "La peur parle {a:qui}, qui l'écoute, et reste.",
    ],
  },
  { lot: "se-releve", symbole: "se_releve",
    apre: [
      "{nom:qui} se relève. Ce n'est pas fini.",
    ],
    soutenu: [
      "{nom:qui} se relève, et avec ce geste recommence le combat.",
    ],
  },
  { lot: "approche", symbole: "approche",
    apre: [
      "{nom:qui} marche sur {nom:cible}.",
    ],
    soutenu: [
      "{nom:qui} vient à la rencontre {de:cible}, pas après pas.",
    ],
  },
  { lot: "pc-approche", symbole: "pc_approche",
    apre: [
      "{nom:qui} arrive au contact. Ça va cogner.",
    ],
    soutenu: [
      "{nom:qui} vient, et la distance fond comme neige.",
    ],
  },
  { lot: "fin", symbole: "fin_du_combat",
    apre: [
      "C'est fini. On compte les bleus plus tard.",
    ],
    soutenu: [
      "Le fracas retombe, et le silence reprend ses droits.",
    ],
  },
  { lot: "etat-prone", symbole: "etat", si: ["etat:prone"],
    apre: [
      "{nom:cible} mord la poussière.",
    ],
    soutenu: [
      "Le sol se rappelle {a:cible}.",
    ],
  },
  { lot: "etat-poisoned", symbole: "etat", si: ["etat:poisoned"],
    apre: [
      "Le poison travaille {nom:cible}. Ce n'est pas beau à voir.",
    ],
    soutenu: [
      "Le poison trace en silence son chemin, et {nom:cible} faiblit.",
    ],
  },
  { lot: "etat-grappled", symbole: "etat", si: ["etat:grappled"],
    apre: [
      "La prise tient {nom:cible}, et ne rendra rien.",
    ],
    soutenu: [
      "Une étreinte sans tendresse retient {nom:cible}.",
    ],
  },
  { lot: "etat-restrained", symbole: "etat", si: ["etat:restrained"],
    apre: [
      "{nom:cible} se débat. Pour rien.",
    ],
    soutenu: [
      "Chaque geste {de:cible} rencontre une entrave.",
    ],
  },
  { lot: "etat-frightened", symbole: "etat", si: ["etat:frightened"],
    apre: [
      "{nom:cible} a peur, et ça se voit.",
    ],
    soutenu: [
      "L'effroi s'empare {de:cible} et ne laisse rien d'autre.",
    ],
  },
  { lot: "etat-charmed", symbole: "etat", si: ["etat:charmed"],
    apre: [
      "{nom:cible} regarde sans plus voir le danger.",
    ],
    soutenu: [
      "Un charme se referme sur {nom:cible}, doux comme un piège.",
    ],
  },
  { lot: "etat-stunned", symbole: "etat", si: ["etat:stunned"],
    apre: [
      "Le choc sonne {nom:cible} pour de bon.",
    ],
    soutenu: [
      "Le monde, un instant, se dérobe {a:cible}.",
    ],
  },
  { lot: "etat-paralyzed", symbole: "etat", si: ["etat:paralyzed"],
    apre: [
      "{nom:cible} ne bouge plus. Du tout.",
    ],
    soutenu: [
      "{nom:cible} se fige, statue malgré soi.",
    ],
  },
  { lot: "etat-blinded", symbole: "etat", si: ["etat:blinded"],
    apre: [
      "{nom:cible} n'y voit plus rien et cherche à tâtons.",
    ],
    soutenu: [
      "La lumière abandonne {nom:cible}.",
    ],
  },
  { lot: "etat-unconscious", symbole: "etat", si: ["etat:unconscious"],
    apre: [
      "{nom:cible} tombe dans les pommes.",
    ],
    soutenu: [
      "La conscience {de:cible} s'éteint comme une lampe qu'on souffle.",
    ],
  },
  { lot: "pc-etat-prone", symbole: "pc_etat", si: ["etat:prone"],
    apre: [
      "{sujet} [mords|mordez|mord] la poussière.",
    ],
    soutenu: [
      "Le sol vient à [ta|votre|sa] rencontre.",
    ],
  },
  { lot: "pc-etat-poisoned", symbole: "pc_etat", si: ["etat:poisoned"],
    apre: [
      "Le poison fait son sale travail.",
    ],
    soutenu: [
      "Le poison coule en silence dans [tes|vos|ses] forces.",
    ],
  },
  { lot: "pc-etat-grappled", symbole: "pc_etat", si: ["etat:grappled"],
    apre: [
      "Ça serre, et ça ne lâche pas.",
    ],
    soutenu: [
      "L'étreinte se referme, sourde à tout effort.",
    ],
  },
  { lot: "pc-etat-restrained", symbole: "pc_etat", si: ["etat:restrained"],
    apre: [
      "{sujet} [tires|tirez|tire], [forces|forcez|force], et rien ne cède.",
    ],
    soutenu: [
      "Le moindre geste demande une négociation.",
    ],
  },
  { lot: "pc-etat-frightened", symbole: "pc_etat", si: ["etat:frightened"],
    apre: [
      "La trouille. La vraie.",
    ],
    soutenu: [
      "L'effroi parle plus haut que la raison.",
    ],
  },
  { lot: "pc-etat-charmed", symbole: "pc_etat", si: ["etat:charmed"],
    apre: [
      "Cogner ? L'envie a filé.",
    ],
    soutenu: [
      "Une douceur s'installe dans [tes|vos|ses] pensées comme chez elle.",
    ],
  },
  { lot: "pc-etat-stunned", symbole: "pc_etat", si: ["etat:stunned"],
    apre: [
      "Tout tourne, et rien ne s'arrête.",
    ],
    soutenu: [
      "Le monde se défait en éclats de bruit et de lumière.",
    ],
  },
  { lot: "pc-etat-paralyzed", symbole: "pc_etat", si: ["etat:paralyzed"],
    apre: [
      "Rien ne bouge. Rien.",
    ],
    soutenu: [
      "Le corps n'écoute plus, prison dont la porte vient de se clore.",
    ],
  },
  { lot: "pc-etat-blinded", symbole: "pc_etat", si: ["etat:blinded"],
    apre: [
      "Plus rien à voir. Le noir.",
    ],
    soutenu: [
      "La vue s'efface, et le monde ne tient plus qu'aux bruits.",
    ],
  },
  { lot: "pc-etat-unconscious", symbole: "pc_etat", si: ["etat:unconscious"],
    apre: [
      "Et puis plus rien.",
    ],
    soutenu: [
      "Le monde se retire, sans bruit, comme une marée.",
    ],
  },
  { lot: "resiste", symbole: "resiste", si: ["issue:reussite"],
    apre: [
      "{nom:cible} envoie paître le sort.",
    ],
    soutenu: [
      "Le sort se brise sur {nom:cible}.",
    ],
  },
  { lot: "resiste-blesse", symbole: "resiste", si: ["issue:reussite", "touche"],
    apre: [
      "{nom:cible} évite le pire. Le reste {#blesse}.",
    ],
    soutenu: [
      "{nom:cible} se dérobe à demi, et l'autre moitié du sort {#blesse}.",
    ],
  },
  { lot: "cede", symbole: "resiste", si: ["issue:echec"],
    apre: [
      "Le sort prend. {nom:cible} n'a pas fait le poids.",
    ],
    soutenu: [
      "Le sort s'installe, et {nom:cible} ne peut que le subir.",
    ],
  },
  { lot: "cede-blesse", symbole: "resiste", si: ["issue:echec", "touche"],
    apre: [
      "{nom:cible} prend tout le sort, qui {#blesse}.",
    ],
    soutenu: [
      "Le sort enveloppe {nom:cible} et {#blesse}.",
    ],
  },
  { lot: "pc-resiste", symbole: "pc_resiste", si: ["issue:reussite"],
    apre: [
      "Le sort n'accroche pas. Raté.",
    ],
    soutenu: [
      "Le sort frappe à la porte, et personne n'ouvre.",
    ],
  },
  { lot: "pc-resiste-blesse", symbole: "pc_resiste", si: ["issue:reussite", "touche"],
    apre: [
      "Le pire est évité. Le reste {#blesse}.",
    ],
    soutenu: [
      "Le sort n'emporte que la moitié de son dû, et {#blesse}.",
    ],
  },
  { lot: "pc-cede", symbole: "pc_resiste", si: ["issue:echec"],
    apre: [
      "Le sort accroche, et c'est trop tard.",
    ],
    soutenu: [
      "Le sort se glisse là où la volonté a cédé.",
    ],
  },
  { lot: "pc-cede-blesse", symbole: "pc_resiste", si: ["issue:echec", "touche"],
    apre: [
      "{sujet} [prends|prenez|prend] tout. Le sort {#blesse}.",
    ],
    soutenu: [
      "Le sort se déploie sans rencontrer d'obstacle, et {#blesse}.",
    ],
  },
  { lot: "subit-benin", symbole: "subit", si: ["benin"],
    apre: [
      "{nom:cible} s'en tire bien.",
    ],
    soutenu: [
      "{nom:cible} n'y laisse que peu de chose.",
    ],
  },
  { lot: "subit-grave", symbole: "subit", si: ["grave"],
    apre: [
      "{nom:cible} ramasse.",
    ],
    soutenu: [
      "{nom:cible} en garde une marque profonde.",
    ],
  },
  { lot: "subit", symbole: "subit",
    apre: [
      "{nom:cible} n'y coupe pas.",
    ],
    soutenu: [
      "{nom:cible} en reçoit sa part, comme d'un impôt.",
    ],
  },
  { lot: "soin", symbole: "soin",
    apre: [
      "{nom:qui} rafistole {nom:cible}.",
    ],
    soutenu: [
      "Sous les soins {de:qui}, {nom:cible} reprend couleur et souffle.",
    ],
  },
  { lot: "soin-pc", symbole: "pc_soin",
    apre: [
      "{nom:qui} recolle les morceaux. Ça tiendra.",
    ],
    soutenu: [
      "Le soin {de:qui} descend comme une eau fraîche.",
    ],
  },
  { lot: "soin-recu", symbole: "soin_recu",
    apre: [
      "{nom:cible} tient un peu mieux debout.",
    ],
    soutenu: [
      "Les forces reviennent {a:cible}, une à une.",
    ],
  },
  { lot: "pc-soin-recu", symbole: "pc_soin_recu",
    apre: [
      "Ça va mieux. Pas bien : mieux.",
    ],
    soutenu: [
      "La douleur desserre son étreinte, et le souffle revient.",
    ],
  },
  { lot: "rates", symbole: "autres_rates",
    apre: [
      "{nombre} autres coups pour rien.",
    ],
    soutenu: [
      "{nombre} autres coups se dépensent en vain dans la mêlée.",
    ],
  },
  { lot: "portent", symbole: "autres_portent",
    apre: [
      "{nombre} autres coups rentrent.",
    ],
    soutenu: [
      "{nombre} autres coups ajoutent leur part au tumulte.",
    ],
  },
  { lot: "tombent", symbole: "autres_tombent",
    apre: [
      "{nombre} de plus au tapis.",
    ],
    soutenu: [
      "{nombre} autres tombent, et la mêlée s'éclaircit.",
    ],
  },
  { lot: "serie-ratee", symbole: "serie_ratee",
    apre: [
      "{nom:qui} s'acharne sur {nom:cible} : {nombre} coups, rien.",
    ],
    soutenu: [
      "{nombre} fois {nom:qui} cherche {nom:cible}, et {nombre} fois l'air répond seul.",
    ],
  },
  { lot: "pc-serie-ratee", symbole: "pc_serie_ratee",
    apre: [
      "{nom:qui} s'acharne : {nombre} coups, rien.",
    ],
    soutenu: [
      "{nombre} fois le coup {de:qui} part, et {nombre} fois l'air répond seul.",
    ],
  },
]);
