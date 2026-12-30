# ☐ V6-18 — La vitesse : des pages légères avant le premier affichage · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] La page d'accueil de la table pèse moins de 60 Ko (312 Ko aujourd'hui).
- [ ] La fiche charge moins de 3 Mo de JavaScript et moins de 15 préchargements.
- [ ] Mesures avant et après dans le ticket, sur l'app construite.
- [ ] Aucune requête de plus à la base (`docs/QUOTAS.md`).

**Dépend de.** Rien.
