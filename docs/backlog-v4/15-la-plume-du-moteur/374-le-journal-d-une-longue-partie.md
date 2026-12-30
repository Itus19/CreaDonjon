# ☐ V4-374 — Le journal d'une longue partie : lire la fin, et ne plus s'arrêter à mille événements · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une partie doit tenir des centaines d'heures. Or `listSessionEvents` (`src/server/repos/sessions.ts`) demande tout le journal en une requête, du plus ancien au plus récent, et PostgREST n'en rend que mille lignes (`supabase/config.toml`, `max_rows`). Constaté en lisant le code pendant V4-322, pas encore vu en jeu : au-delà de mille événements (quelques centaines de tours), rouvrir la partie montrerait le début du fil au lieu de la fin, « Annuler ce tour » chercherait le dernier tour parmi les plus anciens, et les offres de quête récentes ne seraient plus vues. Avant même cette limite, tout le journal (avec les états relevés à chaque tour) voyage à chaque ouverture, et à chaque tour dans `quetesDuTour.ts`.

**À faire.**
- Mesurer d'abord sur une partie du Banc d'essai : lignes et octets par lecture, à cent, cinq cents et mille événements.
- Le fil : ouvrir sur les derniers tours (`listSessionEventsDepuis` existe) et charger plus haut à la demande.
- « Annuler ce tour » et le volet de combat : ne lire que la fin utile.
- Les quêtes (`soloQuests.ts`, `quetesDuTour.ts`) : une requête ciblée sur les événements de quête.
- La chronique de fin et la relève lisent tout, une fois : par pages, champs utiles seulement (`listEvenementsVecus` montre comment).
- Écrire les coûts avant et après dans `docs/QUOTAS.md`.

**Sous-tâches Haiku** : recenser les appels de `listSessionEvents` et ce que chacun lit du `payload`.

**Critères d'acceptation**
- [ ] Un journal de 2 500 événements rouvert montre ses derniers tours (test).
- [ ] « Annuler ce tour » défait le dernier tour d'un tel journal (test).
- [ ] Aucun tour ordinaire ne relit tout le journal.

**Dépend de.** Rien.
