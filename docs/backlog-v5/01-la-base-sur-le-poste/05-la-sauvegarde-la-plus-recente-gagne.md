# ☑ V5-5 — Au lancement et à la fermeture, la sauvegarde la plus récente gagne · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-242, puis V4-13

**Objectif.** Une fois le ticket fait, l'app lancée sur la machine joue contre sa base locale et n'échange avec l'app en ligne qu'un fichier par partie : au lancement elle prend la sauvegarde en ligne si elle est plus récente, à la fermeture et à intervalles elle dépose la sienne.

**À attendre avant de commencer.** Le résultat de V4-8 et l'accord de l'auteur. Si la machine ne tient pas la base locale, ce ticket se réécrit.

**À faire.**
- Le dépôt des sauvegardes en ligne, par l'interface de stockage (règle 24), avec les dernières versions gardées pour chaque partie. S'il faut une table ou un compartiment de stockage nouveau : arrête-toi, montre le SQL complet et demande.
- Le script de lancement démarre la base locale et applique les migrations manquantes.
- Au lancement : `compareSaves` entre la base locale et le dépôt, puis import ou envoi. Divergence : l'écran de V3.2-240.
- En jeu : un envoi à la fermeture et un autre à intervalles, pour qu'une fermeture brutale ne perde pas la soirée. Dire ce que chaque envoi consomme (`docs/QUOTAS.md`).
- Les images voyagent à part, une à une, seulement quand elles manquent.
- Un ADR si une frontière se déplace, et la mise à jour de `docs/ARCHITECTURE.md` et de `docs/LANCER-EN-LOCAL.md`.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [x] Une partie jouée hors ligne sur la machine se retrouve en ligne au lancement suivant.
- [x] Une partie avancée en ligne se retrouve sur la machine au lancement.
- [x] Deux versions divergentes ne sont jamais fusionnées ni écrasées sans question.
- [x] Le dépôt garde au moins les trois dernières versions d'une partie.

**Dépend de.** V3.2-239, V3.2-240, V4-8.

**Ce qui a été fait** (2 janvier 2027, ADR 0241, sans migration).
- **L'échange.** L'app installée compare ses parties à celles en ligne à l'ouverture, toutes les vingt minutes et à la fermeture ; la plus récente remplace l'autre, images comprises. Hors ligne, rien ne se passe, le passage suivant reprend. La page ouverte n'est jamais dérangée.
- **Pas de dépôt à part.** La partie en ligne est elle-même le dépôt ; la base locale et ses migrations s'ouvrent avec l'app depuis V5-69 à V5-72.
- **Deux versions qui ont chacune avancé** : rien ne bouge, l'accueil de la machine montre les deux et propose trois issues.
- **Les trois dernières versions remplacées**, d'un côté ou de l'autre, restent en fichiers sur la machine ; l'onglet « Sauvegarde » les liste et en reprend une comme partie à part.
- **Corrigé au passage** : une partie remplacée par une autre version fait relire au serveur ce qu'il en gardait en mémoire.
- **Essayé** avec deux vraies bases et l'app construite : jouée ici puis montée, avancée en ligne puis descendue (une seconde chacune), coupée puis reprise, divergente et tranchée par « les deux », version reprise à part, supprimée en ligne sans y revenir.
- **Pas essayé** : la fermeture réelle sous Windows avec un compte connecté, et les vraies parties de l'auteur.
