# ☐ V4-280 — Concevoir la famille et la parenté : unions, filiation, héritage, maison · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : les organisations familiales sortent du mélange des mœurs et des lois, par exemple la polygynie. Aujourd'hui V4-49 donne quatre axes intimes et huit usages (couple exclusif, à plusieurs ou libre ; qui choisit l'union ; séparation ; enfants ; pudeur…), et le foyer calculé (V4-238) les suit. Il manque ce qui fait une **parenté** : par qui passe le nom, qui hérite, où l'on vit, combien d'époux et d'épouses, et ce que la loi en dit. Une fois le ticket fait, une spec le pose.

**À concevoir**, en axes fermés déduits des valeurs, de la forme de société et du régime :
- **Le nombre** : monogamie, polygynie (un homme, plusieurs épouses), polyandrie (une femme, plusieurs époux, souvent des frères, là où la terre manque), unions de groupe, unions libres ; et qui y a droit en pratique (la polygynie est presque partout le fait des riches : dire ce qu'elle fait aux hommes pauvres sans épouse). Unions entre personnes de même genre, et entre espèces de longévités différentes.
- **La filiation** : par le père, par la mère, par les deux ; adoption ; enfants nés hors union ; qui élève (les parents, l'oncle maternel, la maison, la communauté).
- **La résidence** : chez lui, chez elle, à part, maison longue de tout un lignage.
- **L'héritage** : aîné, partage, dernier-né, la fille, la maison indivise, rien (tout revient au groupe). Il rejoint les lois de succession des trônes (§23) : même vocabulaire.
- **Ce qui s'échange à l'union** : dot, prix de la fiancée, service chez les beaux-parents, rien.
- **Qui a autorité dans la maison**, et l'âge où l'on s'unit (adultes seulement, règle de V4-49).
- **La loi et l'usage** : ce que la loi impose, tolère ou interdit, et ce qui se vit quand même (voir V4-282).
- **Ce que cela change** : la taille des foyers, la démographie, qui possède, les alliances entre maisons, les tensions (cadets sans terre, veuves, bâtards), le fil de vie d'une personne (V4-273), ce qu'une proposition au personnage veut dire.

**À lire.** Murdock (*Ethnographic Atlas*, les fréquences réelles des formes) ; Lévi-Strauss (l'alliance) ; Goody (dot et héritage, Eurasie et Afrique) ; Todd (types familiaux et idéologies : thèse discutée) ; Henrich, Boyd et Richerson sur la monogamie imposée. **Jeux** : Crusader Kings 3 (doctrines de mariage, concubines, héritage), Dwarf Fortress (unions et valeurs), RimWorld Ideology (préceptes sur le couple).

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal, jamais d'un tirage seul. Chaque effet porte sa source vérifiée ou la mention « choix maison » ; les références ci-dessus sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16) ; la conception chiffre ce qu'elle ajoute à l'instantané. Les contenus durs suivent les réglages de la partie. Adultes seulement pour tout ce qui touche à l'intime (V4-49).

**À rendre.** Une section de spec, le catalogue fermé avec ses causes, ses effets et ses fins, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (ils prennent les numéros libres à ce moment-là et attendent le banc V4-262).

**Les âges de la vie** (ajout du 30 décembre). Ce qu'une société fait de l'enfance (qui élève, à quel âge on travaille ou on apprend), du passage à l'âge adulte (rite, service, union), de la vieillesse (autorité des anciens ou mise à l'écart), des orphelins et des veufs et veuves : qui s'occupe de qui, la famille, la maison, la guilde, le temple ou personne. Les âges par espèce existent (`longevite.ts`) ; ceci est ce qu'on en fait. Les rôles selon le genre dans la maison se lisent sur la table des droits de V4-276.

**Déjà là, à reprendre et non à refaire** (vérifié dans le backlog et le code le 30 décembre). Les lois de succession et qui peut régner (V4-44, spec §23) ; les familles au présent, calculées à graine fixe : parents, enfants, fratries, maisons, héritiers, alliances entre maisons (V4-238, `src/core/family/`) ; les querelles de maisons, enfants cachés (V4-239) ; l'air de famille et les traits hérités (V4-32, V4-33) ; les couples, qui choisit l'union, la séparation, les enfants, la demande en mariage (V4-49, `worldgen/intime.ts`, `demandeEnMariage.ts`) ; les âges par espèce (`longevite.ts`). Le calcul familial suppose aujourd'hui un couple et ses enfants (2,3 à 3,2 par couple) : ce ticket dit ce qui change dans ce calcul quand la parenté est autre, et rien de plus.

**Critères d'acceptation**
- [x] Les axes de parenté sont fermés et se déduisent des valeurs et de l'histoire, sans tirage seul.
- [x] Une société polygyne, une polyandre, une matrilinéaire et une à maisons indivises sont décrites de bout en bout, avec ce que le personnage y vit.
- [x] Le lien avec les usages de V4-49, le foyer de V4-238 et les lois de succession est écrit : rien n'est doublé.
- [x] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-269 (valeurs), V4-276 (formes de société, groupes).

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/societes.md` §4 : la parenté d'une ville en douze axes fermés (huit de parenté, quatre des âges de la vie), déduits des valeurs, de la forme de société, des terres et des classes, par des tables ordonnées sans tirage ; `unions` précise l'usage `couple` de V4-49 sans le doubler ; la bascule d'un axe a sa cause au journal, un axe par ville et par pas de dix ans.
- Quatre lois de famille dans le catalogue des lois ; l'écart entre la loi et l'usage ; la correspondance avec les lois de succession du trône.
- Ce que le foyer calculé en fait (champ optionnel : absent, rien ne change) ; ce que le personnage voit et peut faire ; quatre sociétés de bout en bout (Sarranque, le Val d'Estène, les Hauts-Prés, Corvelune).
- ADR 0202 (proposée). Le code : V4-328, V4-329, V4-330, V4-331.
- **Sources.** Relus ce jour par leurs résumés en ligne : Henrich, Boyd et Richerson 2012 ; Goody et Tambiah 1973 ; Goldstein sur la polyandrie fraternelle. De mémoire, non relus : Murdock, Lévi-Strauss, Todd (sa thèse vaut zéro), les trois jeux. Toutes les tables de conditions et les bornes sont des choix maison.
- **Limites dites.** Rien n'est codé ni mesuré : les tables se règlent au banc V4-262. La double vie sous une loi contraire est renvoyée à V4-282.
