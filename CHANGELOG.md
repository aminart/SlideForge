# Historique des versions

## [Non publié]

## [0.7.0] — 2026-12-23

### Ajouté

- Sept mises en page pour présenter des données : tableau de bord (2 à 6 indicateurs), courbes comparées, cascade (d'un
  total à l'autre), entonnoir, nuage de points, colonnes empilées et carte de chaleur. L'IA les choisit quand le document
  s'y prête ; dans le studio, elles sont dans le choix de mise en page, rangé en « Des chiffres à comparer » et « Des
  évolutions et des répartitions ». Comme pour les autres graphiques, un chiffre absent du document est retiré et chaque
  chiffre peut recevoir son explication.
- Trois mises en page pour des recommandations en texte : une liste argumentée (action, raison, priorité ou délai), une
  recommandation clé avec ses raisons, et des constats face aux actions proposées. L'IA les utilise quand le document
  recommande quelque chose ; ces slides peuvent porter jusqu'à 60 mots.
- Bouton « Aperçu » du studio : la slide en cours s'ouvre directement en plein écran, telle qu'en présentation, sans
  repasser par les précédentes. Échap ramène au studio, sur la même slide.

### Modifié

- Les notes pour l'oral sont visibles par défaut dans le studio, et leur champ s'agrandit tout seul pour montrer tout le
  texte. Le bouton « Notes » les masque ou les remet pour toutes les slides.

### Corrigé

- Chiffre clé en plein écran et dans la page web exportée : le bord droit du dernier chiffre n'est plus coupé.
- Studio : la barre d'espace fonctionne à nouveau en écrivant dans les slides à trois cartes, avant / après et
  chronologie. L'espace tapée à la fin d'un titre ou d'un texte était effacée aussitôt.

## [0.6.0] — 2026-12-23

### Ajouté

- Explication des chiffres : dans le studio, cliquer sur un chiffre d'un graphique, d'un tableau ou d'une jauge (ou sur
  « Explications », aussi pour le chiffre clé) permet d'écrire pourquoi il vaut cela. En présentation et dans la page web
  exportée, un clic sur ce chiffre, souligné de points, ouvre l'explication à côté.
- Visuels sur n'importe quelle slide (bouton « Ajouter un visuel » du studio) : une image choisie, collée ou déposée, une
  image du document, ou un schéma. À gauche ou à droite, le texte se resserre pour lui faire de la place ; on peut
  aussi le glisser où l'on veut et l'agrandir. Les visuels sont enregistrés avec la présentation et suivent dans la
  présentation, la page web et le PDF ; le mémo montre la première image.

### Modifié

- Cliquer sur une image du document l'ajoute à la slide sans changer sa mise en page. Les grandes photos sont réduites
  à l'ajout pour garder des présentations légères.

## [0.5.0] — 2026-12-22

### Ajouté

- Présentations HTML : une page exportée par SlideForge se rouvre telle quelle dans le studio, sans IA. Une page faite
  ailleurs sert de document source : l'IA refait des slides modifiables avec son texte et ses images intégrées, en
  gardant son découpage. Son design d'origine n'est pas repris.
- Langue des slides (français ou anglais) au choix dans « Nouvelle présentation », indépendante de la langue de
  l'interface et de celle du document. Elle est gardée avec la présentation.
- Pied de page de la présentation (panneau Apparence) : un texte, une image, ou les deux, en bas de chaque slide, dans
  le studio, en présentation et dans les exports page web et PDF. Sans image, le logo du thème reste utilisé.
- Mise en page choisie sur des vignettes, rangées par usage et dessinées dans les couleurs de la présentation, à la
  place de la liste déroulante.

### Modifié

- « Nouveau thème » plus simple : quatre couleurs, deux polices et un logo, avec un aperçu sombre et clair ; le reste est
  sous « Plus de réglages ». Le texte reste lisible quand le fond change, et plus rien ne dépasse des champs.
- « Mes présentations » (l'ancien Historique) devient la page d'accueil, avec un bouton « Créer une nouvelle
  présentation » toujours disponible : la présentation ouverte est enregistrée puis fermée. L'atelier s'appelle
  désormais Studio : c'est le 2ᵉ onglet, accessible quand une présentation est ouverte.

### Corrigé

- Un projet rouvert garde dans la liste sa palette, son thème et ses réglages, et non ceux de l'écran précédent.
- Les miniatures du studio ne centrent plus les titres alignés à gauche.
- Ouvrir une autre présentation juste après une modification ne perd plus cette modification, et une présentation
  générée pendant qu'une autre est ouverte rejoint la liste sans la remplacer.

## [0.4.1] — 2026-12-21

### Corrigé

- Plus d'erreur « Le modèle d'IA a mis trop de temps à répondre » avec un modèle lent ou un long document : la
  réponse de l'IA arrive désormais en flux, et l'attente ne s'arrête que si le modèle reste muet 10 minutes (au lieu
  de 2 minutes au total par étape).

## [0.4.0] — 2026-12-21

### Ajouté

- Quatre nouveaux visuels pour comparer : colonnes (une série, ou deux séries côte à côte comme 2024 / 2025),
  face-à-face de deux chiffres, répartition d'un tout en barre 100 % et tableau comparatif d'options sur plusieurs
  critères (« oui » / « non » affichés en ✓ / ✕). L'IA les choisit quand le document compare des chiffres ou des
  options ; ils se modifient dans l'atelier (panneau « Données ») et s'exportent en HTML, PDF et mémo.

### Corrigé

- Vérification des chiffres plus fine : les petits chiffres avec unité (« 7 % », « 3× ») sont vérifiés, la
  longueur d'une barre doit correspondre au chiffre affiché, les parts d'un camembert sont vérifiées même petites,
  et un arrondi honnête (« 1,23 M€ » pour 1 234 567 €) n'est plus signalé. La jauge dessine le pourcentage affiché,
  et un camembert ou une jauge aux valeurs absentes du document est retiré. L'IA a pour consigne de ne calculer
  aucun chiffre nouveau (total, écart, évolution en %).
- Un graphique ne montre plus de valeur absente du document : après la relecture, chaque valeur introuvable est
  retirée (la slide repasse en texte s'il ne reste pas assez de données) et signalée dans la revue. Les chiffres
  des tableaux, des schémas Mermaid et des dessins SVG sont aussi vérifiés.
- L'atelier n'affiche plus de valeurs d'exemple (42, 68, 95, 75 %…) dans un graphique vide : un emplacement
  « Données à ajouter » les remplace, et changer de mise en page n'invente plus de chiffres.
- Texte qui sortait des blocs ou était coupé sur les slides générées. L'atelier réduit désormais le texte trop
  long comme l'export (il ne faisait que le signaler), et les titres en cours d'édition ne sont plus écrasés à
  quelques lignes. À l'export, un contenu centré qui débordait en haut et en bas est repéré et réduit.
  Le chiffre de la jauge tient dans l'anneau, les libellés des schémas passent à la ligne ou rapetissent au lieu
  d'être tronqués ou de sortir de leurs cases, et le surtitre, les sources et les messages de conclusion ne sont
  plus coupés dans l'atelier.
### Ajouté

- Choix du modèle d'IA dans Préparer : la liste propose tous les modèles des connexions de Studio Dock (en ligne ou
  sur cet ordinateur). Le choix est gardé pour les prochaines présentations (`reglages.json`) et sert aussi à
  reformuler une slide ; « Celui de Studio Dock » revient au modèle attribué à l'app. Nouveau point d'accès
  `PUT /api/ia/modele` ; `/api/ia` liste les modèles disponibles, jamais la clé.

## [0.3.0] — 2026-12-21

### Modifié

- « Combien de temps ? » propose 15 min, 30 min, 45 min, 1 h ou « Autre » (durée libre de 1 à 180 minutes).
  Le nombre de slides visé suit la durée (jusqu'à 25 slides) et la consigne de rythme envoyée à l'IA aussi.
  Le choix 5 min disparaît (« Autre » le remplace).

### Ajouté

- Champ « Consigne supplémentaire » dans Préparer : l'IA la suit pour construire les slides (plan, slides et
  relecture), sans rien inventer. Gardée dans l'historique et dans les projets enregistrés (`extra_instructions`).
### Corrigé

- L'exe n'importait plus aucun document (Word, PowerPoint, PDF, Excel, Markdown) : « model dir not found at … ».
  Le modèle de Magika, dont MarkItDown se sert pour reconnaître le type de fichier, est maintenant embarqué.
- Les fichiers Markdown sont lus tels quels, sans passer par MarkItDown ; les fichiers `.txt` et `.markdown`
  sont aussi acceptés.

## [0.2.0] — 2026-12-20

### Ajouté

- Pendant la génération, l'écran montre l'étape en cours (l'histoire, les slides, la relecture) et la barre avance
  selon l'étape réelle. Nouveau point d'accès `/api/storyboard/stream` (NDJSON), `/api/storyboard` reste inchangé.
- Vérification des sources sans chiffres : chaque slide garde le passage du document qui la justifie
  (`source_excerpt`, affiché dans l'Atelier). Nouvelles alertes : passage introuvable, citation ou auteur absent du
  document, nom propre (personne, entreprise, lieu) absent du document. L'IA a la consigne de ne rien en inventer et
  la relecture les corrige en priorité.
- Aperçu animé dans le panneau Apparence : la slide précédente puis la slide active, rejouées comme en présentation
  (transition, points un par un, chiffres) à chaque changement de palette, de thème ou de transition.
- Écran : choix « Sombre et clair » dans « Plus d'options » (par chapitres, ou surtout sombre / surtout clair) ;
  dans l'Atelier, les points à vérifier de chaque slide (avec « C'est vérifié »), le message central et l'action
  attendue ; un message indique combien de slides la relecture automatique a corrigées. La reformulation envoie le
  document pour revérifier les chiffres.
- Storyboard en trois passes : l'IA écrit d'abord l'histoire (message central, action attendue, un titre-affirmation
  par slide), puis les slides, puis les relit comme un directeur artistique et corrige ce qui doit l'être.
- Alertes par slide (`alerts`) : chiffre introuvable dans le document, slide trop chargée, titre trop long, layout
  incomplet. Aussi recalculées après une reformulation si le document est envoyé (`source_markdown`).
- Le deck exporté réduit tout seul le texte trop long (titres d'abord, puis texte courant) pour qu'il tienne dans
  la slide, au lieu de le couper.
- Polices intégrées au deck (Inter, Roboto Mono, Source Serif 4, Space Grotesk ; licence OFL) : même rendu sur
  tous les ordinateurs, même hors ligne. Titres en Source Serif 4 pour le style Éditorial, en Space Grotesk pour
  Cyber.

### Sécurité

- Les schémas SVG libres (écrits par l'IA ou collés à la main) sont assainis par liste blanche : analyse XML côté
  serveur, DOMPurify dans l'interface. Les liens, scripts et ressources externes ne passent plus, même masqués par
  des entités (ex. `javascript&#58;`), ce que le filtrage par expressions régulières laissait passer.

### Corrigé

- Plus d'emplacement « Visuel suggéré » dans le deck : sans image ni schéma, la slide « texte + visuel » devient une
  slide de texte, la slide plein écran prend un fond aux couleurs du thème, et le schéma sur mesure absent laisse
  place aux points clés. L'IA privilégie les visuels qu'elle produit elle-même (schémas, graphiques).
- Deck exporté : dans une fenêtre de moins de 1280 px de large, la slide s'écrasait en bande étroite au lieu
  d'être mise à l'échelle.
- Plus aucune valeur d'exemple dans un deck : un graphique sans données passe à un layout textuel, et le rendu
  affiche « Données à ajouter » au lieu de barres, courbe, jauge ou « 100 % » inventés.
- L'exe garde l'historique et les thèmes personnalisés d'une session à l'autre : ils sont enregistrés dans le
  dossier de l'utilisateur (Windows : `%APPDATA%\SlideForge` ; Mac : `~/Library/Application Support/SlideForge`)
  au lieu du dossier temporaire de l'exe, effacé à sa fermeture.

### Modifié

- Code : `App.tsx` (plus de 4 000 lignes) découpé en modules : `atelier/useAtelier` (état et actions), un fichier par
  écran (Préparer, Atelier), les éditeurs, les thèmes, l'historique, l'à-propos. L'interface ne change pas.
- README propre à SlideForge (ce que fait l'app, développement, organisation du code, publication) au lieu de
  celui du modèle d'app.
- Rythme sombre / clair par actes (situation, tension, résolution, conclusion) au lieu d'une alternance forcée à
  chaque slide ; une série de plus de 3 slides du même thème est cassée ; annexes Q&A en clair.
- `/api/storyboard` accepte `theme_mode` : `auto` (par actes), ou `dark` / `light` pour un thème dominant, l'autre
  thème étant réservé aux slides fortes (chiffre clé, citation, jauge, conclusion).
- Le style « Charte Entreprise » s'appelle désormais « Sobre » (« Minimal » en anglais).
- Icône définitive de SlideForge (teinte « encre ») : une slide et une étincelle ambre, dans le style de la suite.
  Remplace l'icône provisoire du modèle (`.svg`, `.ico`, `.icns`, favicon et en-tête).
- `studiodock_ia` n'est plus copié dans l'app : il vient du paquet partagé `studiodock-contrat` (Studio Dock).
  Workflow « Mises à jour de la suite » : chaque jour, PR automatique si Night Navy ou ce contrat ont une nouvelle
  version (tests passés, sans changement de version).
- Interface simplifiée : deux écrans au lieu de trois étapes. « Préparer » ne garde que le document, le public
  et la durée (le reste passe dans « Plus d'options ») ; l'« Atelier » montre les miniatures, la slide en grand et
  ses seuls réglages. Exporter devient un menu, les thèmes vont dans un panneau « Apparence », « Présenter » ouvre
  la présentation en plein écran, et les modifications s'enregistrent seules dans l'historique.
### Ajouté

- Workflows GitHub : tests à chaque push, fabrication de l'exe, et release automatique à la fusion d'une PR qui
  change de version (`scripts/bump_version.py`).

## [0.1.0]

- Première version, créée depuis le modèle d'app de la suite Studio Dock.
