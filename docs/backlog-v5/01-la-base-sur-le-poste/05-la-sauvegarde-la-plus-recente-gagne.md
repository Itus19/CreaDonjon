# ☐ V5-5 — Au lancement et à la fermeture, la sauvegarde la plus récente gagne · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Une partie jouée hors ligne sur la machine se retrouve en ligne au lancement suivant.
- [ ] Une partie avancée en ligne se retrouve sur la machine au lancement.
- [ ] Deux versions divergentes ne sont jamais fusionnées ni écrasées sans question.
- [ ] Le dépôt garde au moins les trois dernières versions d'une partie.

**Dépend de.** V3.2-239, V3.2-240, V4-8.

**Ce qui a été fait** (à remplir à la clôture).
