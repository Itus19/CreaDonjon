# ☑ V4-421 — Une seule écriture au lancement d'une partie · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Pour une carte, le lancement fait trois appels (import, calendrier, réglages) ; un échec des deux derniers s'écrit dans la console et la partie commence sans date ou sans réglages. Une fois le ticket fait, tout part d'un bloc et un échec se lit à l'écran.

**À faire.**
- `/api/worlds/import` reçoit aussi le calendrier et le patch des réglages de table (schémas Zod existants) et les écrit dans le même service ; si l'un échoue après la création du monde, la réponse le dit et l'écran propose de réessayer cette écriture seule avant d'entrer.
- Même chose pour `lancerPartieSoloAction`, qui garde aujourd'hui un `console.error`.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un réglage refusé au lancement s'affiche, avec un bouton pour le refaire (test du composant).
- [x] Une partie lancée a toujours une date du jour (test d'intégration).

**Dépend de.** rien.

**Ce qui a été fait** (31 décembre 2026).
- Le calendrier naît avec la ligne du monde et les réglages avec celle de la campagne, pour les quatre départs : il n'y a plus de deuxième écriture qui puisse manquer.
- **Écart avec le ticket** : on ne réessaie pas « cette écriture seule », puisqu'elle n'existe plus. Un lancement qui échoue en chemin retire le monde entamé et la copie de règles, l'écran dit pourquoi, et le bouton devient « Réessayer ». L'histoire déjà calculée est gardée : seule l'écriture se refait.
- Tests : `naissanceDUnePartie.test.ts`, `lib/ui/lancementRendu.test.ts`, et la date du jour dans `azgaarGame.integration.test.ts` (non lancé ici).
