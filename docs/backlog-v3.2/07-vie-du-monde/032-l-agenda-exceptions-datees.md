# ☑ V3.2-32 — L'agenda : exceptions datées · `M` · avec modèle IA (pour vérifier) — **fait le 29 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus** (migration, RLS, sortie de l'IA).

- Table des exceptions datées et des états (§5.1, §11) : `who` (entité ou graine d'occupant), `from`, `to`, `where`, `reason`, `kind` (agenda ou état) ; RLS par monde, refus par défaut.
- L'IA propose un rendez-vous dans la narration (`schedule`) ; le moteur valide (personne et lieu existants, créneau futur et borné) et l'inscrit (règle absolue 9 : passe par `ai_proposals`).
- Saisie à la main par le MJ ; une exception passée s'efface.

**Critères d'acceptation**
- [x] « Mabelle ira au marché demain à l'aube » : le lendemain à 6 h, elle n'est pas au comptoir (`sceneLife.test.ts` ; à rejouer avec le modèle local).
- [x] Un rendez-vous proposé pour une personne ou un lieu inconnus est refusé et consigné (`agenda.test.ts` ; ligne `ai_proposals` `set_agenda` au statut `rejected`, avec la raison).
- [x] Liste de contrôle `docs/SECURITE.md` passée pour la table et la route (droit vérifié avant lecture, Zod, RLS MJ seulement, test d'intégration `lifeAgendaRls.integration.test.ts` à lancer une fois la migration appliquée).

**Réalisé** : migration `20261129170000_agenda_de_la_vie.sql` (table `life_agenda` par partie, heures absolues de l'horloge, `set_agenda` dans `ai_proposals.kind`). Noyau `src/core/worldgen/agenda.ts` : `validerRendezVous` (personne présente, lieu courant ou accessible, futur, deux semaines et une journée au plus), `agendaDe` (la forme que lit `position()`). `materializeOccupants` reçoit l'agenda ; un PNJ du wiki qui a rendez-vous dans le lieu y vient pour la durée. La scène garde l'agenda utile (`scene.life.agenda`), lu avec la vie du lieu au changement de lieu (quatrième lecture en parallèle) : aucune requête de plus par tour. Narration : champ `schedule` (forme seule dans Zod, une forme fausse est ignorée sans jeter la narration), jugé et inscrit avant l'horloge (`src/server/services/lifeAgenda.ts`). « Annuler ce tour » efface le rendez-vous. Le MJ lit, note et retire des lignes dans le panneau de scène (`AgendaMj.tsx`, route `/api/solo/agenda`, planche `Solo.dc.html`).

**Écarts** : une personne calculée qui a rendez-vous dans un autre lieu que le sien n'y apparaît pas (elle n'a que sa graine) : elle quitte seulement son lieu. La saisie à la main ne vise que des entités du wiki. La sortie `event` (arrestation) vient avec V3.2-34.
