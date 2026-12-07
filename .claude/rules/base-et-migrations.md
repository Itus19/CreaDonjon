---
paths:
  - "supabase/**"
  - "src/server/repos/**"
  - "src/types/database.ts"
---

# Base de données, migrations, requêtes

Chargé quand la session touche `supabase/`, `src/server/repos/` ou les types de la base (V3.2-152). Les règles absolues 3, 14 à 18 et 20 de `CLAUDE.md` s'appliquent.

- **Avant d'écrire** : dans `docs/SCHEMA.md`, lis les sections des tables touchées (sommaire au §0), pas le document entier. Un changement de schéma absent de `SCHEMA.md` : arrête-toi et demande.
- **Migration, politique RLS, fonction `security definer`** : coche la liste de contrôle de `docs/SECURITE.md` §2 et dis ce que tu as coché.
- **Une nouvelle migration** met à jour la section de `SCHEMA.md` et les types (`supabase gen types typescript --local > src/types/database.ts`).
- **L'auteur applique les migrations à la main** dans l'éditeur SQL de Supabase : quand une migration est à appliquer, montre son SQL complet dans la réponse, en bloc de code, pas seulement le nom du fichier. Le bloc finit par la ligne qui inscrit la migration au registre (`npm run migrations:registre -- inscrire <version>`), jamais écrite dans le fichier : `docs/SCHEMA.md` §0.3.
- **Test d'intégration contre la vraie base** : lis `docs/QUOTAS.md` §3 (T1 à T5) et `docs/TESTS.md` (comptes de test, jamais de compte neuf) ; ne lance que le fichier concerné.
