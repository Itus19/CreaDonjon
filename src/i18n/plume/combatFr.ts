import type { Lot } from "@/src/core/plume/grammaire";
import type { SymboleDuCombat } from "@/src/core/plume/symboles";

/**
 * V4-313 — Les tournures du combat (`src/core/plume/combat.ts`), en plus des
 * règles d'écriture de `sceneFr.ts` :
 * - une tournure ne chiffre rien : le total, la CA et les dégâts se lisent dessous ;
 * - aucune partie du corps : rien dans l'état du jeu ne la donne. « Garde »,
 *   « coup », « plaie » suffisent ;
 * - une chute n'est pas une mort : seul le symbole `mort` tue ;
 * - le sang ne se montre qu'au réglage de violence crue (condition `crue`) ;
 * - « [ta|votre|sa] garde » : les trois personnes du récit, dans un symbole `pc_…` seulement.
 *
 * `{arme}` ne vaut que si le lexique connaît l'arme : chaque symbole a des tournures qui s'en passent.
 */
export const COMBAT: readonly Lot<SymboleDuCombat>[] = [
  // --- le coup du personnage : trouve-t-il l'ouverture ? -------------------------------
  { lot: "pc-touche-juste", symbole: "pc_frappe", si: ["issue:reussite", "marge:de_justesse"], textes: [
    "Il s'en faut de peu, mais {sujet} [touches|touchez|touche] {nom:cible}.",
    "{sujet} [trouves|trouvez|trouve] l'ouverture de justesse.",
    "{nom:cible} pare presque : le coup passe quand même.",
    "{nom:arme} se glisse de justesse dans la garde {de:cible}.",
    "Un rien de plus et le coup se perdait ; il touche {nom:cible}.",
    "La garde {de:cible} se ferme un instant trop tard.",
  ] },
  { lot: "pc-touche-net", symbole: "pc_frappe", si: ["issue:reussite", "marge:net"], textes: [
    "{sujet} [touches|touchez|touche] {nom:cible}.",
    "{nom:arme} atteint {nom:cible}.",
    "Le coup passe la garde {de:cible}.",
    "{sujet} [frappes|frappez|frappe], et {nom:cible} ne l'évite pas.",
    "{nom:arme} trouve {nom:cible}.",
    "L'attaque porte, et {nom:cible} la sent passer.",
  ] },
  { lot: "pc-touche-loin", symbole: "pc_frappe", si: ["issue:reussite", "marge:haut_la_main"], textes: [
    "{nom:cible} n'a rien vu venir.",
    "La garde {de:cible} est grande ouverte, et {sujet} en [profites|profitez|profite].",
    "{sujet} [frappes|frappez|frappe] {nom:cible} sans rencontrer la moindre résistance.",
    "{nom:arme} atteint {nom:cible} comme à l'entraînement.",
    "Aucune parade n'aurait suffi : le coup atteint {nom:cible} de plein fouet.",
    "{sujet} [prends|prenez|prend] {nom:cible} de vitesse.",
  ] },
  { lot: "pc-touche", symbole: "pc_frappe", si: ["issue:reussite"], textes: ["Le coup porte.", "{sujet} [touches|touchez|touche] {nom:cible}.", "L'attaque atteint {nom:cible}."] },
  { lot: "pc-touche-tir", symbole: "pc_frappe", si: ["issue:reussite", "tir"], textes: [
    "Le trait file et atteint {nom:cible}.", "{sujet} [vises|visez|vise], [tires|tirez|tire], et {nom:cible} encaisse le trait.",
    "Le tir ne dévie pas : {nom:cible} est sur sa route.", "Le trait trouve {nom:cible}.",
  ] },
  { lot: "pc-touche-sort", symbole: "pc_frappe", si: ["issue:reussite", "sort"], textes: [
    "Le sort atteint {nom:cible}.", "La magie frappe {nom:cible}.", "{nom:cible} ne se dérobe pas au sort.", "Le sort va droit au but : {nom:cible} le reçoit.",
  ] },
  { lot: "pc-critique", symbole: "pc_frappe", si: ["issue:critique"], textes: [
    "Le coup parfait : tout s'ouvre, et {nom:cible} le reçoit en entier.",
    "{sujet} [touches|touchez|touche] {nom:cible} exactement là où il fallait.",
    "{nom:arme} s'abat sur {nom:cible} de toute sa force.",
    "Il y a des coups qu'on ne rate pas : celui-là en est, et {nom:cible} l'apprend.",
    "Rien n'arrête celui-là : {nom:cible} le prend de plein fouet.",
    "{sujet} [places|placez|place] le coup dont on se souvient.",
  ] },
  // --- le coup du personnage, manqué -----------------------------------------------------
  { lot: "pc-rate-peu", symbole: "pc_frappe", si: ["issue:echec", "marge:de_peu"], textes: [
    "{nom:arme} frôle {nom:cible}.",
    "Il s'en faut d'un rien : le coup passe tout contre {nom:cible}.",
    "{sujet} [manques|manquez|manque] {nom:cible} d'un souffle.",
    "{nom:cible} se dérobe au dernier instant.",
    "Le coup était presque bon ; {nom:cible} s'en tire de justesse.",
    "{nom:cible} détourne le coup, et de peu.",
  ] },
  { lot: "pc-rate-net", symbole: "pc_frappe", si: ["issue:echec", "marge:net"], textes: [
    "{nom:cible} évite le coup.",
    "{sujet} [frappes|frappez|frappe] à côté.",
    "{nom:arme} ne rencontre que le vide.",
    "{nom:cible} voit venir le coup et s'en garde.",
    "Le coup glisse sur la garde {de:cible}.",
    "{sujet} [cherches|cherchez|cherche] l'ouverture sans la trouver.",
  ] },
  { lot: "pc-rate-loin", symbole: "pc_frappe", si: ["issue:echec", "marge:de_loin"], textes: [
    "Le coup part bien trop large.",
    "{sujet} [manques|manquez|manque] {nom:cible} de loin.",
    "{nom:cible} n'a même pas besoin de parer.",
    "{nom:arme} fend l'air, loin {de:cible}.",
    "{sujet} [frappes|frappez|frappe] sans jamais menacer {nom:cible}.",
    "Mauvais appui, mauvais angle : {nom:cible} regarde passer le coup.",
  ] },
  { lot: "pc-rate", symbole: "pc_frappe", si: ["issue:echec"], textes: ["Le coup ne porte pas.", "L'attaque manque {nom:cible}.", "{nom:cible} reste hors d'atteinte."] },
  { lot: "pc-rate-tir", symbole: "pc_frappe", si: ["issue:echec", "tir"], textes: ["Le trait se perd derrière {nom:cible}.", "Le trait passe au large.", "Le tir manque {nom:cible}.", "{nom:cible} laisse filer le trait."] },
  { lot: "pc-rate-sort", symbole: "pc_frappe", si: ["issue:echec", "sort"], textes: ["Le sort passe à côté {de:cible}.", "La magie se disperse sans toucher {nom:cible}.", "Le sort manque {nom:cible}.", "{nom:cible} esquive le sort."] },
  { lot: "pc-fumble", symbole: "pc_frappe", si: ["issue:fumble"], textes: [
    "Rien ne va dans ce coup-là, et {nom:cible} n'a pas à s'en soucier.",
    "{sujet} [perds|perdez|perd] l'équilibre et [frappes|frappez|frappe] le vide.",
    "{nom:arme} part de travers.",
    "Le geste échappe à toute maîtrise : {nom:cible} n'était pas de ce côté.",
    "{sujet} [manques|manquez|manque] [ton|votre|son] coup du début à la fin.",
    "Le pire coup de la journée.",
  ] },
  { lot: "pc-pare", symbole: "pc_frappe", si: ["pare"], textes: ["Le coup allait porter ; {nom:cible} le pare.", "{nom:cible} réagit à temps et arrête le coup.", "Le coup était bon, la parade {de:cible} est meilleure."] },

  // --- ce que le coup du personnage fait ---------------------------------------------------
  { lot: "pc-plaie", symbole: "pc_plaie", textes: ["Le coup {#blesse}.", "{nom:arme} {#blesse}.", "{nom:cible} {#encaisse}."] },
  { lot: "pc-plaie-deja", symbole: "pc_plaie", si: ["deja_blesse", "grave"], textes: ["{nom:cible} était déjà mal en point ; le coup {#blesse}.", "Sur une créature déjà blessée, le coup {#blesse}.", "{nom:cible} tenait déjà mal, et {#encaisse}."] },

  // --- le coup reçu par le personnage ---------------------------------------------------------
  { lot: "pc-recoit", symbole: "pc_recoit", si: ["touche"], textes: ["{#pc_garde} et {#blesse}."] },
  { lot: "pc-recoit-sort", symbole: "pc_recoit", si: ["touche", "sort"], textes: ["Le sort {de:qui} trouve sa cible et {#blesse}.", "La magie {de:qui} passe et {#blesse}.", "{nom:qui} lance son sort, qui {#blesse}."] },
  { lot: "garde-juste", symbole: "pc_garde", si: ["marge:de_justesse"], textes: [
    "{nom:arme} {de:qui} passe [ta|votre|sa] garde de justesse",
    "{nom:qui} trouve la faille de justesse",
    "Un pas trop court : le coup {de:qui} passe",
    "{nom:qui} force [ta|votre|sa] garde",
    "Le coup {de:qui} se glisse sous la parade",
    "{nom:arme} {de:qui} dévie sur la parade, passe quand même",
  ] },
  { lot: "garde-net", symbole: "pc_garde", si: ["marge:net"], textes: [
    "{nom:arme} {de:qui} passe [ta|votre|sa] garde",
    "{nom:qui} touche",
    "Le coup {de:qui} porte",
    "{nom:qui} frappe là où la garde manque",
    "L'attaque {de:qui} arrive au but",
    "{nom:qui} trouve l'ouverture",
  ] },
  { lot: "garde-loin", symbole: "pc_garde", si: ["marge:haut_la_main"], textes: [
    "{nom:qui} balaie [ta|votre|sa] garde",
    "{nom:arme} {de:qui} arrive sans que rien ne l'arrête",
    "{nom:qui} frappe trop vite",
    "Aucune parade ne tient : le coup {de:qui} arrive de plein fouet",
    "Le coup {de:qui} ne laisse pas le temps de parer",
    "{nom:qui} ne rencontre aucune résistance",
  ] },
  { lot: "garde-critique", symbole: "pc_garde", si: ["issue:critique"], textes: [
    "{nom:qui} place le coup parfait",
    "{nom:arme} {de:qui} s'abat de toute sa force",
    "Tout s'ouvre au pire moment : le coup {de:qui} arrive en entier",
    "{nom:qui} frappe exactement là où il fallait",
    "Le coup {de:qui} est de ceux qu'on ne pare pas",
    "{nom:qui} trouve la faille que personne n'avait vue",
  ] },
  { lot: "garde", symbole: "pc_garde", textes: ["{nom:qui} touche", "Le coup {de:qui} porte", "L'attaque {de:qui} atteint son but"] },
  { lot: "pc-evite-peu", symbole: "pc_recoit", si: ["issue:echec", "marge:de_peu"], textes: [
    "{nom:arme} {de:qui} passe si près que l'air siffle.",
    "{nom:qui} manque [ta|votre|sa] garde d'un rien.",
    "{sujet} [esquives|esquivez|esquive] {nom:qui} au dernier instant.",
    "Un pas de côté, juste à temps : le coup {de:qui} se perd.",
    "Le coup {de:qui} s'arrête sur la parade, de justesse.",
    "{nom:qui} y était presque.",
  ] },
  { lot: "pc-evite-net", symbole: "pc_recoit", si: ["issue:echec", "marge:net"], textes: [
    "{sujet} [évites|évitez|évite] le coup {de:qui}.",
    "{nom:qui} frappe à côté.",
    "{nom:arme} {de:qui} ne trouve rien à mordre.",
    "{sujet} [vois|voyez|voit] venir {nom:qui} et [te gardes|vous gardez|se garde].",
    "La parade tient contre {nom:qui}.",
    "L'attaque {de:qui} ne donne rien.",
  ] },
  { lot: "pc-evite-loin", symbole: "pc_recoit", si: ["issue:echec", "marge:de_loin"], textes: [
    "{nom:qui} frappe dans le vide.",
    "Le coup {de:qui} part bien trop large.",
    "{sujet} [n'as|n'avez|n'a] même pas à bouger : {nom:qui} manque de loin.",
    "{nom:arme} {de:qui} fend l'air sans menacer personne.",
    "{nom:qui} frappe en aveugle, ou presque.",
    "{nom:qui} se découvre pour rien.",
  ] },
  { lot: "pc-evite", symbole: "pc_recoit", si: ["issue:echec"], textes: ["Le coup {de:qui} ne porte pas.", "{nom:qui} manque son coup.", "{sujet} [échappes|échappez|échappe] à l'attaque {de:qui}."] },
  { lot: "pc-evite-sort", symbole: "pc_recoit", si: ["issue:echec", "sort"], textes: ["Le sort {de:qui} passe à côté.", "La magie {de:qui} se disperse avant de toucher.", "{sujet} [échappes|échappez|échappe] au sort {de:qui}."] },
  { lot: "pc-evite-tir", symbole: "pc_recoit", si: ["issue:echec", "tir"], textes: ["Le trait {de:qui} passe au large.", "{nom:qui} tire trop court.", "Le tir {de:qui} se perd."] },
  { lot: "pc-evite-bouclier", symbole: "pc_recoit", si: ["issue:echec", "bouclier"], textes: [
    "{nom:arme} {de:qui} sonne contre [ton|votre|son] bouclier.",
    "Le bouclier arrête le coup {de:qui}.",
    "{sujet} [lèves|levez|lève] le bouclier à temps, et {nom:qui} frappe dessus.",
    "Sans le bouclier, {nom:qui} touchait.",
    "Le coup {de:qui} meurt sur le bouclier.",
  ] },
  { lot: "pc-evite-armure", symbole: "pc_recoit", si: ["issue:echec", "armure"], textes: [
    "{nom:arme} {de:qui} glisse sur [ton|votre|son] armure.",
    "L'armure encaisse le coup {de:qui}, et tient.",
    "{nom:qui} touche, mais l'armure ne cède pas.",
    "Le coup {de:qui} s'arrête sur l'armure.",
    "Sans l'armure, {nom:qui} faisait mal.",
  ] },
  { lot: "pc-evite-abri", symbole: "pc_recoit", si: ["issue:echec", "abri"], textes: ["L'abri prend le coup {de:qui}.", "{nom:qui} touche l'abri, rien d'autre.", "Bien à l'abri, {sujet} [laisses|laissez|laisse] {nom:qui} manquer."] },
  { lot: "pc-evite-fumble", symbole: "pc_recoit", si: ["issue:fumble"], textes: [
    "{nom:qui} perd l'équilibre et frappe le vide.", "Rien ne va dans le coup {de:qui}.", "{nom:arme} {de:qui} part de travers.", "{nom:qui} manque son coup du début à la fin.", "{nom:qui} trébuche sur son propre élan.",
  ] },
  { lot: "pc-pare-coup", symbole: "pc_recoit", si: ["pare"], textes: ["Le coup {de:qui} allait porter ; {sujet} [réagis|réagissez|réagit] à temps.", "{sujet} [arrêtes|arrêtez|arrête] le coup {de:qui} au dernier moment.", "Réflexe juste : le coup {de:qui} ne passe pas."] },

  // --- les autres entre eux -----------------------------------------------------------------------
  { lot: "coup-touche", symbole: "coup", si: ["touche"], textes: ["{#coup_garde} et {#blesse}."] },
  { lot: "coup-garde", symbole: "coup_garde", textes: [
    "{nom:qui} touche {nom:cible}", "{nom:arme} {de:qui} atteint {nom:cible}", "Le coup {de:qui} passe la garde {de:cible}", "{nom:qui} se jette contre {nom:cible}",
    "{nom:qui} trouve l'ouverture chez {nom:cible}", "{nom:arme} {de:qui} trouve {nom:cible}",
  ] },
  { lot: "coup-garde-critique", symbole: "coup_garde", si: ["issue:critique"], textes: ["{nom:qui} place le coup parfait contre {nom:cible}", "{nom:arme} {de:qui} s'abat sur {nom:cible} de toute sa force", "{nom:cible} s'ouvre au pire moment : {nom:qui} frappe"] },
  { lot: "coup-rate", symbole: "coup", si: ["issue:echec"], textes: ["{nom:qui} manque {nom:cible}.", "{nom:cible} échappe {a:qui}.", "Le coup {de:qui} ne trouve pas {nom:cible}.", "{nom:qui} frappe {nom:cible} sans l'atteindre.", "La garde {de:cible} tient contre {nom:qui}."] },
  { lot: "coup-rate-peu", symbole: "coup", si: ["issue:echec", "marge:de_peu"], textes: ["{nom:qui} manque {nom:cible} d'un rien.", "{nom:arme} {de:qui} frôle {nom:cible}.", "{nom:cible} échappe de justesse {a:qui}."] },
  { lot: "coup-rate-loin", symbole: "coup", si: ["issue:echec", "marge:de_loin"], textes: ["{nom:qui} frappe loin {de:cible}.", "{nom:cible} n'a pas à se soucier {de:qui}.", "Le coup {de:qui} part bien trop large pour {nom:cible}."] },
  { lot: "coup-fumble", symbole: "coup", si: ["issue:fumble"], textes: ["{nom:qui} vise {nom:cible} et frappe le vide.", "Rien ne va dans le coup {de:qui} contre {nom:cible}.", "{nom:qui} trébuche sur son propre élan devant {nom:cible}."] },
  { lot: "coup-pare", symbole: "coup", si: ["pare"], textes: ["{nom:cible} pare le coup {de:qui}.", "{nom:qui} allait toucher ; {nom:cible} réagit à temps.", "La parade {de:cible} arrête {nom:qui}."] },

  // --- la gravité, d'après la part des points de vie : jamais de sujet, jamais d'accord ---------------
  { lot: "blesse-egratignure", symbole: "blesse", si: ["part_pv:egratignure"], textes: ["n'entame presque rien", "ne laisse qu'une éraflure", "ne fait qu'effleurer", "pique, sans plus", "ne pèse pas lourd", "laisse une marque, rien de plus"] },
  { lot: "blesse-leger", symbole: "blesse", si: ["part_pv:leger"], textes: ["laisse une plaie légère", "fait mal, sans gravité", "entame un peu", "se fait sentir", "laisse une trace cuisante", "blesse, mais peu"] },
  { lot: "blesse-serieux", symbole: "blesse", si: ["part_pv:serieux"], textes: ["mord profond", "laisse une vraie blessure", "fait très mal", "porte durement", "entame pour de bon", "coûte cher"] },
  { lot: "blesse-terrible", symbole: "blesse", si: ["part_pv:terrible"], textes: ["ouvre une blessure terrible", "fait des ravages", "frappe avec une violence rare", "change le cours du combat", "laisse une plaie qui comptera longtemps", "aurait pu tout finir"] },
  { lot: "blesse", symbole: "blesse", textes: ["fait mal", "blesse", "ne reste pas sans effet"] },
  { lot: "blesse-crue", symbole: "blesse", si: ["crue", "grave", "sanglant"], textes: ["fait jaillir le sang", "ouvre une plaie qui saigne à flots", "déchire et ressort rouge", "laisse le sang couler jusqu'au sol"] },
  { lot: "blesse-fire", symbole: "blesse", si: ["degats:fire", "grave"], textes: ["brûle cruellement", "laisse une brûlure profonde", "brûle à en couper le souffle"] },
  { lot: "blesse-fire-peu", symbole: "blesse", si: ["degats:fire", "benin"], textes: ["roussit au passage", "chauffe plus qu'il ne faudrait", "laisse une brûlure sans gravité"] },
  { lot: "blesse-cold", symbole: "blesse", si: ["degats:cold", "grave"], textes: ["glace jusqu'à l'intérieur", "engourdit et fait très mal", "laisse un froid qui brûle"] },
  { lot: "blesse-cold-peu", symbole: "blesse", si: ["degats:cold", "benin"], textes: ["fait passer un frisson mauvais", "pique de froid", "laisse un peu de givre"] },
  { lot: "blesse-lightning", symbole: "blesse", si: ["degats:lightning"], textes: ["secoue d'une décharge", "crépite et fait sursauter", "traverse comme un éclair"] },
  { lot: "blesse-acid", symbole: "blesse", si: ["degats:acid"], textes: ["ronge tout ce qui se présente", "attaque en fumant", "laisse une brûlure qui creuse"] },
  { lot: "blesse-poison", symbole: "blesse", si: ["degats:poison"], textes: ["laisse son venin", "fait courir le poison", "empoisonne la plaie"] },
  { lot: "blesse-necrotic", symbole: "blesse", si: ["degats:necrotic"], textes: ["flétrit ce qui vit", "prend un peu de vie en passant", "laisse une froideur de tombe"] },
  { lot: "blesse-radiant", symbole: "blesse", si: ["degats:radiant"], textes: ["brûle d'une clarté blanche", "éblouit et consume", "frappe comme une lumière trop forte"] },
  { lot: "blesse-psychic", symbole: "blesse", si: ["degats:psychic"], textes: ["déchire les pensées", "fait mal sans laisser de trace", "brouille tout l'esprit"] },
  { lot: "blesse-thunder", symbole: "blesse", si: ["degats:thunder"], textes: ["assourdit et secoue", "frappe comme un coup de tonnerre", "ébranle de part en part"] },
  { lot: "blesse-force", symbole: "blesse", si: ["degats:force"], textes: ["heurte comme un mur", "frappe d'une force sans matière", "pousse et meurtrit"] },
  // Celui qui prend le coup, sujet de la phrase.
  { lot: "encaisse-benin", symbole: "encaisse", si: ["benin"], textes: ["ne paraît pas s'en ressentir", "encaisse sans broncher", "tient bon", "s'en remettra", "en prend un peu, et reste debout"] },
  { lot: "encaisse-grave", symbole: "encaisse", si: ["grave"], textes: ["accuse le coup", "chancelle", "vacille, et tient encore", "encaisse mal", "ne tiendra pas longtemps à ce régime"] },
  { lot: "encaisse", symbole: "encaisse", textes: ["encaisse", "accuse le coup", "tient encore"] },

  // --- tomber, mourir ---------------------------------------------------------------------------------
  { lot: "abat", symbole: "abat", textes: ["{nom:cible} s'effondre.", "C'est le coup de trop : {nom:cible} tombe.", "{nom:cible} tombe et ne se relève pas.", "{nom:cible} ne tient plus debout.", "{nom:cible} s'écroule.", "Le combat s'arrête là pour {nom:cible}."] },
  { lot: "abat-terrible", symbole: "abat", si: ["part_pv:terrible"], textes: ["Un seul coup aura suffi, ou presque : {nom:cible} s'effondre.", "{nom:cible} tombe d'un bloc.", "Le coup jette {nom:cible} au sol."] },
  { lot: "abat-crue", symbole: "abat", si: ["crue", "sanglant"], textes: ["{nom:cible} s'effondre dans son sang.", "{nom:cible} tombe, et le sol rougit.", "{nom:cible} s'écroule, la plaie grande ouverte."] },
  { lot: "abat-repris", symbole: "abat", si: ["repris"], textes: ["{il:cible} s'effondre.", "C'est le coup de trop : {il:cible} tombe.", "{il:cible} ne tient plus debout.", "{il:cible} s'écroule.", "{il:cible} tombe et ne se relève pas.", "{il:cible} vacille, puis tombe."] },
  { lot: "allie-tombe", symbole: "allie_tombe", textes: ["{nom:cible} tombe.", "{nom:cible} s'effondre, et le vide se fait à sa place.", "{nom:cible} ne se bat plus : son poste est vide.", "Dans la mêlée, {nom:cible} s'écroule.", "{nom:cible} tombe et ne répond plus."] },
  { lot: "allie-tombe-crue", symbole: "allie_tombe", si: ["crue", "sanglant"], textes: ["{nom:cible} s'effondre dans son sang.", "{nom:cible} tombe, et le sang avec.", "{nom:cible} s'écroule sur un sol déjà rouge."] },
  { lot: "pc-tombe", symbole: "pc_tombe", textes: ["Tout bascule : {sujet} [tombes|tombez|tombe].", "{sujet} [tombes|tombez|tombe], et le bruit du combat s'éloigne.", "Le sol arrive d'un coup ; {sujet} [perds|perdez|perd] connaissance.", "{sujet} [t'effondres|vous effondrez|s'effondre].", "C'est le coup de trop, et tout devient noir."] },
  { lot: "mort", symbole: "mort", textes: ["{nom:cible} meurt.", "La vie quitte {nom:cible}.", "C'est fini pour {nom:cible}.", "{nom:cible} rend son dernier souffle."] },
  { lot: "mort-crue", symbole: "mort", si: ["crue"], textes: ["{nom:cible} meurt là, sans un mot.", "Il n'y a plus rien à sauver : {nom:cible} meurt.", "{nom:cible} cesse de bouger pour toujours."] },
  { lot: "allie-meurt", symbole: "allie_meurt", textes: ["{nom:cible} meurt, et il n'y a rien à y faire.", "{nom:cible} ne se relèvera plus.", "La mort prend {nom:cible} au milieu des siens.", "On a perdu {nom:cible}."] },

  // --- partir, se rendre, tenir ---------------------------------------------------------------------------
  { lot: "fuite", symbole: "fuite", textes: ["{nom:qui} fait demi-tour et s'enfuit.", "{nom:qui} en a assez et prend la fuite.", "{nom:qui} détale.", "Le courage {de:qui} a lâché : c'est la fuite.", "{nom:qui} abandonne le combat et court.", "Plus rien ne retient {nom:qui}, qui s'enfuit."] },
  { lot: "fuite-retenue", symbole: "fuite_retenue", textes: ["{nom:qui} voudrait fuir, et ne le peut pas.", "{nom:qui} cherche une issue sans la trouver.", "Le courage {de:qui} a lâché, mais la fuite est coupée."] },
  { lot: "reddition", symbole: "reddition", textes: ["{nom:qui} se rend.", "{nom:qui} cesse le combat et demande grâce.", "C'en est trop pour {nom:qui}, qui se rend.", "{nom:qui} abaisse sa garde pour de bon et se rend."] },
  { lot: "tient-bon", symbole: "tient_bon", textes: ["{nom:qui} hésite, puis reste.", "{nom:qui} pense à fuir et tient bon.", "La peur passe sur {nom:qui} sans l'emporter.", "{nom:qui} serre sa garde et tient sa place."] },
  { lot: "se-releve", symbole: "se_releve", textes: ["{nom:qui} se relève.", "{nom:qui} se remet debout.", "{nom:qui} revient dans le combat, debout."] },
  { lot: "approche", symbole: "approche", textes: ["{nom:qui} avance vers {nom:cible}.", "{nom:qui} réduit la distance avec {nom:cible}.", "{nom:qui} vient chercher {nom:cible}."] },
  { lot: "pc-approche", symbole: "pc_approche", textes: ["{nom:qui} se rapproche.", "{nom:qui} vient au contact.", "{nom:qui} réduit la distance.", "{nom:qui} avance sur [toi|vous|{sujet}]."] },

  // --- les états -----------------------------------------------------------------------------------------------
  { lot: "etat-prone", symbole: "etat", si: ["etat:prone"], textes: ["{nom:cible} se retrouve à terre.", "{nom:cible} perd l'équilibre et tombe à terre.", "Le sol se dérobe sous {nom:cible}."] },
  { lot: "etat-poisoned", symbole: "etat", si: ["etat:poisoned"], textes: ["Le poison gagne {nom:cible}.", "{nom:cible} faiblit sous l'effet du poison.", "Le venin fait son chemin chez {nom:cible}."] },
  { lot: "etat-grappled", symbole: "etat", si: ["etat:grappled"], textes: ["La prise se referme sur {nom:cible}.", "{nom:cible} ne peut plus se dégager.", "Une prise solide retient {nom:cible}."] },
  { lot: "etat-restrained", symbole: "etat", si: ["etat:restrained"], textes: ["{nom:cible} ne peut presque plus bouger.", "Quelque chose entrave {nom:cible}.", "Les mouvements {de:cible} se bloquent."] },
  { lot: "etat-frightened", symbole: "etat", si: ["etat:frightened"], textes: ["La peur prend {nom:cible}.", "{nom:cible} n'ose plus avancer.", "Une terreur saisit {nom:cible}."] },
  { lot: "etat-charmed", symbole: "etat", si: ["etat:charmed"], textes: ["{nom:cible} tombe sous le charme.", "La volonté {de:cible} cède.", "{nom:cible} regarde l'ennemi autrement."] },
  { lot: "etat-stunned", symbole: "etat", si: ["etat:stunned"], textes: ["{nom:cible} ne sait plus où aller.", "Le choc laisse {nom:cible} sans réaction.", "Tout tourne autour {de:cible}."] },
  { lot: "etat-paralyzed", symbole: "etat", si: ["etat:paralyzed"], textes: ["{nom:cible} se fige.", "Plus rien ne répond chez {nom:cible}.", "Le corps {de:cible} n'obéit plus."] },
  { lot: "etat-blinded", symbole: "etat", si: ["etat:blinded"], textes: ["{nom:cible} n'y voit plus.", "La vue {de:cible} s'éteint.", "Le noir tombe sur {nom:cible}."] },
  { lot: "etat-unconscious", symbole: "etat", si: ["etat:unconscious"], textes: ["{nom:cible} perd connaissance.", "{nom:cible} sombre.", "La conscience {de:cible} s'éteint."] },
  { lot: "pc-etat-prone", symbole: "pc_etat", si: ["etat:prone"], textes: ["{sujet} [te retrouves|vous retrouvez|se retrouve] à terre.", "{sujet} [perds|perdez|perd] l'équilibre.", "Le sol arrive plus vite que prévu."] },
  { lot: "pc-etat-poisoned", symbole: "pc_etat", si: ["etat:poisoned"], textes: ["Le poison fait son chemin.", "{sujet} [sens|sentez|sent] le poison gagner.", "Une nausée monte : le poison."] },
  { lot: "pc-etat-grappled", symbole: "pc_etat", si: ["etat:grappled"], textes: ["La prise se referme.", "{sujet} ne [peux|pouvez|peut] plus [te|vous|se] dégager.", "Une prise solide empêche tout recul."] },
  { lot: "pc-etat-restrained", symbole: "pc_etat", si: ["etat:restrained"], textes: ["{sujet} ne [peux|pouvez|peut] presque plus bouger.", "Chaque geste se bloque à mi-chemin.", "Impossible de se dégager d'un seul effort."] },
  { lot: "pc-etat-frightened", symbole: "pc_etat", si: ["etat:frightened"], textes: ["La peur prend, et ne lâche pas.", "{sujet} [n'oses|n'osez|n'ose] plus avancer.", "Une terreur froide s'installe."] },
  { lot: "pc-etat-charmed", symbole: "pc_etat", si: ["etat:charmed"], textes: ["{sujet} [n'as|n'avez|n'a] plus envie de frapper.", "Une douceur étrangère gagne [tes|vos|ses] pensées.", "La volonté cède."] },
  { lot: "pc-etat-stunned", symbole: "pc_etat", si: ["etat:stunned"], textes: ["Tout tourne.", "{sujet} ne [sais|savez|sait] plus où aller.", "Le choc coupe court à toute réaction."] },
  { lot: "pc-etat-paralyzed", symbole: "pc_etat", si: ["etat:paralyzed"], textes: ["Plus rien ne répond.", "{sujet} [te figes|vous figez|se fige].", "Le corps n'obéit plus."] },
  { lot: "pc-etat-blinded", symbole: "pc_etat", si: ["etat:blinded"], textes: ["{sujet} [n'y vois|n'y voyez|n'y voit] plus.", "Le noir tombe d'un coup.", "La vue s'éteint."] },
  { lot: "pc-etat-unconscious", symbole: "pc_etat", si: ["etat:unconscious"], textes: ["{sujet} [perds|perdez|perd] connaissance.", "{sujet} [sombres|sombrez|sombre].", "Tout s'éteint."] },

  // --- un sort et sa sauvegarde -----------------------------------------------------------------------------------
  { lot: "resiste", symbole: "resiste", si: ["issue:reussite"], textes: ["{nom:cible} résiste au sort.", "{nom:cible} s'arrache au sort à temps.", "Le sort glisse sur {nom:cible}.", "{nom:cible} échappe au pire du sort."] },
  { lot: "resiste-blesse", symbole: "resiste", si: ["issue:reussite", "touche"], textes: ["{nom:cible} échappe au pire ; le reste {#blesse}.", "{nom:cible} résiste au sort, qui {#blesse} quand même.", "Le sort ne prend qu'à moitié sur {nom:cible}."] },
  { lot: "cede", symbole: "resiste", si: ["issue:echec"], textes: ["{nom:cible} ne résiste pas au sort.", "Le sort prend sur {nom:cible}.", "{nom:cible} subit le sort en entier."] },
  { lot: "cede-blesse", symbole: "resiste", si: ["issue:echec", "touche"], textes: ["Le sort prend {nom:cible} de plein fouet et {#blesse}.", "{nom:cible} ne se dérobe pas à temps : le sort {#blesse}.", "Le sort atteint {nom:cible} et {#blesse}.", "{nom:cible} est au mauvais endroit : le sort {#blesse}."] },
  { lot: "pc-resiste", symbole: "pc_resiste", si: ["issue:reussite"], textes: ["{sujet} [résistes|résistez|résiste] au sort.", "Le sort cherche une prise, et n'en trouve pas.", "{sujet} [t'arraches|vous arrachez|s'arrache] au sort à temps."] },
  { lot: "pc-resiste-blesse", symbole: "pc_resiste", si: ["issue:reussite", "touche"], textes: ["{sujet} [échappes|échappez|échappe] au pire ; le reste {#blesse}.", "Le sort ne prend qu'à moitié, et {#blesse} quand même.", "Un réflexe évite le pire du sort, qui {#blesse}."] },
  { lot: "pc-cede", symbole: "pc_resiste", si: ["issue:echec"], textes: ["{sujet} ne [résistes|résistez|résiste] pas au sort.", "Le sort trouve prise.", "{sujet} [subis|subissez|subit] le sort en entier."] },
  { lot: "pc-cede-blesse", symbole: "pc_resiste", si: ["issue:echec", "touche"], textes: ["Le sort arrive de plein fouet et {#blesse}.", "{sujet} ne [réagis|réagissez|réagit] pas à temps : le sort {#blesse}.", "Aucune échappatoire : le sort {#blesse}."] },
  { lot: "soin", symbole: "soin", textes: ["{nom:qui} soigne {nom:cible}.", "Sous le geste {de:qui}, les plaies {de:cible} se referment.", "{nom:cible} reprend des forces grâce {a:qui}."] },
  { lot: "soin-pc", symbole: "pc_soin", textes: ["Le soin {de:qui} fait effet.", "{sujet} [reprends|reprenez|reprend] des forces grâce {a:qui}.", "Sous le geste {de:qui}, la douleur recule."] },

  { lot: "soin-recu", symbole: "soin_recu", textes: ["{nom:cible} reprend des forces.", "Les plaies {de:cible} se referment.", "{nom:cible} retrouve de la vigueur."] },
  { lot: "pc-soin-recu", symbole: "pc_soin_recu", textes: ["{sujet} [reprends|reprenez|reprend] des forces.", "La douleur recule.", "Les plaies se referment."] },
  // Des dégâts sans coup : un sort qui touche d'office, une zone.
  { lot: "subit-benin", symbole: "subit", si: ["benin"], textes: ["{nom:cible} {#encaisse}.", "{nom:cible} s'en tire sans grand mal.", "Cela ne coûte guère {a:cible}."] },
  { lot: "subit-grave", symbole: "subit", si: ["grave"], textes: ["{nom:cible} {#encaisse}.", "{nom:cible} en sort mal en point.", "Cela coûte cher {a:cible}."] },
  { lot: "subit", symbole: "subit", textes: ["{nom:cible} {#encaisse}.", "{nom:cible} en prend sa part.", "Cela n'épargne pas {nom:cible}."] },

  // --- ce qui ne vaut pas une phrase à soi -----------------------------------------------------------------------------
  { lot: "rates", symbole: "autres_rates", textes: ["{nombre} autres coups ne portent pas.", "Autour, {nombre} coups se perdent.", "Le reste ne donne rien : {nombre} coups dans le vide."] },
  { lot: "portent", symbole: "autres_portent", textes: ["{nombre} autres coups portent, sans rien décider.", "Autour, {nombre} coups trouvent leur cible.", "La mêlée continue : {nombre} autres coups portent."] },
  { lot: "serie-ratee", symbole: "serie_ratee", textes: ["{nom:qui} frappe {nombre} fois contre {nom:cible}, et {nombre} fois pour rien.", "{nombre} coups {de:qui}, et pas un n'atteint {nom:cible}.", "{nom:qui} s'acharne sur {nom:cible} : {nombre} coups, aucun ne porte."] },
  { lot: "pc-serie-ratee", symbole: "pc_serie_ratee", textes: ["{nom:qui} frappe {nombre} fois, et {nombre} fois pour rien.", "{nombre} coups {de:qui}, et pas un ne passe [ta|votre|sa] garde.", "{sujet} [évites|évitez|évite] tout ce que {nom:qui} essaie : {nombre} coups pour rien.", "{nombre} coups {de:qui}, {nombre} parades."] },
  { lot: "tombent", symbole: "autres_tombent", textes: ["{nombre} autres tombent aussi.", "Autour, {nombre} autres s'effondrent.", "Le compte est lourd : {nombre} de plus au sol."] },
  { lot: "fin", symbole: "fin_du_combat", textes: ["Le combat est fini.", "Plus personne ne veut se battre.", "Le calme revient d'un coup.", "C'est terminé."] },
];
