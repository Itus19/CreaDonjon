# ☑ V3.2-246 — Mesurer l'ouverture du solo et un tour, étape par étape · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** L'ouverture de l'écran solo prend 13 à 25 s en local (constat de l'auteur), et un tour est une seule longue requête (`docs/FLUX.md` §3, §4, G5, G6). La carte dit **où** sont les séries, pas **combien** chacune coûte. Une fois le ticket fait, on sait quelles étapes pèsent, chiffres à l'appui, et les tickets de correction sont rédigés d'après eux. Ce ticket ne corrige rien.

**À faire.**
- **L'ouverture** : passer `/joueur/solo` au protocole de `docs/CABLAGE.md` §2 (requêtes, vagues, chargements après affichage), une fois depuis le cloud et, si l'auteur le peut, une fois en local. Ajouter l'écran à `scripts/mesure-cablage.mjs` s'il n'y est pas. Le solo est réservé au superadmin : la mesure passe par le compte et la partie que l'auteur désigne, jamais par un compte neuf (`docs/TESTS.md`).
- **Le tour** : un chronométrage par étape de `POST /api/solo/tour`, actif seulement sous `CREADONJON_MESURE=1` (rien ne change en production) : avant le tour, classement, `playTurn` (contexte, résolution, vie du monde, tour des PNJ), chaque étape d'après-tour, contexte de narration, chaque appel d'IA. Une ligne `[mesure]` par étape, sans texte de joueur ni clé.
- Mesurer cinq tours types avec le modèle local : libre sans jet, avec jet, déplacement, combat, sommeil.
- **Le coût** (`QUOTAS.md` T3) : un passage d'ouverture et cinq tours, avant toute correction ; regarder le compteur du cycle Supabase d'abord.
- Consigner les chiffres dans `docs/historique/cablage-mesures.md`, corriger `docs/FLUX.md` §3, §4 et §6 là où la mesure contredit la lecture, puis **proposer** les tickets suivants à l'auteur (lectures de tête ensemble, fiche et fil portés par la page, contexte du personnage calculé une fois, étapes d'après-tour regroupées, réponse en deux temps avec son ADR). Ne pas les créer sans son accord.

**Sous-tâches Haiku** : lancer le pilote et l'analyse, rendre le tableau en dix lignes.

**Critères d'acceptation**
- [x] Le tableau de l'ouverture (requêtes, vagues, chargements après affichage) est dans `docs/historique/cablage-mesures.md`, daté.
- [x] Le tableau des cinq tours, étape par étape, y est aussi, avec la part de l'IA et celle de la base (combat et part de l'IA relevés par l'essai local, sans journal par étape : voir ci-dessous).
- [x] Sans `CREADONJON_MESURE`, la route du tour n'écrit aucune ligne de mesure (test).
- [x] Une liste de tickets proposés, classés par gain mesuré, est remise à l'auteur.

**Dépend de.** Rien ; plus lisible après V3.2-245 (les sondages ne brouillent plus la mesure).

**Ce qui a été fait** (7 décembre, PR 217).
- `lib/mesure/chrono.ts` : une ligne `[mesure]` par étape (cadres `ouverture`, `tour`, `encaisser`, `playTurn`, `application`, `narration`, `ia`), seulement sous `CREADONJON_MESURE=1` et hors production ; `src/core/mesure/etapes.ts` range les requêtes dans chaque étape ; `analyse-mesure.ts <journal> -` pour des tours joués à la main ; le pilote mesure l'écran solo (`MESURE_SOLO_*`, `MESURE_ECRANS=solo`).
- Mesures dans `historique/cablage-mesures.md` §8 : ouverture et quatre tours depuis le cloud, sur la partie « test claude » (copie d'Anteau, créée à la demande de l'auteur, connexion à son compte par lien à usage unique, avec son accord). Le cloud ne joint pas LM Studio, et une rue vide n'offre aucune cible : la part de l'IA et le combat viennent de l'essai local du même soir (dix tours, base Docker), chronométrés de bout en bout.
- `FLUX.md` §3, §4 et §6 corrigés d'après la mesure.
- Tickets suivants, retenus par l'auteur : V3.2-272 à 276.
- Reste possible : rejouer les cinq tours sur la Surface avec ce journal, une fois le modèle chargé en entier en mémoire (la mesure du jour aurait montré les mêmes délais dépassés).
