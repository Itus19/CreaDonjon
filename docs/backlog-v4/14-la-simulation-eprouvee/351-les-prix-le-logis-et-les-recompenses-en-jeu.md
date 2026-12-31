# ☑ V4-351 — Les prix, le logis et les récompenses en jeu (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Montrer et faire jouer les prix de la ville, le logis et le plafond des récompenses (`specs/societes.md` §10.5, §10.6).

**Lignes directrices** (Fable, 30 décembre). Les règles sont posées par V4-349 et V4-350 ; ce ticket est surtout de l'écran.
1. Les cartes de prix affichent le prix déjà multiplié (`prixDuService`, V4-349 : la nuitée, le repas, le train de vie, le bain, l'écurie, le passage ; le quartier du lieu vient du plan de la ville) ; la phrase de la ville dit pourquoi quand il s'écarte.
2. Le logis : choisir un toit et un quartier, prix annoncé avant ; l'annonce à la première marche d'un impayé.
3. `bourseDuCommanditaire` : le plafond d'une récompense d'après qui l'offre (règle à faire coder par Opus si elle manque) ; au-delà, une promesse non payée, qui devient une dette envers le personnage.
4. Acheter une maison, là où cela se vend.

Esquisses d'abord (trois propositions), puis l'esquisse recommandée est codée sans attendre. Catalogue de l'interface mis à jour. Aucun montant ne vient d'un modèle.

**Critères d'acceptation**
- [x] Les deux villes du §10.7 se voient à l'écran avec leurs prix.
- [x] Une récompense ne dépasse pas la bourse de qui l'offre sans devenir une dette.

**Dépend de.** V4-350.

**Ce qui a été fait** (31 décembre, sans migration).
- **Les prix** : la nuit et la table d'une carte tirée suivent la ville (`economie/carteDesServices.ts`), dans la partie comme sur la page du lieu. Le quartier du lieu vient du plan, lu à l'arrivée. Une carte écrite à la main garde ses prix. Un plat qui suit déjà sa denrée ne paie pas les vivres deux fois. Une phrase dit pourquoi c'est cher ou bon marché.
- **Le train de vie** se paie au prix de la ville et du quartier où l'on a son toit.
- **Se loger** : une carte « Te loger » dans le volet « Ta réputation », un quartier par ligne (esquisse B sur trois). Un prix écrit sa phrase, le tour la joue (`economie/seLoger.ts`). Un logis se paie au terme échu, une chambre d'avance, une maison d'un coup ; une maison achetée reste à soi.
- **Les récompenses** : au-delà de la bourse de qui promet (`economie/recompense.ts`), le reste devient une dette envers le personnage, rendue mois par mois quand il est en ville. Un cadeau ne dépasse pas cette bourse.

*Écarts, dits ici.*
- Vérifié sur un rendu du composant et par des essais, pas encore dans une partie réelle.
- Le bain, l'écurie et le passage n'ont de carte nulle part dans l'app : leur prix se calcule, rien ne le montre.
- La liste des trains de vie, dans les réglages de la partie, montre toujours les prix des règles.
- Une annonce de la ville, sans personne qui la porte, est payée en entier : le trésor de la ville n'est pas dans son présent.
- Le lit de sa guilde ou de son temple attend que le jeu sache de quoi le personnage est membre (V4-353). Le droit de posséder attend V4-293 et la suite ; revendre une maison, V4-292.
- Une personne d'ailleurs ne trouve qu'une chambre là où les murs sont aux siens, à la commune ou au trône (choix maison).
