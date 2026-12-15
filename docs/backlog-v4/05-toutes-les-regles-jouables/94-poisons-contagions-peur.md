# ☑ V4-94 — Poisons, contagions magiques, peur et tension mentale · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Les quatorze poisons du SRD sont dans les données (`data/srd/srd-2024.json`, « Poisons ») et personne ne les lit ; les contagions magiques, la peur et la tension mentale de la « Boîte à outils » n'ont aucun code. Une fois le ticket fait, ces afflictions se jouent : une exposition, une sauvegarde, un effet qui dure, une façon d'en sortir.

**Ce ticket ne refait pas** : les plantes toxiques et leurs sosies (V4-77, qui **se sert** des gabarits de poison posés ici) ; l'état Empoisonné et l'état Effrayé (V4-56) ; les épidémies qui frappent une ville dans l'histoire du monde (déjà simulées) ; le moral des PNJ au combat (décision du 28 novembre) ; la psyché (V3.2-40) ; le marché noir (V4-88), où un poison pourra s'acheter.

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Poisons** : les quatre voies (contact, ingestion, inhalation, blessure) ; chaque poison du SRD en donnée, avec son DD, son effet et sa durée ; enduire une arme ou des munitions ; acheter (prix du SRD, selon la loi du lieu) ; récolter sur une créature morte ou neutralisée (test, risque de s'empoisonner).
- **Contagions magiques** : les trois exemples du SRD en donnée ; l'incubation, les sauvegardes répétées, la guérison par le repos ou la magie. Rien ne relie encore une épidémie de ville à un personnage : ce ticket pose seulement la règle sur une créature.
- **Peur et tension mentale** : les DD d'exemple, l'effet, les effets prolongés et leur fin. À la table, le MJ les déclenche ; en solo, seulement devant ce que le SRD cite, jamais sur une idée de l'IA.
- Ce que le personnage ne sait pas ne part pas au navigateur (règle 5) : un poison ingéré à son insu ne se voit qu'à son effet.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] Chaque poison du SRD est lu depuis les données et s'applique par sa voie, avec son DD et sa durée (tests).
- [x] Une arme enduite n'empoisonne qu'un coup qui touche, et la dose part (test).
- [x] Récolter un poison demande le test de la règle ; l'échec de 5 ou plus empoisonne (test).
- [x] Une contagion suit ses sauvegardes jour après jour et se termine comme la règle le dit (test).
- [x] Un poison que le personnage ignore avoir bu n'apparaît pas dans ce que reçoit le navigateur (test).
- [x] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [x] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. V4-56 pour les états, s'il est fait ; V4-77 attend ce ticket pour ses plantes toxiques.

**Ce qui a été fait** (13 décembre 2026, fil « Jouer poisons, contagions et peur »).
- Données : `data/srd/afflictions-2024.json` (quatorze poisons et le poison basique, trois contagions, peur, grand stress et effets prolongés, récolte et enduction ; la table créature → poison de la récolte est un choix de l'auteur, lu des blocs de stats du SRD).
- Noyau : `src/core/rules/afflictions.ts` et ses tests. Une affliction est un effet qui dure (`entity_active_effects`) portant un champ `affliction` (compteurs, prochain jet, répit, immunité) : aucune migration. Le noyau décide (une `Consequence`), le serveur écrit.
- Serveur : `afflictionsEnBase.ts` (porteurs, dés du serveur, écriture ; le moteur des fiches est injecté pour éviter un cycle d'imports), `afflictions.ts` (repos long), `afflictionsSolo.ts`, `afflictionsDuMj.ts` et la route `/api/campaigns/[id]/afflictions` (MJ seul). Branché au début de tour, aux dégâts (réveil, crise), au repos (Peste des égouts, Teinture pâle), au temps du tour solo, au coup qui touche (arme enduite).
- Vue joueuse : la fiche envoyée au navigateur remplace un mal ignoré par « Un mal inconnu » (`effetsPourLeJoueur`).
- Table (option C de l'auteur) : « Exposer à… » sous les Gestes du MJ de la créature choisie, et la page Afflictions des Outils du MJ (plusieurs personnes, « Un jour passe »).
- Complété avant fusion (choix de l'auteur, 14 décembre) : propagation de la Fièvre rieuse au début du tour (émanation lue sur le plan, table et solo), de la Pourriture oculaire à l'empoignade du solo (choix noté : l'empoignade vaut contact de peau ; à la table, le MJ coche « par propagation ») ; convalescence (bouton du MJ, et en solo quand la phrase dit des jours de repos qui en font trois) ; le moteur lit le vrai niveau d'Épuisement (PJ : état de jeu ; autre créature : les niveaux tenus sur sa contagion).
- « À son insu » (choix A de l'auteur) : la ligne d'effet ne garde que le déguisement, le vrai état vit dans `affliction_secrets` (migration `20261214120000`, MJ seul, test RLS) ; un geste de la joueuse (son repos long à la table) ne fait pas avancer le mal caché, le prochain geste du MJ le fait.
- Complété après la migration : le type et l'espèce de la créature exposée sont lus (fiche du personnage, bloc de stats « Humanoïde (gnome) » d'un PNJ ; une lignée « gnome-des-forêts » compte comme gnome), à l'exposition du MJ comme à la propagation ; l'émanation joue aussi au début du tour de chaque PNJ du solo, avec les positions du passage en cours (une lecture pour tout le passage quand personne n'a de contagion).
- Deuxième complément : l'Épuisement joue enfin (core `epuisement.ts` : -2 par niveau aux tests d20 et -5 pieds à la Vitesse sur la fiche du PJ ; marque `epuisement:<n>` sur la ligne d'un PNJ, lue par ses sauvegardes, ses attaques et sa Vitesse) ; le Repos long d'une joueuse sur un mal caché se note sur le déguisement (`reposEnAttente`) et le prochain geste du MJ le rejoue dans l'ordre (`rejouerLesReposEnAttente`).
- Troisième complément : l'Épuisement joue aussi aux jets contre la mort (le 20 et le 1 se lisent sur le dé) et à tous les tests des PNJ (`resoudreJetPnj` lit la marque de la ligne ; hors combat, l'état de jeu du PNJ).
- Quatrième complément : le MJ corrige l'Épuisement d'un monstre (esquisse A : la jauge du personnage sur son bandeau ; la marque de sa ligne fait foi, les maladies la relisent).
- Limites : l'achat attend V4-88 ; le MJ joue les sauvegardes avec les dés du serveur, pas les vrais dés de la table.
