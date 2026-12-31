# ☑ V4-274 — Les personnes rencontrées vivent entre deux visites (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-273 : une personne rencontrée change avec les saisons, sa condition matérielle la pousse selon ses valeurs, et le personnage le constate en revenant.

**À faire.** Noyau pur, tests d'abord, à graine fixe ; annuler un tour défait ce qu'il a fait naître.

**Lignes directrices** (Fable, 30 décembre ; `specs/vie-du-monde.md` §20, ADR 0211).
1. `filDe(personne, depuis, jusqu'à, ville, journal)` : **rejoué**, jamais gardé, sur le modèle de `dependancePnj.ts`. Départ : `conditionDe` d'aujourd'hui. Un pas par saison, dans l'ordre du §20.4, trois tirages au plus, un changement par saison.
2. Qui a un fil (§20.2) et les deux plafonds, en constantes nommées.
3. La chaîne à six crans ; le toit par `toitDe` (V4-350) ; à défaut de V4-350, les quatre toits que la condition sait déjà dire.
4. Quatre pentes ajoutées **à la fin** de `PENTES` (`seek_work`, `sell_goods`, `borrow`, `beg`), leurs seuils, ce qui les fait réussir ; la psyché et les lignes rouges par le code existant.
5. Les dix événements de vie, chacun avec sa cause ; la place vacante reprise.
6. Les huit gestes du personnage, lus au journal.
7. Les faits **dits** épinglés au journal de la partie ; les états de présence dans `life_agenda` (source `event`). **S'arrêter et montrer la migration entière** si le journal ne peut pas porter un fait de vie.
8. Le réglage de monde `vies` (`figees` par défaut : rien ne change).
9. Qui tient à qui (§20.7), pour les personnes de renom seulement.

À ne pas faire : garder un fil ; changer un agrégat de ville depuis un fil ; une pente intime pour une personne mineure ou d'âge inconnu ; un appel de modèle.

**Critères d'acceptation**
- [x] Même partie, même graine : mêmes vies.
- [x] Une personne ruinée par un vol du personnage perd son toit en deux saisons au plus, et sa conduite suit ses valeurs (deux psychés, deux issues ; test).
- [x] Une personne aidée par le personnage remonte, et s'en souvient.
- [x] Le banc de partie entière (V4-262) montre des faits de vie en cent jours, dans le coût chiffré par V4-273.

**Dépend de.** V4-273.

**Ce qui a été fait** (31 décembre 2026, sans migration, pas essayé dans une vraie partie)
- **Le noyau** : `worldgen/filDeVie.ts` (une saison à la fois : la chaîne à six crans, les onze pentes, les dix événements, trois tirages au plus), `rules/viesDesGens.ts` (qui est suivi, les huit gestes, le retour en ville), `worldgen/viesDansLeLieu.ts` (la place perdue). Les mots : `src/i18n/filDeVieFr.ts`.
- **Qui est suivi** : les personnes qui ont une page, dès qu'on les croise ; celles qui n'en ont pas, dès qu'on leur a parlé, vendu, donné ou pris quelque chose, si on doit les retrouver à leur place. Le premier essai au banc ne suivait personne : presque tous les gens d'une ville sont sans page. Quarante par ville, soixante par partie.
- **Rangé dans la scène, pas au journal ni dans `life_agenda`** : « Annuler ce tour » le défait sans rien de plus. À chaque retour, l'état atteint devient le nouveau départ ; seule l'absence se rejoue (ADR 0211, « Précisions du code »).
- **Mesuré sur 2 000 vies tirées** : dix ans calmes, 4 % de morts et presque personne sous son ordinaire ; six saisons de disette, 48 % ont perdu un cran de bourse, 21 % sont ruinées, et il en reste 5 % dix saisons plus tard. Moins de 0,2 ms par vie.
- **Cent jours au banc de partie** (Anteau, graine 262, `--reglages vies=vivantes`, une option ajoutée au banc ; relevé dans les fichiers du projet, `bancs/2026-12-31-cent-jours-vies.html`) : 57 personnes suivies, deux faits de vie racontés au seul changement de saison de la période (« Riamsic porte le deuil d'un proche, à cause de la guerre »). Aucune requête de plus au changement de saison (124, contre 120 le 30 décembre avec d'autres changements depuis). Le joueur du banc ne donne ni ne vole : les gestes ne sont vérifiés que par les tests.
- **Le poids** : ces 57 vies pesaient 29 Ko dans la scène, qui se relit plusieurs fois par tour ; rangées autrement (`rangerLesVies`), elles en pèsent 8,4 Ko. Les octets lus par tour n'ont pas été remesurés sur cent jours depuis.
- **Choix maison** : une somme d'un mois de vie modeste (30 po) arrête une descente, trois mois changent une vie ; un vol d'économies fait sauter au cran 3, un petit vol coûte un cran ; une gifle ne compte pas ; trois nouvelles au plus par retour.
- **Reste** : « qui tient à qui » (§20.7) n'est pas codé : il demande les groupes d'une personne de renom, que V4-268 et V4-364 font naître. Les notables et les proches n'entrent que lorsqu'on les rencontre. Une dénonciation faite par le personnage n'est pas encore lue. Une personne qui a retrouvé un métier ne reprend pas la place d'avant. La page de la personne et la main du MJ sont V4-361.
