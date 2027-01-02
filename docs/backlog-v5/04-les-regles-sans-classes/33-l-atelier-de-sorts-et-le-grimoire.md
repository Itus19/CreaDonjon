# ☑ V5-33 — L'atelier de sorts et le grimoire, à l'écran · `L` · sans modèle IA · Modèle conseillé : Fable, puis Sonnet

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, on compose un sort en choisissant ses morceaux, on voit son coût et son plafond, et on retrouve ses recettes.

**À faire.**
- **Esquisses d'abord** : l'atelier (intention, élément, réglages, coût qui se met à jour, ce qui manque pour le lancer), le grimoire (recettes, qui les a découvertes).
- En solo, une phrase libre (« je veux voir à travers sa cape ») peut proposer une composition : le lexique d'abord, le modèle seulement pour classer, le moteur décide (ADR 0145).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Esquisse A retenue par le fil (consigne d'autonomie du 27 décembre 2026) ; l'auteur peut en changer.
- [x] Un sort au-dessus du plafond dit de combien et propose de forcer.

**Dépend de.** V5-31, V5-32.

**Ce qui a été fait**
- Quand la magie vient du monde, l'onglet Magie devient « Grimoire » et « Composer » (`components/blocks/MagieDuMonde.tsx`, `ComposerUnSort.tsx`), en solo comme sur la fiche large ; il s'ouvre même sans aucun sort connu.
- **Composer** : une phrase libre (« voir à travers sa cape »), changée en composition par un lexique fermé (`src/core/rules/atelierDeMagie.ts`), ou des pastilles. L'écran ne montre que les réglages que le pouvoir admet et recalcule le coût avec le `composer` du serveur. Au-dessus du plafond, il dit de combien et propose de forcer. La recherche passe par la route de V5-32.
- **Grimoire** : chaque sort connu, son coût du jour, ses compétences, l'écart au plafond, l'affinage et qui l'a découvert. En solo, « Étudier » écrit la phrase dans « Que fais-tu ? ».
- **Rien de caché ne part** : `GET /api/entities/[id]/magie` retire les mélanges jamais essayés, les listes de sorts et la table du contrecoup. Deux éléments jamais mêlés se chiffrent, sans dire ce qu'ils donnent.

**Limites**
- Le modèle ne classe pas encore une phrase que le lexique ne reconnaît pas, et ~~le lexique ne sert que dans l'atelier~~. Depuis le 2 janvier 2027, « je compose un sort pour voir à travers sa cape » le tente depuis le fil du solo (`rechercheDUnSort.ts`), et un verbe conjugué vaut son infinitif.
- Chercher demande d'être la personne qui tient les règles de la partie (limite de V5-32) . L'essai avance l'horloge depuis le 2 janvier 2027.
- Le canevas publié du catalogue n'est pas republié ; sa source l'est.
- Vu avec des données d'essai, à 390 et 560 px ; jamais dans une vraie partie.
