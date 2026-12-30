# ☐ V4-307 — Les déductions sensibles : la pénombre vient de la bougie, le brouhaha de la foule · `M` · sans modèle IA · Modèle conseillé : Opus (tables : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §5 · ADR 0198.

**Objectif.** Le texte de scène n'a le droit à aucun détail d'ambiance, par peur d'inventer. Une fois le ticket fait, la plume **déduit** ce qu'on voit, entend et sent de ce que le moteur sait déjà : nuit et une flamme donnent « pénombre », « lueur », « ombres » ; pluie sous un toit donne un tambourinement ; une salle pleine, un brouhaha ; un étal de poisson, son odeur.

**À faire.**
- `src/core/plume/sensible.ts`, pur, tests d'abord : des règles « état du jeu, donc champ lexical », lues sur la lumière (`Lighting`, sources de lumière portées et posées), la météo perçue, le nombre de présents, la sorte de lieu et de pièce, le biome, la saison, l'heure, les denrées de l'étal, les blessures.
- Chaque déduction porte sa cause : la plume peut la montrer (survol ou mode de vérification), et un test refuse une déduction sans cause.
- Les champs lexicaux (`src/i18n/plume/champsFr.ts`) : noms, adjectifs, verbes et images par champ et par sens (vue, ouïe, odorat, toucher), rangés par registre. Écrits pendant le développement, relus à la main. JeuxDeMots et le thésaurus de Grammalecte peuvent servir de lecture ; aucune de leurs données n'est copiée (spec §15).
- Les champs se branchent dans les tournures par symbole (« {lumiere.nom} », « {foule.bruit} »), V4-304.
- Au plus une ou deux touches sensibles par texte, et pas la même que la fois d'avant (V4-311).

- **Le corps du personnage** (audit, §5.4) : fatigue et épuisement, faim et soif, froid et chaleur, blessure, ivresse, peur, quand le moteur les porte. Une touche du corps compte parmi les deux touches du texte.

**Sous-tâches Haiku** : compter les entrées par champ et par sens.

**Critères d'acceptation**
- [ ] De nuit à la bougie, le texte peut dire « pénombre » ; en plein jour ou dans le noir complet, jamais (test).
- [ ] Aucun détail sensible ne sort sans cause dans l'état du jeu (test sur mille tours tirés).
- [ ] Vingt champs au moins, chacun avec dix entrées au moins.

**Dépend de.** V4-302, V4-304.
