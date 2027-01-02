# ☑ V5-45 — Les créatures uniques : une grammaire de corps · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** À la manière des bêtes oubliées de Dwarf Fortress (la méthode, pas le contenu). Une fois le ticket fait, le monde a quelques créatures que personne n'a écrites.

**À faire.**
- Une grammaire fermée : plan de corps, matière, attaque, faiblesse, d'où sort un bloc complet et jouable.
- Lignes directrices à écrire par Fable : les parties, ce que chacune apporte, les bornes de danger.
- Elles naissent des faits de l'histoire (terres maudites, sortilèges ratés, puissances).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Toute créature tirée est jouable par l'exécuteur, sans effet décrit (test sur mille graines).
- [x] Son danger reste dans les bornes données par le lieu.

**Dépend de.** V5-44.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- **La spec** : `specs/creatures-uniques.md` (lignes directrices de Fable).
- **La grammaire** (`src/core/rules/creatureUnique.ts`) : six corps (fauve, serpent, rapace, colosse, araignée, amas), six matières, six attaques spéciales, quatre faiblesses, seize crans de danger. La clé est la recette ; le bloc entier se refait à la lecture. Mille graines vérifiées : chaque action se joue, le texte dit les mêmes nombres que le moteur, les dégâts tiennent à 15 % du cran.
- **D'où elles viennent** (`src/core/nature/uniques.ts`) : un sortilège raté, une terre maudite, la fin d'une puissance. Une à cinq par monde, jamais deux dans une région. Essai sur Anteau, trois histoires de mille ans : trois créatures à chaque fois.
- **En jeu** (`src/server/services/uniquesEnJeu.ts`) : elle garde un lieu d'aventure, ou rôde la nuit sur les routes de sa contrée, et prend la place de la rencontre si son danger tient dans le même budget de PX. Tuée, elle ne revient pas.
- **Sa faiblesse s'apprend** : ce qu'on raconte (vrai une fois sur trois, la même version dans toute une ville), à l'auberge ou en demandant « une bête rôde-t-elle par ici ? » ; les traces du lieu ; ce qu'on voit d'elle ; un savoir au palier 5.
- **Pour toute créature** : ce savoir dit aussi une régénération et ce qui l'arrête, une bête qui esquive mal, une volonté faible.
- Le regard met À terre au lieu d'effrayer : le moteur poserait une peur sans fin.

**Limites**
- Un personnage de bas niveau n'en croise pas : sous 200 PX de budget, elle ne laisse que ses traces.
- Un grand donjon garde sa puissance : aucune créature unique au fond.
- En solo seulement ; à la table, le MJ n'a pas encore de geste pour en poser une.
- Annuler le tour où l'on en entend parler laisse sa page au wiki. ~~En entendre parler de nouveau en crée une autre.~~ Comblé le 2 janvier 2027 : la page laissée est reprise, sans rien doubler.
- Pas essayé contre la vraie base, ni dans une vraie partie.
