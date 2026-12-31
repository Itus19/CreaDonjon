# ☑ V5-3 — Le commerce et le train de vie s'écrivent aussi sur une base neuve · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-248, puis V4-11

**Objectif.** Sur la base locale neuve de l'essai (V4-8), après `ingest:srd`, `write-commerce-2024` échoue (fiche `standard-exchange-rates` introuvable) et `write-lifestyle-expenses-2024` échoue sur une clé étrangère `ruleset_id`. Ces scripts supposent des données présentes en ligne et absentes du SRD seul. Une partie solo locale n'a donc ni commerce ni train de vie.

**À faire.**
- Trouver ce que chaque script suppose et d'où cela vient en ligne (un autre script, une saisie à la main, un ruleset personnel).
- Faire que la suite « base vide, puis les scripts de données dans l'ordre » aboutisse, et écrire cet ordre dans `docs/LANCER-EN-LOCAL.md`. Si la donnée manquante est du contenu de règles hors SRD, elle reste de la donnée (`data/personnel/` ou base), jamais un fichier suivi par Git.
- Les règles officielles ne sont jamais modifiées (règle 18).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur une base locale vide, la suite des scripts aboutit sans erreur, dans l'ordre documenté.
- [x] Une partie solo locale propose le commerce et le train de vie.

**Dépend de.** V5-2.

**Ce qui a été fait** (31 décembre 2026).

- **La cause** : les deux scripts portaient en dur l'identifiant du ruleset de la base en ligne. Il est tiré à l'import, donc différent partout ailleurs. Rien ne manquait au SRD.
- **Le correctif** : `scripts/lib/ruleset-officiel.ts` le lit en base ; les trois scripts à rejouer après un import s'en servent (le budget de rencontre avait déjà sa propre lecture).
- **L'ordre** est écrit dans `docs/LANCER-EN-LOCAL.md`.
- **Vérifié** sur une base neuve montée pour l'occasion (les pièces de V5-1) : la suite passe, deux fois de rang sans rien doubler ; une partie de trois jours achète et tient une échoppe ; la carte d'une auberge donne le prix de la nuit, lu sur la fiche « Train de vie ».
- **Un défaut trouvé en vérifiant, présent aussi en ligne** : la carte d'une auberge ne montrait jamais le prix de la nuit. Le moteur lisait la fiche avec le schéma d'un bloc de wiki, qui refuse un bloc de règle ; et la base range « Prix » avant le libellé, que le moteur prenait pour la première colonne. Corrigé (`lodgingPriceFromBlocks`), avec ses tests.

**Limite, trouvée en chemin.** Sur une base neuve, presque toutes les règles sont en **anglais** : 49 fiches traduites sur 1 723. Les traductions ont été posées en ligne par une vingtaine de scripts, dont certains passent par une IA. Pour la base du poste, il faudra un fichier de traductions officielles à importer avec le SRD, ou les copier depuis la base en ligne avec les règles personnelles (point 8 de l'estimation de V5-1).
