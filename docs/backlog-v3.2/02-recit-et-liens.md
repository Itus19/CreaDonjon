# V3.2 — Le récit : sa personne, ses liens

*Partie du backlog V3.2. L'index et la feuille de route : [`docs/BACKLOG_V3.2.md`](../BACKLOG_V3.2.md).*

---

### ☑ V3.2-5 — Le récit s'adresse au joueur : tu, ou vous · `S` · **avec modèle IA** — **livré le 26 novembre 2026**

**Constaté le 18 novembre** : « Itus Flo se dirige résolument vers le comptoir », « Thora ouvre la porte ». Le modèle raconte le personnage **à la troisième personne**, comme un roman lu par-dessus l'épaule. L'auteur veut qu'on s'adresse à lui : « tu pousses la porte », ou « vous poussez la porte » — **au choix, dans les réglages de la partie**.

**Où ça se joue.** La consigne système de `src/server/ai/soloNarration.ts` dit aujourd'hui « raconter ce tour en deux à quatre phrases » sans fixer la personne ; le modèle choisit la troisième par habitude de corpus. Il faut l'imposer, et la rappeler dans le contexte du tour (`buildSoloTurnContext`), parce qu'un modèle local oublie vite une consigne lointaine.

**Un réglage de la partie**, pas une constante : `campaigns.table_settings` porte déjà des réglages de campagne (une colonne `jsonb`, aucune migration). Trois valeurs : `tu` (défaut), `vous`, `il` (le récit d'aujourd'hui, pour qui l'aime). Le réglage voyage jusqu'à la consigne, et nulle part ailleurs : le moteur n'en sait rien.

**Attention aux PNJ** : seul le personnage du joueur change de personne. Les autres restent à la troisième — « tu pousses la porte, Mabelle lève les yeux ».

**Élargi le 26 novembre 2026** (fil « Faire avancer l'intrigue en narration solo ») : l'auteur a fourni ses textes de style. Le réglage s'appelle désormais « Récit » (`table_settings.recit`, `src/core/campaigns/recit.ts`) et porte quatre champs : la personne (`tu`, `vous`, `il`), le **registre** en texte libre (défaut : le registre « sombre et réaliste, inspiré du Witcher » de l'auteur), les **scènes intimes** (coupées par défaut) et leur **style**, envoyé seulement quand elles sont allumées. Une limite fixe que le réglage ne lève pas : uniquement entre personnages adultes. Les directives d'écriture communes à toute partie (agentivité absolue, rythme variable, humour organique, détail proportionnel à la familiarité, l'inhabituel toujours décrit, jusqu'à 400 mots) entrent dans la consigne fixe (`src/core/ai/narrationPrompt.ts`). Le réglage se fait dans Gestion de campagne (`RecitPanel`). Avec l'amendement de l'ADR 0112, l'IA ne fait plus sauter le temps.

**Reste à faire** : la familiarité n'a pour l'instant que le texte de la consigne ; dire au modèle « première rencontre » ou « déjà rencontré » pour chaque PNJ, puis lire l'« inhabituel » sur la fiche du personnage, viendra dans un ticket à part.

**Critères d'acceptation**
- [x] Le réglage existe dans les paramètres de la partie, et son défaut est « tu ».
- [ ] Trois tours d'affilée gardent la personne choisie (vérifié avec le fournisseur local) : à vérifier par l'auteur.
- [x] Les PNJ restent à la troisième personne (consigne, testée dans `narrationPrompt.test.ts`).
- [x] `ai_usage_log` inchangé ; aucun appel de plus (une lecture de `campaigns.table_settings` en parallèle du contexte).

---

### ☑ V3.2-6 — Les fiches citées par le récit deviennent des liens · `L` · **avec modèle IA** — **conçu le 29 novembre (ADR 0129)**

**Demandé le 18 novembre** : « dans le texte de l'IA, les liens se font automatiquement vers les fiches wiki, à l'image du wiki ». Avec cette réserve, que l'auteur pose lui-même : « si c'est automatique il faudrait vraiment renforcer la méthode de lien pour la rendre la plus efficace possible ».

**C'est le ticket le plus risqué des huit, et la réserve est la bonne question.** Trois manières de lier, trois pièges :

1. **Le modèle pose les liens.** Refusé en l'état : il invente des identifiants, et une référence inventée est exactement ce que la chaîne `ai_proposals` existe pour arrêter (règle absolue 9). S'il devait le faire, ce serait en ne citant **que** des identifiants fournis dans son contexte — ce que le prompt lui impose déjà pour les PNJ — et toute référence hors liste serait retirée du texte avant affichage.
2. **Le serveur lie après coup, par correspondance de noms.** Le plus sûr, et le plus bête : un index des noms et alias connus du monde, appliqué au texte rendu. Pièges réels : les homonymes, les noms courants (« la Halte », « le Fanal »), les déclinaisons et élisions (« du Fanal », « l'Ourse »), et **l'audience** — lier vers une fiche que le joueur n'a pas découverte la lui révèle (règle absolue 5, et c'est précisément ce que `listPlayerVisibleEntityIds` protège ailleurs).
3. **Rien d'automatique** : le fil ne lie que ce que le moteur a réellement posé (les présents de la scène, la cible d'une attaque, l'esquisse ancrée). Moins riche, zéro faux lien.

**Ce que l'ADR doit trancher** : laquelle des trois, ou laquelle en premier ; comment un lien respecte la découverte (jamais de lien vers l'inconnu, jamais d'infobulle qui en dit trop) ; ce qu'on fait d'un nom ambigu (ne pas lier plutôt que mal lier) ; et si le texte stocké garde ses liens ou si la liaison se refait à l'affichage — ce dernier point décide de tout le reste, puisqu'un texte figé avec ses liens vieillit mal quand les fiches changent.

**Avis** : commencer par le 3, qui est gratuit et sans faux positif, et ne passer au 2 qu'avec un index de noms construit depuis les **entités visibles du joueur**, pas depuis le monde entier.

**Critères d'acceptation (de la conception)**
- [x] ADR écrit : méthode retenue, audience, ambiguïté, texte stocké ou lié à l'affichage (`docs/adr/0129-le-recit-lie-les-fiches-connues.md`).
- [x] Tickets prêts découpés et ajoutés à l'index : V3.2-120, ci-dessous.

*Conçu le 29 novembre.* L'option 2, bornée comme l'avis le demandait, plus la part sûre du 3 : correspondance de noms **sur l'onglet Wiki seulement** (les fiches découvertes dans la partie), refaite **à l'affichage** chez le client et jamais stockée ; le nom d'un PNJ qui parle se lie par son identifiant. Garde-fous : nom propre seulement (une majuscule dans le passage), article retiré pour « du Fanal », un passage ambigu reste du texte, une seule mention liée par paragraphe. Aucun changement de prompt : le modèle ne sait rien des liens, d'où « sans modèle IA » pour la mise en œuvre.

---

### ☑ V3.2-120 — Le récit lie les fiches connues · `M` · sans modèle IA — **fait le 29 novembre**

*Modèle conseillé : Opus (noyau et câblage courts, mieux faits d'un trait avec le contexte de l'ADR 0129).*

**Ce qu'il faut faire.**
- `src/core/linker/recit.ts`, pur, tests d'abord : `lierRecit(texte, index)` rend des morceaux (texte nu, ou texte et `slug`). S'appuie sur `detectEntityReferences` ; ajoute la forme sans article d'un nom, écarte un passage sans majuscule, écarte un passage ambigu, ne lie que la première mention d'une fiche par paragraphe.
- `buildWikiColumn` porte les alias de chaque fiche (une requête groupée de plus, à l'ouverture de l'écran).
- La page solo passe l'index (id, nom, alias, slug) à `SoloScreen`, qui le donne au `Fil`. Le fil calcule les liens une fois par texte (`useMemo`) ; un lien est un `Link` sans préchargement, `text-link-entity`.
- Le nom sous la bulle d'un PNJ se lie si son `npcId` est dans l'index.
- Planche du catalogue (section « Fil ») et ligne « Coût » de `docs/QUOTAS.md` si elle change.

**Critères d'acceptation**
- [x] Un nom découvert cité par le récit devient un lien vers sa fiche ; un nom non découvert reste du texte.
- [x] « du Fanal » se lie à « Le Fanal » ; « une halte » ne se lie pas à « La Halte ».
- [x] Deux fiches de même nom : aucun lien. Deux mentions dans un paragraphe : un seul lien.
- [x] Aucune lecture de plus par tour ni par sondage du fil.

*Fait le 29 novembre.* `lierRecit` (`src/core/linker/recit.ts`, 13 tests) ; `buildWikiColumn` porte les alias (lus avec les extraits, même vague) ; la page solo passe l'index à `SoloScreen`, qui le tient stable entre deux sondages ; le `Fil` lie la narration et le nom sous la bulle d'un PNJ connu. Une précision par rapport à l'ADR : un article écrit en minuscule fait encore partie du nom (« à la Halte » lie « la Halte », le détecteur ignore la casse) ; ce qui reste du texte, c'est un passage tout en minuscules (« une halte »). À vérifier en jouant : la justesse des liens sur de vrais récits.
