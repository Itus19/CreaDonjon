# ☐ V4-351 — Les prix, le logis et les récompenses en jeu (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Montrer et faire jouer les prix de la ville, le logis et le plafond des récompenses (`specs/societes.md` §10.5, §10.6).

**Lignes directrices** (Fable, 30 décembre). Les règles sont posées par V4-349 et V4-350 ; ce ticket est surtout de l'écran.
1. Les cartes de prix affichent le prix déjà multiplié (`prixDuService`, V4-349 : la nuitée, le repas, le train de vie, le bain, l'écurie, le passage ; le quartier du lieu vient du plan de la ville) ; la phrase de la ville dit pourquoi quand il s'écarte.
2. Le logis : choisir un toit et un quartier, prix annoncé avant ; l'annonce à la première marche d'un impayé.
3. `bourseDuCommanditaire` : le plafond d'une récompense d'après qui l'offre (règle à faire coder par Opus si elle manque) ; au-delà, une promesse non payée, qui devient une dette envers le personnage.
4. Acheter une maison, là où cela se vend.

Esquisses d'abord (trois propositions), puis l'esquisse recommandée est codée sans attendre. Catalogue de l'interface mis à jour. Aucun montant ne vient d'un modèle.

**Critères d'acceptation**
- [ ] Les deux villes du §10.7 se voient à l'écran avec leurs prix.
- [ ] Une récompense ne dépasse pas la bourse de qui l'offre sans devenir une dette.

**Dépend de.** V4-350.

**Ce qui a été fait** (à remplir à la clôture).
