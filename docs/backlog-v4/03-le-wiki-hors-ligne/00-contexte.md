# Backlog V4 — 3. Le wiki de la table hors ligne

L'auteur prépare rarement sans Internet mais veut en avoir l'option : modifier le wiki de la table hors ligne, puis comparer au retour avec ce que les joueurs ont modifié en ligne, bloc par bloc, et arbitrer les vrais conflits (ADR 0141). C'est le chantier le plus coûteux de la V4 ; il vient en dernier.

Étude d'origine : https://claude.ai/artifact/Xk6yez7wCFux8j5fsmte8e

## Les règles qui tiennent

- Un conflit ne se règle jamais seul contre un joueur ; la version écartée reste dans l'historique.
- Le retour passe par les services existants (`canEditEntity`, Zod, version attendue).
- Séances, combats et jets de la table restent en ligne seulement.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-14](14-concevoir-le-wiki-de-la-table-hors-ligne.md) | ☐ | Fable | sans | Concevoir le wiki de la table hors ligne : spécification et tickets |
