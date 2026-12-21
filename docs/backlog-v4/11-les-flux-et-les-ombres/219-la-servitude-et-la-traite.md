# ☐ V4-219 — La servitude et la traite : qui est asservi, d'où viennent les captifs, où on les vend · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** V4-50 nomme la servitude (esclavage, servage, travail forcé) parmi les violences d'une société, sans dire d'où viennent les personnes asservies, où elles vont, ni ce que cela fait à une économie. Une fois le ticket fait, la servitude a des sources, des routes et des marchés, des sociétés qui l'admettent et d'autres qui l'interdisent, et des suites : révoltes, fuites, abolitions.

**À faire.**
- **Les formes**, liste fermée partagée avec V4-50, validée par l'auteur le 20 décembre : l'esclavage-marchandise (une personne possédée, vendue, souvent héréditaire) ; le servage (attaché à une terre et à son seigneur, pas vendu seul) ; la servitude pour dette (V4-48) ; l'engagement à terme (quelques années de travail contre un passage ou une dette, puis libre) ; le travail forcé pénal, galères, mines, bagne (V4-47) ; la corvée d'État (des jours de travail dus chaque année) ; les captifs de guerre et les otages (rançonnés, échangés ou vendus) ; la servitude sacrée (des personnes données à un temple). Par État ou par peuple, chaque forme est admise, tolérée ou interdite, d'après les mœurs (V4-35), les classes (V4-39) et l'histoire.
- **Les sources**, chacune avec sa cause : les guerres (les vaincus, les villes prises, V3.2-191), les raids des pillards et des pirates (V4-216), la dette, la peine.
- **Les flux** : une part de personnes asservies par ville, qui suit les captures et les ventes le long des liens, comme les migrations (V3.2-189) ; des villes-marchés sur les routes de la traite ; là où c'est interdit, la traite passe au marché noir (V4-88).
- **Les suites** : l'économie d'une ville esclavagiste (production plus haute, stabilité plus fragile) ; révoltes serviles (couche des révoltes) ; fuites vers les pays où c'est interdit ; abolition comme réponse possible à une crise (V4-36) ; rancunes entre peuples.
- **De près** : un PNJ peut être asservi, affranchi, ancien captif, marchand, maître ; c'est son statut, son histoire et sa psyché. Le personnage peut être capturé et vendu (la suite de la captivité reste racontée avec des jets ordinaires, décision de l'auteur du 28 novembre), racheter ou libérer quelqu'un, et en porter les suites (loi du lieu, réputation, V4-220).
- **Bornes** : celles de V4-50. Les faits existent ; ce que le récit montre suit les réglages de contenu de la partie ; aucune violence sexuelle mise en scène.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §13.6. Bornes : V4-50.

*La liste d'abord.* `sim/servitude.ts` exporte les huit formes (identifiants : `chattel`, `serfdom`, `debt_bondage`, `indenture`, `penal_labour`, `corvee`, `war_captives`, `temple_servitude`) et lesquelles sont « dures » (`chattel`, `war_captives`, `penal_labour`). V4-50 la lit ; si V4-50 passe avant, c'est lui qui la pose, au même endroit.

*État ajouté* (clé facultative `servitude`) : par État, `formes[e]` : huit entiers (0 interdite, 1 tolérée, 2 admise) ; par ville, `asservis[i]` (part, 0 à 0,5) et `origine[i]` : l'État d'où vient la plus grande part (pour la rancune).

*Le statut de départ.* D'après les mœurs (V4-35) et les classes (V4-39) quand ils existent ; sinon tiré une fois par la graine de l'État : chaque forme dure est admise une fois sur trois, tolérée une fois sur trois ; le servage et la corvée, une fois sur deux.

*Formules.* Entrées (5 % d'une ville prise, 0,5 % par an sous les raids, 0,1 % par an × `misere`), sorties (2 % par an, fuites de 0,5 % par an par lien ouvert vers un État qui interdit), revenu `× (1 + 0,3 × asservis)`, stabilité `− 0,05 × part moyenne` par an au-dessus de 0,2, révolte servile `base × asservis × (1 − stabilité)` doublée par la famine : §13.6. Les captifs d'une ville prise **quittent sa population** et s'ajoutent à celle des villes-marchés du vainqueur, avec leur peuple : la population du monde est conservée (vérification du banc).

*La révolte et l'abolition.* La révolte servile passe par la couche des révoltes, avec la cause `servitude` : un seul chemin pour les révoltes. L'abolition est une réponse à une crise (V4-36), après une révolte servile, ou quand les mœurs changent : la forme passe à interdite, la part tombe en dix ans, stabilité −0,1 l'année de l'édit. Événement `abolition`, famille `politique`, avec sa cause. Une forme interdite peut revenir, par la même porte, après une guerre gagnée par un État endetté.

*De près.* Le statut d'une personne tirée suit la part de sa ville (V4-221, champ `statut`). Un marché ouvert n'existe que dans une ville-marché (recalculée) ; ailleurs, la traite passe par le marché noir (V4-88). Le personnage capturé : la suite reste racontée avec des jets ordinaires (décision de l'auteur du 28 novembre). Racheter ou libérer quelqu'un écrit le fait `captifs_liberes` (V4-220) et pèse sur la réputation selon la loi du lieu.

*Pièges.* Le servage, la corvée et l'engagement ne comptent pas dans `asservis` : ce sont des statuts. Ne pas créer de population : tout flux retire d'un côté ce qu'il ajoute de l'autre. Aucun enfant n'est matérialisé comme victime d'une violence ; aucune violence sexuelle n'est mise en scène.

*Banc.* Les quatre lignes « servitude » du §13.9 ; la part d'une ville ne monte jamais sans une entrée datée ; chaque révolte servile et chaque abolition a sa cause.

*Budget.* Sous 30 ms.

*Migration.* Aucune.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [ ] Sur vingt graines, la part de personnes asservies d'une ville monte après une guerre gagnée par un État esclavagiste, jamais sans cause (test).
- [ ] Là où l'esclavage est interdit, aucun marché ouvert n'existe ; la traite passe par le marché noir (test).
- [ ] Une révolte servile ou une abolition suit toujours une cause lisible au journal (test).

**Dépend de.** V4-50 (les formes de violence), V4-35, V4-39. Avec V4-47, V4-48, V4-88, V4-216.

**Ce qui a été fait** (à remplir à la clôture).
