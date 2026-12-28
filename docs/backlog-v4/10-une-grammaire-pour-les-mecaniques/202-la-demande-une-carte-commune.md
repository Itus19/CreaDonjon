# ☑ V4-202 — La demande : une seule carte pour toute question posée par le jeu · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Sauvegarde, réaction, attaque d'opportunité, action prête, chute, échange de Vigilant : treize composants à la table et cinq en solo, trois endroits, cinq façons de dire non. Une fois le ticket fait, un composant `CarteDeDemande` et un type commun de demande existent, avec l'anatomie du §2.1 de la grammaire ; rien n'est encore branché dessus.

**À faire.**
- Forme : la demande (§2.1).
- **Maquette d'abord** (table, téléphone, solo, plusieurs demandes empilées), validée par l'auteur.
- Un type de vue commun (genre, personne, phrase, jet et DD, « changerait l'issue », réponses, vrai dé) dans `lib/`, alimenté par les vues déjà lues : aucune route nouvelle, aucune lecture de plus (`docs/CABLAGE.md` C1, `docs/QUOTAS.md`).
- Le composant ne charge rien ; la coque reste `FenetreDeDemande` (modale, feuille) et la carte du fil en solo.
- Les libellés du §4 dans `messages/`.
- Règles 5 et 8 : la vue reste filtrée côté serveur, le serveur lance les dés.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Les cinq genres de demande d'aujourd'hui s'expriment dans le type commun (tests de conversion).
- [x] La carte rend les quatre étages dans l'ordre, avec « Passer » ou « Plus tard » à droite (test de rendu).
- [x] La planche « Mécaniques » montre la carte.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200, V4-201.

**Ce qui a été fait** (27 décembre 2026). Rien n'est encore branché : aucun écran ne change.
- `lib/ui/demande.ts` : le type `VueDeDemande` (genre, personne, phrase, jet, « changerait l'issue », choix, réponses, refus, vrai dé, réponse gardée) et une conversion par source. À la table : sauvegarde, test, Initiative, réaction à un jet, réaction à un événement (contresort, soin de fin, attirance, rattrapage, ordres, danse), opportunité, action prête, chute, Vigilant. En solo : les trois offres du fil, la place après le coup, Vigilant, le jet et son Inspiration.
- Les choix qui précèdent une réponse (Frappe malicieuse, seconde cible, soin, danse) sont des données : plafond, dés dépensés, raison d'un refus, rangée qui dépend d'une autre. `REPONSE` donne les clés que l'appelant compare ; `danseChoisie` rend le corps que la route attend.
- `components/shared/demande/CarteDeDemande.tsx` (`forme` : `fenetre` ou `fil`) et `PileDeDemandes.tsx`, qui l'empile dans `FenetreDeDemande` ; celle-ci gagne `titreMasque` et `sansPied`, sans effet sur ses usages d'aujourd'hui.
- Maquette : `carte-de-demande/esquisses.html` (fichiers du projet). Seul point ouvert, la pile : esquisse B retenue par le fil (consigne d'autonomie du 27 décembre), la plus ancienne ouverte, les autres sur une ligne.
- Libellés dans `messages/` (`demande`). Les phrases des anciens composants partent avec eux, en V4-203 et V4-204.

**Pour V4-203 et V4-204.** Le soin de fin et l'Initiative ont « Plus tard », pas « Passer » : sans réponse, la règle soigne quand même, et l'Initiative reste à saisir par le MJ. Le menu « Changer de test » et le dé animé de `PastilleJet` se placent dans `children`.
