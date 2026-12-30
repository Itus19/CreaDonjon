# ☐ V4-337 — Le marché noir, les lieux du vice et les façades lisent la règle de l'envers (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ranger les morceaux existants sous la règle unique, sans rien doubler (`specs/societes.md` §6.10).

**Lignes directrices** (Fable, 30 décembre).
1. **D'abord un test de non-régression** : en réglage `simple`, `forceAuNoir`, `ddDuMarcheNoir`, `chanceDEtrePris` et `lieuxDuVice` rendent ce qu'ils rendent aujourd'hui.
2. En `vivante` : le marché noir est le genre `goods` (son DD lit le degré) ; les lieux du vice gagnent les degrés 4 et 5 (des personnes, pas de lieu) ; `chanceDEtrePris` se généralise à toute visite.
3. Les façades d'une personne sont le degré 5 ; la trace `hidden_resistance` est le genre `dissent`.
4. La compagnie de l'ombre et les contrebandiers répondent à « qui le tient ».

À ne pas faire : réécrire `marcheNoir.ts` ; changer un nombre en réglage `simple`.

**Critères d'acceptation**
- [ ] Le réglage `simple` est inchangé (test).
- [ ] Aucune règle d'interdit ne vit plus ailleurs que dans `envers.ts` en réglage `vivante`.

**Dépend de.** V4-336.

**Ce qui a été fait** (à remplir à la clôture).
