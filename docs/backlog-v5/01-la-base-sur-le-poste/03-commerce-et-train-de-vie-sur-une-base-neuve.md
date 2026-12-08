# ☐ V5-3 — Le commerce et le train de vie s'écrivent aussi sur une base neuve · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-248, puis V4-11

**Objectif.** Sur la base locale neuve de l'essai (V4-8), après `ingest:srd`, `write-commerce-2024` échoue (fiche `standard-exchange-rates` introuvable) et `write-lifestyle-expenses-2024` échoue sur une clé étrangère `ruleset_id`. Ces scripts supposent des données présentes en ligne et absentes du SRD seul. Une partie solo locale n'a donc ni commerce ni train de vie.

**À faire.**
- Trouver ce que chaque script suppose et d'où cela vient en ligne (un autre script, une saisie à la main, un ruleset personnel).
- Faire que la suite « base vide, puis les scripts de données dans l'ordre » aboutisse, et écrire cet ordre dans `docs/LANCER-EN-LOCAL.md`. Si la donnée manquante est du contenu de règles hors SRD, elle reste de la donnée (`data/personnel/` ou base), jamais un fichier suivi par Git.
- Les règles officielles ne sont jamais modifiées (règle 18).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sur une base locale vide, la suite des scripts aboutit sans erreur, dans l'ordre documenté.
- [ ] Une partie solo locale propose le commerce et le train de vie.

**Dépend de.** V5-2.

**Ce qui a été fait** (à remplir à la clôture).
