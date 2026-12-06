# ☑ V3.2-137 — Le récit tient compte de l'intimité du personnage · `S` · sans modèle IA pour coder, avec pour vérifier

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus** (contexte du narrateur). Idée de l'auteur (5 décembre) : la nudité vue (`nudity_seen`, surprise ↔ habitude) oriente le récit ; une personne habituée décrit sans s'arrêter, une personne surprise se trouble. De même pour la pudeur et la nudité personnelle.

- Le narrateur reçoit, pour le personnage joué, une ligne de consigne tirée des bandes nommées de la facette `intimacy` (jamais les nombres), seulement si le réglage « Récit » permet le contenu concerné.
- Pour les PNJ présents, la même chose dans les secrets du MJ (ADR 0117), comme l'orientation.

**Critères d'acceptation**
- [x] La consigne apparaît dans le contexte du tour quand la facette est remplie, et pas autrement (test de `turnContext`).
- [ ] Vérifié à l'usage avec le modèle local (dans « À vérifier par l'auteur »).

**Ce qui a été fait** (6 décembre 2026).
- `intimacyNarration` (`src/core/psyche/intimacyNarration.ts`, testé) : une ligne de penchants nommés, dans un ordre fixe (nudité des autres, sa propre nudité, pudeur ou liberté, engagement ou légèreté), avec une intensité (« légère », « nette », « très forte ») et ce que chaque penchant change au récit. La bande neutre ne dit rien ; aucun nombre ne sort.
- Personnage joué : `resolvePlayer` lit son bloc `personality` dans la lecture déjà faite ; la ligne « Intimité : … » entre dans la balise `personnage-joue`, et la consigne `PC_INTIMACY_INSTRUCTION` (teinter son ressenti, jamais lui prêter un acte) hors balise (`src/core/ai/turnContext.ts`, testé).
- PNJ présents : la même ligne rejoint leurs secrets du MJ, après l'orientation (ADR 0117).
- Garde-fous : scènes intimes permises par le réglage « Récit » et âge adulte établi. Le réglage n'est lu qu'une fois par tour, et seulement si une facette dit quelque chose.
- Écart corrigé au passage : l'âge des garde-fous ne lisait que l'ancien champ `age` ; une fiche née au calendrier (V3.1-48) n'était jamais adulte, donc ni sexualité, ni orientation n'atteignaient le modèle. `ageFromCharacter` (`src/core/genealogy/lifeDates.ts`, testé) prend aussi la naissance, à la date du jour du monde (lue avec la météo, sans lecture de plus).
- Reste : la vérification avec le modèle local.
