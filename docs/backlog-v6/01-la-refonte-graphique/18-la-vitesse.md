# ☑ V6-18 — La vitesse : des pages légères avant le premier affichage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-refonte-graphique](00-contexte.md) · Index : [BACKLOG_V6.md](../../BACKLOG_V6.md)

**Objectif.** Chaque page embarque 309 Ko de libellés ; la fiche charge 4,6 Mo de JavaScript et lance 54 préchargements ; aucun `error.tsx`. Une fois le ticket fait, le premier affichage est plus rapide, sans rien changer à l'apparence. **Ne dépend pas de la refonte : peut partir tout de suite.**

**À faire.**
- Ne passer au client que les libellés que l'espace lit (`app/layout.tsx`, `NextIntlClientProvider`).
- Charger à la demande l'outil de dés, les éditeurs de bloc, l'assistant de création.
- Borner les préchargements de route au survol.
- Retirer le double appel à `reference-chips`.
- Ajouter un `error.tsx` par espace, avec « Réessayer ».
- Compter les flous (`backdrop-blur`, 63) et garder ceux qui se voient.

**Critères d'acceptation**
- [x] La page d'accueil de la table pèse moins de 60 Ko (312 Ko aujourd'hui).
- [x] La fiche charge moins de 3 Mo de JavaScript et moins de 15 préchargements.
- [x] Mesures avant et après dans le ticket, sur l'app construite.
- [x] Aucune requête de plus à la base (`docs/QUOTAS.md`).

**Dépend de.** Rien.

## Mesures (31 décembre)

App construite, Banc d'essai, page chargée à froid, tailles décompressées, chaque fichier compté une fois.

| Écran | Page avant → après | JavaScript avant → après | Préchargements | Requêtes |
|---|---|---|---|---|
| Accueil de la table | 344 → 44 Ko | 2,06 → 1,61 Mo | 12 → 0 | 53 → 36 |
| Fiche (joueuse) | 785 → 186 Ko | 3,29 → 2,71 Mo | 54 → 0 | 163 → 108 |
| Table du MJ | 396 → 97 Ko | 2,08 → 1,69 Mo | 47 → 0 | 90 → 41 |
| Connexion | 310 → 12 Ko | 0,62 → 0,89 Mo (libellés compris) | 0 → 0 | 17 → 19 |

## Ce qui a été fait

- Libellés en fichier gardé par le navigateur ; l'anglais ne se charge que pour qui l'a choisi (ADR 0224).
- `src/i18n/fr.ts` tirait l'histoire du monde et les catalogues de nature dans le navigateur, par `splitCp` : déplacé dans `currency.ts`.
- Préchargement au survol (`components/shared/Lien`), outil de dés, assistant, éditeur, plan de déplacement et blocs de lieux à la demande.
- `error.tsx` avec « Réessayer » dans six espaces.
- Flous : 63 comptés. Ceux posés dans un panneau déjà flouté sont retirés ; les autres se voient et restent.
- `reference-chips` : les deux appels de la fiche ne sont pas un doublon. Le second demande d'autres clés, connues seulement après la réponse de la fiche ; aucune clé n'est redemandée. Les fondre retarderait les premières puces : laissé tel quel.
- En passant : quatre libellés anglais manquants.
