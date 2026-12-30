import type { Lot } from "@/src/core/plume/grammaire";
import type { SymboleDuTempsLong } from "@/src/core/plume/symboles";

/**
 * V4-315 — Marchander, travailler à un ouvrage, vivre une semaine, apprendre
 * une nouvelle. Aucun chiffre : le prix exact et la date sont dans la ligne du
 * dessous. On ajoute à la FIN d'un lot (l'identifiant d'une tournure est son rang).
 */
export const COMMERCE: readonly Lot<SymboleDuTempsLong>[] = [
  // --- marchander ---
  { lot: "marchandage", symbole: "pc_marchandage", si: ["negoce:reussite"], textes: [
    "Un soupir, une main tendue. Le prix cède.",
    "La discussion dure ce qu'il faut. À la fin, les deux camps se croient gagnants.",
    "{sujet} [tiens|tenez|tient] bon, et le comptoir finit par plier.",
    "Quelques chiffres vont et viennent, de moins en moins loin l'un de l'autre.",
    "Le marché se conclut d'un hochement de tête.",
    "{sujet} [fais|faites|fait] mine de partir. Le prix, lui, revient.",
    "De bonne guerre, le prix bouge.",
  ] },
  { lot: "marchandage-belle", symbole: "pc_marchandage", si: ["negoce:belle"], textes: [
    "Le comptoir rit, secoue la tête, et lâche tout.",
    "{sujet} [obtiens|obtenez|obtient] mieux que ce qu'on osait demander.",
    "En face, on cherche encore à quel moment l'affaire a tourné.",
    "Rarement un prix aura fondu aussi vite.",
    "{sujet} [mènes|menez|mène] la discussion du premier mot au dernier.",
  ] },
  { lot: "marchandage-tenu", symbole: "pc_marchandage", si: ["negoce:tenu"], textes: [
    "En face, on écoute poliment. Rien ne bouge.",
    "Le prix est le prix, et il le restera aujourd'hui.",
    "{sujet} [insistes|insistez|insiste]. Le comptoir a tout son temps.",
    "Un sourire, un non.",
    "Les arguments glissent sur le comptoir et tombent de l'autre côté.",
  ] },
  { lot: "marchandage-vexe", symbole: "pc_marchandage", si: ["negoce:vexe"], textes: [
    "Le mot de trop est parti. En face, le visage se ferme.",
    "Le silence qui suit coûte plus cher que la marchandise.",
    "{sujet} [vises|visez|vise] le prix et [touches|touchez|touche] l'orgueil.",
    "On n'aime pas être pris de haut, ici. Le prix s'en souviendra.",
    "La discussion tourne court, et mal.",
  ] },

  // --- travailler à un ouvrage ---
  { lot: "ouvrage", symbole: "pc_ouvrage", textes: [
    "La journée se passe sur l'ouvrage, {ouvrage}.",
    "{sujet} [travailles|travaillez|travaille] jusqu'au soir. {ouvrage} : cela commence à ressembler à quelque chose.",
    "Un geste, puis le même geste, un peu mieux.",
    "Les heures passent sans qu'on les compte. L'ouvrage avance.",
    "{sujet} [refais|refaites|refait] deux fois ce qui n'allait pas.",
    "Le soir venu, il reste de l'ouvrage, et des mains fatiguées.",
  ] },
  { lot: "ouvrage-long", symbole: "pc_ouvrage", si: ["longue"], textes: [
    "{jours} de travail, tous semblables. L'ouvrage prend forme : {ouvrage}.",
    "{sujet} [passes|passez|passe] {jours} sur le même ouvrage, et ce n'est pas fini.",
    "{jours} durant, le monde tient dans quelques outils.",
    "Se lever, travailler, dormir : {jours} ainsi.",
    "{jours} passent à l'atelier. On ne voit plus la saison qu'en ouvrant la porte.",
    "Le travail mange {jours} et en demande d'autres.",
  ] },
  { lot: "ouvrage-forge", symbole: "pc_ouvrage", si: ["atelier:forge"], textes: [
    "Le marteau, l'enclume, l'eau qui siffle. La journée n'a pas d'autre bruit.",
    "{sujet} [bats|battez|bat] le métal tant qu'il est rouge, et [recommences|recommencez|recommence].",
    "La sueur sèche en sel sur les bras. Le métal, lui, commence à obéir.",
  ] },
  { lot: "ouvrage-etabli", symbole: "pc_ouvrage", si: ["atelier:etabli"], textes: [
    "{sujet} [mesures|mesurez|mesure], [tailles|taillez|taille], [ajustes|ajustez|ajuste]. Les chutes s'entassent.",
    "L'établi disparaît sous les outils.",
    "Couper, tenir, assembler : le jour y passe.",
  ] },
  { lot: "ouvrage-alambic", symbole: "pc_ouvrage", si: ["atelier:alambic"], textes: [
    "Ça bout, ça fume, ça change de couleur. {sujet} [notes|notez|note] tout.",
    "Il faut remuer sans s'arrêter, et ne pas respirer trop près.",
    "L'odeur s'accroche aux manches. Le mélange, lui, se tient.",
  ] },
  { lot: "ouvrage-ecritoire", symbole: "pc_ouvrage", si: ["atelier:ecritoire"], textes: [
    "La plume gratte, s'arrête, reprend.",
    "{sujet} [traces|tracez|trace] chaque signe comme s'il pouvait mordre.",
    "L'encre sèche ligne après ligne. Une seule faute, et tout serait à refaire.",
  ] },
  { lot: "ouvrage-fini", symbole: "pc_ouvrage_fini", textes: [
    "C'est fini. {ouvrage} : {sujet} n'y [touches|touchez|touche] plus.",
    "{sujet} [poses|posez|pose] l'outil. {ouvrage} : il n'y a plus rien à reprendre.",
    "Un dernier regard, un dernier défaut corrigé, et l'ouvrage quitte l'atelier.",
    "L'ouvrage est là, entier. {ouvrage}, et cela se tient.",
    "{sujet} [soulèves|soulevez|soulève] l'ouvrage à la lumière. Il est bon.",
    "Voilà : {ouvrage}.",
  ] },
  { lot: "ouvrage-fini-long", symbole: "pc_ouvrage_fini", si: ["longue"], textes: [
    "{jours} de travail, et le dernier geste. {ouvrage} : c'est fait.",
    "Il aura fallu {jours}. {sujet} [regardes|regardez|regarde] l'ouvrage sans rien dire.",
    "{jours} d'atelier tiennent maintenant dans deux mains.",
  ] },

  // --- une semaine de vie ---
  { lot: "semaine", symbole: "pc_semaine", textes: [
    "Une semaine de plus, pareille à la précédente.",
    "Sept nuits passent, sans qu'aucune se distingue.",
    "La semaine se referme.",
  ] },
  { lot: "semaine-basse", symbole: "pc_semaine", si: ["palier:mendiant"], textes: [
    "Une semaine à tendre la main et à dormir où l'on peut.",
    "Sept nuits dehors, ou presque. Les regards passent à travers.",
    "{sujet} [apprends|apprenez|apprend] quelles portes donnent du pain, et lesquelles lâchent les chiens.",
  ] },
  { lot: "semaine-miserable", symbole: "pc_semaine", si: ["palier:miserable"], textes: [
    "Une semaine dans un coin humide, avec le bruit des rats pour berceuse.",
    "La paille est vieille, la soupe claire. Une semaine de cela.",
    "Sept nuits à garder une main sur le sac.",
  ] },
  { lot: "semaine-pauvre", symbole: "pc_semaine", si: ["palier:pauvre"], textes: [
    "Une semaine de pain noir et de dortoirs.",
    "Sept nuits dans des lits prêtés par d'autres dormeurs.",
    "On mange, on dort, on recompte. La semaine passe.",
  ] },
  { lot: "semaine-modeste", symbole: "pc_semaine", si: ["palier:modeste"], textes: [
    "Une semaine simple : un lit, une soupe, un peu de bière.",
    "Sept nuits propres et sans histoire.",
    "La semaine passe comme passent les semaines des gens qui travaillent.",
  ] },
  { lot: "semaine-confortable", symbole: "pc_semaine", si: ["palier:confortable"], textes: [
    "Une semaine de draps frais et de repas chauds.",
    "Sept nuits dans une bonne chambre. On s'y habitue vite.",
    "La semaine a été douce, et la bourse l'a sentie.",
  ] },
  { lot: "semaine-riche", symbole: "pc_semaine", si: ["palier:riche"], textes: [
    "Une semaine de belles tables et de portes qu'on ouvre d'avance.",
    "Sept nuits de linge fin. Les domestiques connaissent déjà les habitudes.",
    "Le vin est bon, les saluts sont profonds. Une semaine s'en va ainsi.",
  ] },
  { lot: "semaine-aristocratique", symbole: "pc_semaine", si: ["palier:aristocratique"], textes: [
    "Une semaine de soie, de musique et de sourires à surveiller.",
    "Sept nuits au milieu des grands. Tout y coûte, même le silence.",
    "La semaine s'écoule entre une invitation et la suivante.",
  ] },
  { lot: "semaine-descendue", symbole: "pc_semaine", si: ["descendu"], textes: [
    "La bourse ne suit plus. Cette semaine, il a fallu vivre plus bas.",
    "Une semaine moins bonne que prévu : la bourse a tranché.",
    "{sujet} [renonces|renoncez|renonce] à la chambre d'avant. La semaine passe quand même.",
    "Les habitudes changent quand les pièces manquent.",
  ] },
  { lot: "gages-finis", symbole: "pc_gages_finis", si: ["issue:echec"], textes: [
    "{nom:qui} regarde la bourse vide et s'en va.",
    "Sans paie, {nom:qui} ne reste pas.",
    "{nom:qui} fait son paquet. On ne sert pas pour rien.",
    "Au matin, {nom:qui} n'est plus là. La paie non plus n'y était pas.",
  ] },
  { lot: "gages-finis-fache", symbole: "pc_gages_finis", textes: [
    "{nom:qui} s'en va sans se retourner.",
    "{nom:qui} en a assez, et le dit en partant.",
    "Plus question de servir : {nom:qui} prend ses affaires.",
  ] },

  // --- les nouvelles ---
  { lot: "nouvelle", symbole: "pc_nouvelle", textes: [
    "{sujet} [tends|tendez|tend] l'oreille.",
    "La réponse vient après un temps.",
    "On se consulte du regard, puis quelqu'un parle.",
    "Il y en a toujours pour savoir ce qui se passe ailleurs.",
    "La question fait le tour, et revient avec une réponse.",
    "Quelqu'un baisse la voix, comme si cela se payait.",
  ] },
  { lot: "annonce", symbole: "pc_annonce", textes: [
    "Les conversations s'arrêtent. Personne ici ne savait.",
    "Un silence, puis tout le monde parle à la fois.",
    "{sujet} [parles|parlez|parle], et les visages changent un à un.",
    "On fait répéter, pour être sûr d'avoir bien entendu.",
    "La nouvelle est déjà dans la rue avant la fin de la phrase.",
  ] },
];
