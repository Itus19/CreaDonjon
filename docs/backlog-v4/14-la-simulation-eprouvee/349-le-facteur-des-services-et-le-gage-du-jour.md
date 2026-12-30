# ☐ V4-349 — Le facteur des services, le gage du jour et le rapport de vie (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-288](288-concevoir-le-logement-et-le-prix-des-services.md) : les prix des services sortent de la ville, dans des bornes (`specs/societes.md` §10.2, §10.3, ADR 0208).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `economie/services.ts` : les cinq termes, chacun borné, en constantes nommées ; la table service → termes lus ; `facteurDesServices`, borné de 0,6 à 2.
2. Le facteur de quartier d'après `WardKind`.
3. `gageDuJour(ville, qualifié)`, borné de 0,6 à 1,6, lu par `rules/gages.ts`, par le travail du personnage et par `condition.ts` : **un seul appel**, trois lecteurs.
4. `rapportDeVie(ville)` et son effet d'un cran sur l'aisance de qui vit de ses bras.
5. Le prix écrit par le MJ l'emporte (test). Le réglage de monde `services` (`simple` par défaut).

À ne pas faire : garder un prix ; appliquer le facteur aux objets ou aux sorts payants ; sortir des bornes.

**Critères d'acceptation**
- [ ] Les deux villes du §10.7 rendent les prix écrits dans la spec.
- [ ] Un test de propriété : sur mille villes tirées, aucun facteur ne sort de ses bornes.
- [ ] En réglage `simple`, tous les prix sont ceux d'aujourd'hui.

**Dépend de.** V4-332 (le prix du travail). Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
