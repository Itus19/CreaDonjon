# ADR 0218 — L'objet assemblé : une recette sur la ligne du sac, une rareté calculée

**État** : acceptée (V4-400 ; l'auteur a validé la conception et répondu aux décisions le 31 décembre 2026, `specs/butin-procedural.md` §16). **Spec** : `specs/butin-procedural.md`.

**Contexte.** L'auteur veut un butin procédural et émergent, riche comme celui de Diablo ou de Path of Exile, pour le solo et pour ses règles sans classes. Aujourd'hui un objet magique est une fiche du ruleset posée sur une base (`magic`, ADR 0157) : 262 fiches, toujours les mêmes. Les nombres de ces jeux gonflent sans fin, ce qu'un d20 ne supporte pas.

**Options.** (A) Des tables d'affixes à la Diablo, un niveau d'objet calé sur le monstre : simple, mais sans lien avec le monde simulé, et des nombres qui montent. (B) Une fiche de ruleset créée pour chaque objet tiré : rien à changer au moteur, mais des milliers de fiches jetables. (C) Une recette gardée sur la ligne du sac (base, matière, facture, propriétés d'un fonds fermé, provenance, graine), lue par une fonction qui rend les mêmes effets qu'une fiche.

**Décision.** C. La ligne d'inventaire gagne `made`, qui exclut `magic`. La rareté n'est jamais gardée : c'est la somme des poids des propriétés, sur l'échelle des raretés existantes. La capacité (matière + facture) borne ce qu'un objet porte. Le niveau de l'objet est celui de qui l'a fait, tiré de la provenance, jamais celui du personnage. Le tirage du butin et l'atelier appellent les mêmes fonctions. Un réglage du monde (`butin`, avec ceux de V4-277) choisit entre les objets du Manuel et les objets assemblés.

**Conséquences.** Aucune migration : `made` est du JSON de bloc. Les lectures d'arme et d'armure par `ref` ne changent pas. Le marché, l'identification et la fabrication lisent une rareté calculée au lieu d'une rareté écrite. Le fonds de propriétés devient une donnée à tenir et à calibrer (banc contre le SRD). L'enchantement par le sort permanent attend les règles sans classes ; d'ici là, le fonds porte l'intention et l'élément comme étiquettes.
