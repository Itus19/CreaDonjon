# V3.1 — L'audit de fin : les retouches relevées en chemin

Partie de [`BACKLOG_V3.1.md`](../BACKLOG_V3.1.md). Un seul ticket, qui grossit
au fil des tickets : chaque défaut d'affichage ou petite gêne relevé en
vérifiant un ticket, et qu'aucun ticket prévu ne couvre, s'ajoute ici (avec
sa date et le ticket où il a été vu) au lieu de rester dans une note
« Restes » de `termines.md`. Il se traite **à la fin de V3.1**, en une passe :
une seule session de vérification au navigateur, des retouches cohérentes
entre elles. Un défaut qu'un ticket à venir touche de toute façon va dans ce
ticket-là, pas ici.

### ☑ V3.1-144 — Audit de fin de V3.1 : les retouches d'affichage · `M` · sans modèle IA — **à faire en dernier**

**Modèle conseillé : Sonnet** pour les retouches, une fois la liste triée par
Opus ; vérification au navigateur par Opus.

**Relevé le 24 octobre**
- *V3.1-38, Initiative du MJ au téléphone* : les noms des participants sont
  très tronqués (« Mons… ») — les colonnes CA/PV prennent la place.
- *V3.1-38, joueuse* : après le jet d'initiative, le volet de dés s'ouvre
  par-dessus la fiche, alors que l'invitation a déjà montré le résultat.
- *V3.1-38* : le bleu des PV temporaires est une constante locale
  (`oklch(0.72 0.13 235)`), à promouvoir en jeton de la charte (§ jetons).
- *V3.1-57, Règles actives* : « Variantes et import » ne s'ouvre de force
  dès `@md` que sur les navigateurs qui connaissent `::details-content`
  (Chromium 131+, Firefox 143+) ; ailleurs il reste replié.
- *V3.1-60, Publication* : supprimer, depuis la galerie, l'image
  personnelle qui est le fond du wiki fait basculer le wiki sur « Artwork C »
  sans le dire ; un enregistrement de fond qui échoue laisse l'aperçu sur le
  choix non enregistré (le message d'erreur s'affiche).
- *V3.1-42, Cahier* : une page partagée, ou qui l'a été, ne se supprime pas
  depuis le cahier (aucune route ne retire l'entité `shared_note`).

- *V3.1-106, création d'un combat* : `POST …/combats` accepte une clé de
  monstre inconnue du ruleset (« goblin » dans un monde 2024) et crée un
  participant sans CA, sans PV ni actions, au lieu de refuser ; l'écran ne
  propose que des monstres valides, mais la route devrait dire non.

- *V3.1-112, sauvegardes* : supprimer ou terminer un combat laisse ses
  sauvegardes en attente (`combat_id` remis à nul) ; la joueuse peut encore
  y répondre, le MJ non (« Cible introuvable »). La fin d'un combat devrait
  les annuler.
- *V3.1-112, historique des jets* : le jet de dégâts d'un sort s'intitule
  par la clé (« Sort — sacred-flame ») au lieu du nom traduit ; même chose
  dans le fait d'une attaque de sort ciblée (`targetedRoll`, branche
  `spell_attack`).

**À rejouer en direct pendant l'audit** (codé, relu, jamais vu à l'écran) :
la fin de combat confirmée (« Terminer » / « Continuer ») et la liste des
combats qui suit l'état sans recharger (V3.1-38) ; les dés doublés au
critique d'un jet ciblé (un 20 naturel).

**Critères d'acceptation**
- [x] Chaque point ci-dessus est corrigé, ou écarté avec sa raison.
- [ ] Vérifié au navigateur, ordinateur et 390 px. *Reporté en fin de [BACKLOG_V4.md](../BACKLOG_V4.md), « Vérifications de l'auteur » (8 décembre) : il faut un combat monté contre la vraie base.*

---

## Passe du 18 novembre — ce qui est fait

**Corrigés (code, sans vérification à l'écran encore).**
- *V3.1-106, création d'un combat* : les clés sont résolues **avant** la moindre écriture (`createCombatFromMonsters`) ; une créature que le ruleset ne connaît pas rend `unknown_monster`, la route répond 400, et plus rien n'est créé — ni participant sans CA ni PV, ni combat vide. Au passage, une lecture par **clé** au lieu d'une par figurine (huit gobelins = une lecture, pas huit).
- *V3.1-112, sauvegardes orphelines* : `cancelPendingSaveRequestsForCombat` passe à `cancelled` les demandes encore en attente ; appelée quand un combat se termine (`endCombat`) et **avant** sa suppression (après, la ligne a perdu son `combat_id` et devient introuvable). Aucune migration : le statut `cancelled` existait déjà dans la contrainte, et la RLS `save_requests_admin_update` autorise déjà le MJ.
- *V3.1-112, historique des jets* : les dégâts d'un sort s'intitulent par le **nom traduit** (`resolved.name`, déjà chargé — aucune lecture de plus) ; l'attaque de sort ciblée nomme le sort comme la branche « sauvegarde » le faisait déjà.
- *V3.1-38, bleu des PV temporaires* : promu en jeton `--hp-temp` dans les six blocs de thème de `tokens.css` (même luminance que `--players` dans chacun, teinte et chroma du bleu d'origine) et exposé en `--color-hp-temp` ; `AnneauPv` porte `stroke-hp-temp` au lieu d'une constante. **Le bleu change très légèrement en thème sombre** (L 0,72 → 0,76) : c'est le prix de la cohérence entre thèmes, à regarder à la vérification.

**Écarté, avec sa raison.**
- *V3.1-57, `::details-content`* : le sélecteur est aujourd'hui supporté par les trois moteurs (Chromium 131+, Firefox 143+, Safari 18.4+), et le repli ne touche qu'un atelier secondaire de l'écran Règles. Le rendre portable demanderait soit de dupliquer le contenu (formulaires et identifiants en double), soit de montrer le summary sur grand écran, c'est-à-dire de défaire le dessin décidé. Coût réel supérieur au défaut ; à reprendre si un navigateur de la table l'exige.

- *V3.1-42, Cahier* : **une page partagée se supprime enfin.** C'était le seul défaut fonctionnel de la liste, pas une retouche : aucune route ne retirait l'entité `shared_note`, l'écran n'offrait même pas le bouton, et une page repassée en privée restait elle aussi indéboulonnable. `deleteSharedNotebookPage` retire l'entité (la RLS tranche, `app.soft_delete_entity`) **puis** le lien du cahier — dans cet ordre : l'inverse laisserait une page lisible de la table que son autrice ne retrouverait plus. Route `POST …/notes/delete-shared`, bouton en mode « partagée », et une confirmation qui dit ce qui disparaît vraiment (« ET de Partagées à la table, pour tout le monde »). Le garde-fou reste pour une page qui en **contient** une partagée. Vérifié : `sharedNoteDelete.integration.test.ts` (3 cas : une autre joueuse est refusée, l'autrice supprime et plus personne ne la lit, supprimer deux fois ne casse rien).

**Reste de cette liste** : les noms tronqués de l'initiative au téléphone, le volet de dés qui s'ouvre par-dessus la fiche après l'initiative, la bascule silencieuse du fond de wiki à la suppression d'une image, et les deux parcours « à rejouer en direct ». Tous se jugent à l'écran, avec un combat monté.

## Passe du 8 décembre — le reste

**Corrigés (code, sans vérification à l'écran encore).**
- *V3.1-38, volet de dés après l'initiative* : la cause était l'abonnement aux jets en direct, qui ouvre l'outil de dés (ou, au téléphone, la notification) pour **tout** jet inséré, y compris la ligne `dice_rolls` de l'initiative que la joueuse vient de lancer. Le fournisseur `DiceRollProvider` offre maintenant `retenirJetsEnDirect()` : tant que l'invitation d'initiative est montée, un jet en direct rejoint l'historique sans rien ouvrir. Un compteur dans une ref, pas un état : aucun rendu de plus, aucune requête de plus.
- *V3.1-60, fond du wiki supprimé depuis la galerie* : le repli sur « Artwork C » se dit, sous la grille (« Cette image était le fond choisi : le fond revient à « Artwork C ». »). Même message dans Personnalisation, qui partage le sélecteur.
- *V3.1-60, enregistrement du fond qui échoue* : `PublicationPanel` garde ce que le serveur a vraiment enregistré ; un envoi refusé ramène l'aperçu, le mode, le flou **et** la vignette choisie sur cet état, et le message d'erreur reste affiché. Le sélecteur reçoit une `revision` qui, seule, ramène sa sélection (ajustée pendant le rendu, pas dans un effet).
- *V3.1-38, noms tronqués au téléphone* : le nom d'origine (« Gobelin chef de guerre » sous un nom donné par le MJ) cède sa place au nom d'abord (`shrink-[8]`), sans disparaître (2,5 rem au moins). Mesuré sur une maquette de la ligne à 390 px : le nom passe de 71 à 88 px. Les colonnes CA, PV et anneau gardent leur largeur fixe (choix du dessin, pour l'alignement d'une ligne à l'autre). Si c'est encore trop court à l'écran, la suite est un choix de dessin (nom d'origine seulement dans la ligne dépliée), avec esquisses.

**À rejouer en direct** : la fin de combat confirmée, la liste des combats qui suit l'état, et les dés doublés au critique d'un jet ciblé rejoignent la vérification à l'écran en fin de V4. Les dés doublés sont déjà couverts par des tests (`src/core/rules/action.test.ts`, `resolveDamageRoll` au critique ; `targetedRoll.integration.test.ts`, dégâts avec `critical: true`).

**Inchangé** : *V3.1-57, `::details-content`*, écarté le 18 novembre (raison plus haut).

