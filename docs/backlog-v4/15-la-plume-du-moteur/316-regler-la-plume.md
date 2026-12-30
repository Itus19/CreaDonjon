# ☑ V4-316 — Régler la plume : richesse du texte, registre, voix écrites · `S` · sans modèle IA · Modèle conseillé : Sonnet (esquisses d'abord)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §8 et §9 · ADR 0198.

**Objectif.** Les briques de la plume ont des réglages (registre, personne du récit, voix et accents écrits, touches sensibles) que personne ne peut toucher. Une fois le ticket fait, ils se règlent avec le récit, au début de la partie et en cours de jeu.

**À faire.**
- Esquisses d'abord, à côté de la rangée des crans (V4-17, V4-225) : la plume vaut à tous les crans, y compris « sans récit ».
- Réglages : richesse (sobre, détaillée), registre, personne du récit, voix et accents (« marquées », « légères », « non »), voir la cause d'un détail sensible.
- Un aperçu : le même tour d'exemple récrit à chaque changement de réglage, sans appel au serveur si possible.
- Les réglages vivent dans `table_settings.recit` (pas de migration). Catalogue à jour.

**Sous-tâches Haiku** : reporter les libellés dans `messages/` ; mettre la planche du catalogue à jour.

**Critères d'acceptation**
- [x] Chaque réglage change l'aperçu tout de suite.
- [x] Un réglage changé en cours de partie vaut dès le tour suivant.
- [x] La planche du catalogue est à jour.

**Dépend de.** V4-308, V4-309.

**Ce qui a été fait** (30 décembre 2026)
- Trois esquisses : A, une section « La plume du moteur » sous « Le récit », l'exemple en tête ; B, les réglages glissés sous les crans, l'exemple replié ; C, deux colonnes, l'exemple à côté. **A retenue** : la plume vaut à tous les crans, donc elle a sa section ; et le volet du solo est trop étroit pour deux colonnes.
- Réglages : ton, longueur, personne du récit, voix, et « Montrer d'où vient un détail ». La personne et les voix quittent la section « Le récit ». Sans migration : `recit.richesse_plume` (`breve`, `detaillee`) et `recit.causes_plume` rejoignent `recit.registre_plume`.
- « Courte » retire une phrase à chaque longueur visée et tait ce qui se sent ; ce que le moteur juge indispensable reste dit.
- L'exemple est écrit par la vraie plume, dans le navigateur (`src/core/plume/apercu.ts`) : aucun appel au serveur. Ses tournures pèsent 300 Ko compressés ; elles se chargent une fois, quand l'exemple approche de l'écran.
- Les causes ne s'écrivent au journal que réglage allumé : elles valent pour les tours suivants, pas pour les anciens.
- Vérifié dans un navigateur à 390 et 640 px, avec le vrai composant mais sans base : chaque réglage change l'exemple. Pas essayé dans une vraie partie.
