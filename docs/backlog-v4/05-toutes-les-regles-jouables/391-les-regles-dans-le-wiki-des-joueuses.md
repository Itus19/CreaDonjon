# ☑ V4-391 — Les joueuses lisent les règles dans le wiki · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (31 décembre 2026) : une joueuse connectée consulte les règles avec la même présentation que le wiki, et les liens de règle d'une fiche ouvrent leur bulle au survol.

**À faire.**
- Wiki et Règles de la coquille joueuse dans le même livre (`LivreDuJoueur`), le sommaire portant une section « Règles ».
- Le lien public envoie une joueuse connectée vers le wiki des joueuses (`partageMembre.ts`). La visite anonyme et qui mène le monde gardent la vue publique.
- La liste des règles n'est demandée qu'à l'ouverture de la section (docs/QUOTAS.md).

**Critères d'acceptation**
- [x] Une fiche de règle s'affiche dans le livre, section « Règles » ouverte (à l'écran).
- [x] La redirection ne touche que les joueuses (test `partageMembre.test.ts`).
- [x] Les bulles des liens de règle : déjà là dans le wiki des joueuses, inchangées.

**Ce qui a été fait.** 31 décembre 2026. `app/m/[worldSlug]/joueur/LivreDuJoueur.tsx`, `components/rules/SectionReglesDuLivre.tsx`, `src/server/services/partageMembre.ts`. Le panneau des règles du combat et du solo ne change pas. Reste hors ticket : la prose d'une fiche de règle ne porte pas de liens, donc pas de bulle entre deux règles.
