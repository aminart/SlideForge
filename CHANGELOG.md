# Historique des versions

## [Non publié]

### Ajouté

- Storyboard en trois passes : l'IA écrit d'abord l'histoire (message central, action attendue, un titre-affirmation
  par slide), puis les slides, puis les relit comme un directeur artistique et corrige ce qui doit l'être.
- Alertes par slide (`alerts`) : chiffre introuvable dans le document, slide trop chargée, titre trop long, layout
  incomplet. Aussi recalculées après une reformulation si le document est envoyé (`source_markdown`).

### Corrigé

- Plus aucune valeur d'exemple dans un deck : un graphique sans données passe à un layout textuel, et le rendu
  affiche « Données à ajouter » au lieu de barres, courbe, jauge ou « 100 % » inventés.
- L'exe garde l'historique et les thèmes personnalisés d'une session à l'autre : ils sont enregistrés dans le
  dossier de l'utilisateur (Windows : `%APPDATA%\SlideForge` ; Mac : `~/Library/Application Support/SlideForge`)
  au lieu du dossier temporaire de l'exe, effacé à sa fermeture.

### Modifié

- `studiodock_ia` n'est plus copié dans l'app : il vient du paquet partagé `studiodock-contrat` (Studio Dock).
  Workflow « Mises à jour de la suite » : chaque jour, PR automatique si Night Navy ou ce contrat ont une nouvelle
  version (tests passés, sans changement de version).
### Ajouté

- Workflows GitHub : tests à chaque push, fabrication de l'exe, et release automatique à la fusion d'une PR qui
  change de version (`scripts/bump_version.py`).

## [0.1.0]

- Première version, créée depuis le modèle d'app de la suite Studio Dock.
