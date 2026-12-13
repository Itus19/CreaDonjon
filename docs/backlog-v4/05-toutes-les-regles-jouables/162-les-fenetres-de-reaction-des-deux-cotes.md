# ☑ V4-162 — Réactions et sauvegardes : la même fenêtre chez la joueuse et chez le MJ · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet) (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quand une réaction ou une sauvegarde est demandée à un PJ, la fenêtre doit s'ouvrir chez la joueuse et chez le MJ, sans réglage : si elle joue sans l'application, le MJ répond pour elle.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Chez la joueuse : une feuille qui monte du bas (téléphone) ou une fenêtre (tablette), puis disparaît ; rien d'affiché en permanence. S'appuyer sur `OffreReaction`, `OffreOpportunite`, les `save_requests` et `SauvegardesProvider`.
- Chez le MJ : un bandeau doré en bas du plan, une pastille sur la ligne du PJ, et « Répondre pour elle » qui ouvre la même fenêtre (lancer, ou saisir le dé de la table, V4-159 ; ou « Elle laisse passer »).
- La première réponse ferme l'autre fenêtre (le serveur refuse la seconde proprement). Le journal note une réponse saisie par le MJ.
- Pas d'interrupteur « joue sans l'application » (décision de l'auteur).

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] Une attaque d'opportunité offerte à un PJ ouvre la fenêtre des deux côtés ; la réponse du MJ ferme celle de la joueuse.
- [x] Une sauvegarde demandée se remplit par le MJ avec un dé saisi.
- [x] Deux réponses simultanées : une seule compte, l'autre reçoit un message clair.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-158, V4-159.

**Ce qui a été fait.**

*Premier temps, le serveur (12 décembre 2026).* Le ticket reste ouvert pour l'écran (Sonnet : feuille du bas, bandeau doré, pastille, « Répondre pour elle »), qui attend V4-158.
- Sauvegarde demandée : deux réponses en même temps (la joueuse et le MJ), la base n'en garde qu'une (`answer_save_request`) ; l'autre reçoit maintenant « Cette sauvegarde a déjà sa réponse » (409), et non plus un refus de droit.
- Sauvegarde au dé de la table : le d20 saisi seul ; les dés de bonus de la cible (Bénédiction) sont lancés par le serveur (`rngDeLaTable`, V4-159), ce qui n'était pas le cas avant.
- Attaque d'opportunité et réaction offertes à un PJ (`opportunite`, `reaction`) : champ `tableDice` (un d20, puis les dés de l'arme) ; la phrase dit « dé de la table ».
- Journal : une réponse d'un PJ de joueuse saisie par le MJ le dit (« réponse saisie par le MJ »), pour une sauvegarde, une attaque d'opportunité, une réaction.
- Tests : `saveRequests.integration.test.ts` (le MJ saisit 12 pour la joueuse, deux réponses simultanées), `opportunitesTable.test.ts`.

*Limite, à décider* : une offre d'attaque d'opportunité ou de réaction vit dans le compte de tour (`turn_usage`). Si le MJ et la joueuse cliquent dans la même demi-seconde, les deux réponses peuvent passer (lecture, puis écriture). Le rendre impossible demande une écriture conditionnelle dans la base, donc une migration (la fonction des changements signés). Une sauvegarde, elle, est déjà sûre.
- Limites reprises en **V4-169** (la course sur les offres, avec sa migration).

*Second temps, l'écran (13 décembre 2026).* Chez le MJ : un bandeau doré en bas du plan, une ligne par demande faite à un PJ, avec « Répondre à sa place » ; une pastille dorée sur la ligne du PJ dans l'ordre du tour ; la fenêtre `FenetreDeDemande` (modale, Échap = « Plus tard ») reprend l'interface de « En attente » pour cette demande, plus le dé de la table (d20 seul ; les dés de l'arme d'une attaque au passage sont lancés par le serveur). Chez la joueuse : les offres montent en feuille du bas sur téléphone, en fenêtre centrée sur tablette, comme la sauvegarde (`BandeauSauvegarde`), avec le dé de la table, puis disparaissent. La seconde réponse (409) se dit clairement : « Le MJ a déjà répondu. » ou « Lyra a déjà répondu. ». Logique pure dans `lib/ui/demandesDeReponse.ts` (tests). Limite : une sauvegarde et une offre qui arrivent ensemble chez la joueuse se superposent. Contrôle à l'écran : V4-166.
