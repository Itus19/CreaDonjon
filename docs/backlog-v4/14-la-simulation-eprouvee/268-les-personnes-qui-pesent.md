# ☑ V4-268 — Les personnes qui pèsent causent les événements de l'histoire (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-267 : les grands faits de l'histoire ont une personne pour cause, qui a vécu, choisi selon son caractère, et laissé une maison et des rancunes.

**À faire.** Noyau pur, tests d'abord, à graine fixe ; `figuresOf` ne tire plus après coup les figures que la simulation a fait vivre.

**Lignes directrices** (Fable, 30 décembre ; `specs/histoire-du-monde.md` §33.5, §33.6, ADR 0212). V4-362 doit être fait : les sièges et `titulaireDe` existent.
1. `facteurDe(décision, titulaire, cible)` : borné de 0,5 à 2, symétrique (un test de propriété vérifie que la moyenne géométrique vaut 1 sur mille titulaires tirés autour d'une même ville).
2. Dans chacune des couches du tableau du §33.5, **une ligne** : le taux comparé au tirage devient `taux × facteur`. Aucun tirage ajouté, aucun décalé.
3. Le fait au journal porte le siège, le rang et la raison (trois mots clés).
4. Les rancunes : nées des faits, trois par siège, héritées dans la maison, éteintes après deux générations ; leur table dans l'instantané (un champ facultatif de plus, absent d'un instantané ancien).
5. Le réglage de monde `personnes` au cran `decident`. Aux deux autres crans, l'histoire est celle d'aujourd'hui **à l'octet près** (test).
6. Si une fourchette du banc ne tient plus, le dire et s'arrêter : ne pas retoucher la fourchette.

À ne pas faire : une entrée dans `COUCHES` ; garder un titulaire ; un tirage propre au service.

**Critères d'acceptation**
- [x] Une guerre, une usurpation, un schisme et une fondation d'institution citent la personne qui les a décidés (invariant du banc).
- [x] Deux souverains aux caractères opposés, même situation, même graine d'année : des décisions différentes (test).
- [x] Budget de temps et taille de l'instantané tenus (V4-264).

**Dépend de.** V4-267 et le choix de l'auteur ; V4-362 ; le banc V4-262.

**Ce qui a été fait** (31 décembre 2026, sans migration, pas essayé dans une vraie partie)
- **Le facteur** : `worldgen/decisions.ts`. Une puissance de deux d'une somme de termes centrés (pôle, ambition, rancune), entre 0,5 et 2 ; sur quatre mille titulaires autour d'une même ville, sa moyenne géométrique est à moins de 2 % de 1 pour chacune des huit décisions.
- **Qui décide** : `history/sim/decideurs.ts`, lu par `guerres`, `successions`, `edits`, `violences`, `religions`, `societe` et `guilde`. Aucun tirage ajouté. Qui a déjà décidé dans l'année laisse la place.
- **La signature** est dans la cause du fait (`Cause.par` : siège, rang, caractère, trois raisons au plus). La chronique que l'on montre ne la porte jamais.
- **Les rancunes** : trois par trône, passées à deux règnes, effacées par une crise du trône ; nées d'une guerre perdue, d'une trahison, d'une capitale mise à sac, d'une union refusée. Champ facultatif `personnes` de l'instantané.
- **Les figures** : celle d'une guerre ou d'un schisme est la personne qui l'a décidé, et sa page (MJ) dit la raison que l'histoire a gardée (`summary.decided`). Une guerre finie après la mort de qui l'a déclarée revient à qui la finit.
- **Le réglage** « Les figures de l'histoire » gagne « Elles décident ». Il se change aussi en cours de partie, pour les années à venir.
- **Mesuré** : aux crans `effacees` et `mobiles`, journal et instantané d'Anteau sont identiques à l'octet près, réglages simples et vivants, sur mille ans. Au banc (dix graines d'Anteau, vingt d'essai, deux mille ans), chaque fourchette de l'histoire et du présent tenue sans les personnes l'est avec elles ; les trois écarts d'Anteau hors temps (liens peu fréquentés, bandes vivantes, bandes chez les vaincus) existaient déjà. Temps en guerre : 24,7 % sans, 24,9 % avec. Aucun fait décidé n'est anonyme ; trois guerres sur dix ont une rancune parmi leurs raisons.
- **Poids et temps** : moins d'un kilo-octet dans l'instantané. Environ une demi-seconde de plus sur huit pour deux mille ans d'Anteau, au profileur ; le budget total de V4-264 était déjà dépassé avant ce ticket.
- **Le banc** a un thème « personnes qui décident » : aucun fait anonyme, personne ne décide deux fois l'an, et toutes les fourchettes de l'histoire rejouées à ce cran.
- **Reste** : un axe de régime qui bouge n'est signé de personne (des faits le déplacent) ; une usurpation se tire encore après coup, et cite alors qui l'a faite ; les rancunes vivantes ne deviennent pas encore des torts au présent, et un pôle corrigé par le MJ ne pèse pas encore (V4-364).
