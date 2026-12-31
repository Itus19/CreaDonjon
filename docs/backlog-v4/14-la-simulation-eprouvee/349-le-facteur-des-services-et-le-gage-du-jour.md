# ☑ V4-349 — Le facteur des services, le gage du jour et le rapport de vie (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Les deux villes du §10.7 rendent les prix écrits dans la spec.
- [x] Un test de propriété : sur mille villes tirées, aucun facteur ne sort de ses bornes.
- [x] En réglage `simple`, tous les prix sont ceux d'aujourd'hui.

**Dépend de.** V4-332 (le prix du travail). Attend le banc V4-262.

**Ce qui a été fait** (30 décembre, sans migration).
- **Le noyau** : `economie/services.ts` (six services, cinq termes bornés, le quartier, `facteurDesServices`, `gageDuJour`, `rapportDeVie`) et `economie/vivres.ts` (ce que valent les vivres de chaque ville, au présent). Le prix écrit par le MJ l'emporte.
- **Ce que la ville garde** : quatre nombres dans `history_present.services`, seulement si le réglage est allumé. Le résumé d'Anteau y prend 15 ko. L'histoire elle-même ne change pas, à l'octet près.
- **Qui lit le gage** : la personne qu'on engage (`rules/gages.ts`) et la condition des gens (`condition.ts`).
- **Le réglage** `services` (« Le prix des services ») est à l'écran avec les autres.
- **Mesuré sur Anteau** (1 000 ans, une graine, 681 villes). Travail simple : 14 villes sous 0,8, 23 au-dessus de 1,3. Travail vivant : 208 et 72. Une journée de manœuvre va de 1 pa 2 pc à 3 pa 2 pc. Les vivres coûtent 0,4 s, une fois par import, par année et par saison rattrapée.

*Écarts, dits ici.*
- Le prix du travail se rapporte à la ville du milieu, et non à la table : neuf villes sur dix y sont pleines, elles auraient presque toutes payé 30 % de moins.
- Le troisième lecteur du gage, le personnage qui travaille à la journée, n'existe pas encore : il viendra avec V4-334.
- Aucun prix de nuitée, de repas ou de train de vie ne change encore en partie : c'est V4-351, qui saura aussi dans quel quartier est le lieu.
- Une armée de passage ne compte pas dans l'affluence : les passages n'en ont pas le genre.
