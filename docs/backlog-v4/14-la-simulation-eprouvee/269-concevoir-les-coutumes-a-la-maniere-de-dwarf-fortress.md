# ☑ V4-269 — Concevoir les coutumes visibles, au plus près de Dwarf Fortress · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : que des sociétés se singularisent d'elles-mêmes, par exemple qu'un pays aux mœurs libres sur la nudité devienne un pays naturiste ; s'inspirer de Dwarf Fortress au plus près, en gardant ce que nous avons en plus : l'intime, la nudité, la sexualité. Aujourd'hui tout le vocabulaire est fermé et court : six axes de mœurs, quatre de l'intime, et la pudeur n'est qu'un mot à trois crans sans rien de visible.

**Ce que fait Dwarf Fortress** (à revérifier à la source en ouvrant le ticket : le wiki du jeu, pages « Personality trait », « Ethic », « Entity token » ; le relevé ci-dessous vient de la mémoire de Fable, le wiki n'ayant pas répondu le 30 décembre).
- **Des valeurs**, une trentaine par civilisation, de −50 à +50 : loi, loyauté, famille, amitié, pouvoir, vérité, ruse, éloquence, équité, bienséance, tradition, art, coopération, indépendance, stoïcisme, introspection, maîtrise de soi, tranquillité, harmonie, réjouissance, bel ouvrage, prouesse martiale, habileté, labeur, sacrifice, compétition, persévérance, loisir, commerce, romance, nature, paix, savoir. Chaque civilisation tire les siennes dans une fourchette propre à son espèce.
- **Des éthiques** : pour une vingtaine d'actes (tuer un des siens, un neutre, un ennemi, un animal ; torturer pour l'exemple, pour savoir, par plaisir ; trahir, manquer à un serment, mentir, saccager, entrer sans droit, voler, frapper, asservir, manger un être pensant, faire un trophée d'un corps), **un jugement gradué** : acceptable, affaire privée, justifié sous condition, mal avisé, mis au ban, effroyable, puni (réprimande, peine lourde, exil, mort), impensable.
- **Chaque personne** reçoit les valeurs de sa civilisation avec un écart personnel ; deux personnes aux valeurs opposées se disputent, et une valeur forte crée un besoin.
- **Les écarts d'éthique entre civilisations** nourrissent la diplomatie et les guerres.
- **Des formes culturelles générées** par civilisation : formes de poésie, de musique, de danse, instruments ; des religions dont les dieux portent des « sphères ».

**Ce que fait Caves of Qud, et ce qu'on en prend** (demande de l'auteur, 30 décembre ; sources : le wiki du jeu, pages « Village » et « Water Ritual », et l'article de Grinblat et Bucklew, « Subverting Historical Cause & Effect », 2017).
- **Chaque village est singulier à peu de frais** : un nom, deux faits d'histoire tirés, une forme de gouvernement (un maire, ou un parlement), cinq rôles tenus (maire, artisan, apothicaire, garde, marchand), une quête tirée. À reprendre : une **fiche de singularité** par ville, déduite de nos couches et non tirée à vide : ce qu'on y mange (la denrée abondante, V4-84), ce qu'on y sait faire (le savoir ou l'institution, V4-39), un dicton né d'un fait de son histoire, un rite d'accueil.
- **Des domaines qui reviennent partout** : chaque sultan a des domaines (le verre, les étoiles, le sel…) qui marquent ses objets, ses lieux, ses cultes et ses noms. À reprendre : deux ou trois **motifs** par peuple, tirés une fois, que reprennent ses noms, ses fêtes, ses formes culturelles et ses artefacts (V4-51). C'est ce qui fait reconnaître une culture au premier coup d'œil.
- **Un rite d'échange** : le rituel de l'eau, où l'on partage une gorgée avec une personne de renom, puis où la réputation sert de monnaie (apprendre un savoir-faire, obtenir un secret, s'attacher quelqu'un). Rompre ce lien coûte cher auprès de tous. À reprendre : **le rite d'hospitalité** de chaque culture (étage 2), et ce qu'il ouvre.
- **Ce qu'on ne prend pas** : leur histoire n'est pas simulée (cinq souverains, une douzaine de faits chacun, expliqués après coup), et leur carte est fixe.

**À faire.**
- ADR et section de spec. Le modèle visé a trois étages, comme le leur :
  1. **Des valeurs** : passer de 6 + 4 axes à une trentaine, en gardant les nôtres à leur rang (l'ordre des données gardées ne change jamais) et en ajoutant celles de Dwarf Fortress qui manquent. Dire lesquelles la simulation fait dériver chaque année et lesquelles se déduisent (règle 16).
  2. **Des coutumes à jugement gradué**, à la place de mots à trois crans : pour chaque pratique, la société dit acceptable, affaire privée, mal vue, mise au ban, punie, impensable. Les pratiques reprennent les actes de Dwarf Fortress qui nous servent (la loi de V4-47 en couvre déjà sept) et ajoutent **ce que nous avons en plus** : le corps et le vêtement (nudité aux bains, nudité en public, se couvrir la tête, tatouages), l'intime (les usages de V4-49, repris tels quels), la table (viandes interdites, ivresse, jeûne), les morts (enterrer, brûler, exposer, garder chez soi), l'hospitalité (le toit dû à l'étranger, le prix du sang), la parole (jurer, mentir à un étranger).
  3. **Des formes culturelles tirées** par peuple, à graine fixe : fêtes de l'année, un style de vêtement d'après le climat et la pudeur, une ou deux formes de chant ou de danse, des rites de passage. Des faits, que le récit montre.
- **La fiche de singularité d'une ville et les motifs d'un peuple** (repris de Caves of Qud, ci-dessus) : déduits ou tirés à graine fixe, jamais stockés quand ils se recalculent.
- **Les combinaisons nommées** : une liste de portraits de société, chacun défini par quelques seuils (nudité publique acceptable, plaisir célébré, piété basse : « naturiste » ; ivresse impensable, jeûne, piété haute : « ascète »…). Le nom est déduit, jamais stocké.
- **Ce qu'on en voit en jeu**, coutume par coutume : ce que portent les présents, les lieux qui existent (bains, lieux de fête), la loi (un délit de plus ou de moins), la gêne ou la peine de l'étranger qui manque à l'usage (le personnage compris), ce que « demander les coutumes » apprend, et la phrase donnée au récit. Les formes sont celles de `specs/grammaire-des-mecaniques.md`.
- **Les garde-fous** : adultes seulement, comme en V4-49 ; le réglage des contenus matures de la partie coupe la mise en scène, jamais les faits ; rien de sexuel n'est mis en scène autour d'une personne mineure, quelle que soit la coutume.
- **Le poids** : une trentaine de valeurs par ville alourdit l'instantané et la couche des mœurs (371 ms aujourd'hui). Dire le budget, et ce qui se range par peuple plutôt que par ville.
- **Le gel** (V4-261) : dire si c'est une extension de la couche `moeurs` (permise) ou une couche nouvelle (elle attend).
- Soumettre à l'auteur la liste des valeurs, des pratiques et des portraits nommés, avec un exemple simple et un exemple complexe.

**Le calendrier et les fêtes** (tour d'horizon du 30 décembre). Presque rien dans le noyau ne dit quand un peuple fête, jeûne, se rassemble ou chôme. Les formes culturelles de ce ticket ont une date : fêtes des saisons, jours des morts, foires (V4-215), jeux et joutes, jours de vote ou d'assemblée (V4-276). Elles se rangent dans le calendrier de la partie et se voient en ville ce jour-là.

**Ajout du troisième passage (30 décembre).** Les langues : qui comprend qui, langue de cour, de culte et de commerce, ce qu'une langue étrangère coûte en ville (aujourd'hui les langues ne servent qu'aux noms). La mort : rites funéraires, deuil, culte des ancêtres, et ce qu'on fait des corps dans un monde où l'on relève les morts.

**Critères d'acceptation**
- [x] ADR proposé, spec écrite, « Lignes directrices » dans V4-270 et V4-271.
- [x] Les trois listes validées par l'auteur (carte du 30 décembre : « Valider telles quelles »).
- [x] L'exemple de l'auteur est déroulé de bout en bout : d'où vient le pays naturiste, ce qu'on y voit, ce qui arrive à l'étranger habillé, et à qui en sort.

**Dépend de.** Rien pour la conception ; V4-272 se conçoit avec lui.

**Ce qui a été fait** (30 décembre, Fable ; listes validées par l'auteur le même jour).
- `specs/societes.md` créée : le glossaire commun du thème (§0) et la conception (§1), avec l'inventaire de ce qui existe, les trois étages, l'écart entre sociétés, le calendrier, les langues, la mort, ce qu'on en voit en jeu, les garde-fous, la main du MJ, les réglages, le poids et le gel, et les deux exemples (le pays naturiste est déroulé en huit temps, §1.16).
- ADR 0199 proposé. Lignes directrices écrites dans V4-270, V4-271 et V4-272.
- **Les trois listes à valider** : vingt-huit valeurs (§1.2), cinquante pratiques et les huit usages de l'intime (§1.4), vingt et un portraits (§1.8).
- **Choix faits sans attendre, à corriger si besoin** : sept crans de jugement ; « puni » passe toujours par la loi de V4-47 ; extension de la couche `moeurs` et non couche nouvelle ; pas de dix ans pour les valeurs nouvelles ; réglages `coutumes` et `langues` dont le défaut redonne le monde d'aujourd'hui.
- **Limite** : le wiki de Dwarf Fortress a refusé toute lecture directe ce jour (§1.17). L'ordre des jugements et le rôle des écarts d'éthique ont été recoupés par une recherche ; les listes de valeurs et d'actes viennent de la mémoire de Fable et restent à relire à la source.
