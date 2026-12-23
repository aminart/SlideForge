import React from "react";
import {
  MIME_SLIDE_DND,
  genererUid,
  attacherUids,
  nettoyerSlidesPourApi,
  lireCouleurPrimaireNightNavy,
  AUDIENCES,
  dureeValide,
  slidesPourDuree,
  STYLES_DECK,
  TRANSITIONS_DECK,
  creerThemeParDefaut,
  MODELES_SVG_CUSTOM,
  estimerSecondesSlide,
  slugifier,
  telechargerFichier,
  imprimerHtmlEnPdf,
  extraireStatAutomatique,
  projetDepuisPageHtml,
  SLIDES_MAX,
  SLIDES_MIN,
} from "../outils";
import {
  SlideCanvas,
  type CustomTheme,
  type DeckStyle,
  type DeckTransition,
  type Slide,
  type SlideLayout,
  type SlideTheme,
} from "../SlideCanvas";
import {
  type Page,
  type AudiencePreset,
  type DurationMinutes,
  type SlideUI,
  type StoryboardUI,
  type ThemeMode,
  type EtatIA,
  type ChoixModeleIA,
  type ImageExtrait,
  type ExtractionInfo,
  type ProjetSlideForge,
  type HistorySummary,
  type HistoryEntry,
  type ModeOuverture,
} from "../types";
import { type ModeChargement, type EtapeGeneration, lireGenerationEnDirect } from "../BarreChargement";
import { DICT, type Lang, useLang } from "../i18n";
import { VISUELS_MAX, lireImage, nouveauVisuel, visuelsValides, type Visuel } from "../Visuels";

export interface AtelierProps {
  ia: EtatIA | null;
  onChoisirModele: (choix: ChoixModeleIA) => Promise<void>;
  page: Page;
  naviguer: (page: Page, options?: { remplacer?: boolean }) => void;
  historiqueActifId: string | null;
  onHistoriqueActifChange: (id: string | null) => void;
  onHistoriqueModifie: () => void;
}

export function useAtelier(props: AtelierProps) {
  const { ia, onChoisirModele, page, naviguer, historiqueActifId, onHistoriqueActifChange, onHistoriqueModifie } = props;
  const { lang, t } = useLang();
  const pageRef = React.useRef(page);
  pageRef.current = page;
  // Change à chaque présentation ouverte ou fermée : une réponse arrivée trop tard ne touche pas la suivante
  const sessionRef = React.useRef(0);

  // Étape 1 : document, ciblage audience & durée
  const [markdown, setMarkdown] = React.useState("");
  const [extractionInfo, setExtractionInfo] = React.useState<ExtractionInfo | null>(null);
  const [galerieImages, setGalerieImages] = React.useState<ImageExtrait[]>([]);
  const [visuelActif, setVisuelActif] = React.useState<string | null>(null);
  const [visuelsOuverts, setVisuelsOuverts] = React.useState(false);
  const [texteSourceVisible, setTexteSourceVisible] = React.useState(false);
  const [optionsOuvertes, setOptionsOuvertes] = React.useState(false);
  const [titreSouhaite, setTitreSouhaite] = React.useState("");
  const [audiencePreset, setAudiencePreset] = React.useState<AudiencePreset>("direction");
  const [publicCible, setPublicCible] = React.useState("");
  const [consigneSupplementaire, setConsigneSupplementaire] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState<DurationMinutes>(15);
  // Langue des slides ; tant qu'on ne la choisit pas, celle de l'interface
  const [langueChoisie, setLangueChoisie] = React.useState<Lang | null>(null);
  const langueSlides = langueChoisie ?? lang;
  const [includeAppendix, setIncludeAppendix] = React.useState<boolean>(true);
  const [themeMode, setThemeMode] = React.useState<ThemeMode>("auto");
  const [nbSlides, setNbSlides] = React.useState(11);
  const [glisserDocument, setGlisserDocument] = React.useState(false);

  // Étape 2 : Vue d'ensemble HTML, historique Undo/Redo, panneaux indexés par _uid stable
  const [storyboard, setStoryboard] = React.useState<StoryboardUI | null>(null);
  const [pileUndo, setPileUndo] = React.useState<StoryboardUI[]>([]);
  const [pileRedo, setPileRedo] = React.useState<StoryboardUI[]>([]);
  const [modifieNonSauve, setModifieNonSauve] = React.useState(false);
  const [htmlObsolete, setHtmlObsolete] = React.useState(false);

  const [deckStyle, setDeckStyle] = React.useState<DeckStyle>("midnight");
  const [customAccent, setCustomAccent] = React.useState<string>(() => lireCouleurPrimaireNightNavy());
  const [deckTransition, setDeckTransition] = React.useState<DeckTransition>("morph");
  const [progressiveReveal, setProgressiveReveal] = React.useState<boolean>(true);
  // Pied de page de la présentation, sur toutes les slides et quel que soit le thème
  const [footerText, setFooterText] = React.useState("");
  const [footerImage, setFooterImage] = React.useState<string | null>(null);
  const modifierPiedDePage = (patch: { texte?: string; image?: string | null }) => {
    if (patch.texte !== undefined) setFooterText(patch.texte);
    if (patch.image !== undefined) setFooterImage(patch.image);
    setHtmlObsolete(true);
  };
  const [slideActiveUid, setSlideActiveUid] = React.useState<string | null>(null);

  // Thèmes personnalisés locaux (GET / POST / DELETE /api/themes)
  const [customThemes, setCustomThemes] = React.useState<CustomTheme[]>([]);
  const [selectedCustomThemeId, setSelectedCustomThemeId] = React.useState<string | null>(null);
  const [editeurThemeOuvert, setEditeurThemeOuvert] = React.useState(false);
  const [themeBrouillon, setThemeBrouillon] = React.useState<CustomTheme | null>(null);
  const [sauvegardeThemeEnCours, setSauvegardeThemeEnCours] = React.useState(false);
  const [suppressionThemeId, setSuppressionThemeId] = React.useState<string | null>(null);

  const themePersonnaliseActif = React.useMemo<CustomTheme | null>(() => {
    if (editeurThemeOuvert && themeBrouillon) return themeBrouillon;
    if (!selectedCustomThemeId) return null;
    return customThemes.find((t) => t.id === selectedCustomThemeId) ?? null;
  }, [editeurThemeOuvert, themeBrouillon, selectedCustomThemeId, customThemes]);

  const chargerThemesPersonnalises = React.useCallback(async () => {
    try {
      const rep = await fetch("/api/themes");
      if (!rep.ok) return;
      const liste = await rep.json();
      if (Array.isArray(liste)) setCustomThemes(liste);
    } catch {
      // Silencieux au montage si le serveur redémarre
    }
  }, []);

  React.useEffect(() => {
    void chargerThemesPersonnalises();
  }, [chargerThemesPersonnalises]);

  const ouvrirNouveauTheme = () => {
    setThemeBrouillon({ ...creerThemeParDefaut(), name: t.themes.defaultThemeName });
    setEditeurThemeOuvert(true);
    setHtmlObsolete(true);
  };

  const ouvrirEditionTheme = (theme: CustomTheme) => {
    setSelectedCustomThemeId(theme.id);
    setThemeBrouillon({ ...theme });
    setEditeurThemeOuvert(true);
    setHtmlObsolete(true);
  };

  const selectionnerThemePersonnalise = (theme: CustomTheme) => {
    setSelectedCustomThemeId(theme.id);
    setEditeurThemeOuvert(false);
    setThemeBrouillon(null);
    setHtmlObsolete(true);
  };

  const selectionnerStyleIntegree = (style: DeckStyle) => {
    setDeckStyle(style);
    setSelectedCustomThemeId(null);
    setEditeurThemeOuvert(false);
    setThemeBrouillon(null);
    setHtmlObsolete(true);
  };

  const sauvegarderThemeBrouillon = async () => {
    if (!themeBrouillon) return;
    if (!themeBrouillon.name.trim()) {
      setErreur(t.themes.errNameRequired);
      return;
    }
    setErreur(null);
    setSauvegardeThemeEnCours(true);
    try {
      const rep = await fetch("/api/themes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(themeBrouillon),
      });
      const donnees = await rep.json();
      if (!rep.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Error saving theme.");
      }
      const enregistre = donnees as CustomTheme;
      setCustomThemes((prev) => {
        const existe = prev.some((item) => item.id === enregistre.id);
        return existe ? prev.map((item) => (item.id === enregistre.id ? enregistre : item)) : [...prev, enregistre];
      });
      setSelectedCustomThemeId(enregistre.id);
      setThemeBrouillon(enregistre);
      setEditeurThemeOuvert(false);
      setHtmlObsolete(true);
      setToastInfo({ message: t.themes.toastSaved(enregistre.name) });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Error saving theme.");
    } finally {
      setSauvegardeThemeEnCours(false);
    }
  };

  const supprimerThemePersonnalise = async (theme: CustomTheme) => {
    if (!window.confirm(t.themes.confirmDelete(theme.name))) return;
    setErreur(null);
    setSuppressionThemeId(theme.id);
    try {
      const rep = await fetch(`/api/themes/${encodeURIComponent(theme.id)}`, { method: "DELETE" });
      if (!rep.ok) {
        const errJson = await rep.json().catch(() => ({}));
        throw new Error(typeof errJson.detail === "string" ? errJson.detail : "Error deleting theme.");
      }
      setCustomThemes((prev) => prev.filter((item) => item.id !== theme.id));
      if (selectedCustomThemeId === theme.id) {
        setSelectedCustomThemeId(null);
        setHtmlObsolete(true);
      }
      if (themeBrouillon?.id === theme.id) {
        setEditeurThemeOuvert(false);
        setThemeBrouillon(null);
        setHtmlObsolete(true);
      }
      setToastInfo({ message: t.themes.toastDeleted(theme.name) });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Error deleting theme.");
    } finally {
      setSuppressionThemeId(null);
    }
  };

  // Tiroirs & menus de l'Étape 2 (pour désencombrer l'interface)
  const [apparenceOuverte, setApparenceOuverte] = React.useState(false);
  const [menuExportOuvert, setMenuExportOuvert] = React.useState(false);
  const [menuCarteOuvertUid, setMenuCarteOuvertUid] = React.useState<string | null>(null);
  // Notes visibles par défaut ; le bouton « Notes » les masque pour toutes les slides à la fois
  const [notesVisibles, setNotesVisibles] = React.useState(true);

  // États par slide indexés par _uid (ne se décalent jamais lors d'un réordonnancement)
  const [diagrammeOuvert, setDiagrammeOuvert] = React.useState<Record<string, boolean>>({});
  const [donneesOuvertes, setDonneesOuvertes] = React.useState<Record<string, boolean>>({});
  const [customSvgOuvert, setCustomSvgOuvert] = React.useState<Record<string, boolean>>({});
  const [debordements, setDebordements] = React.useState<Record<string, boolean>>({});

  // Drag & drop réorganisation de slides
  const [slideGlisseeUid, setSlideGlisseeUid] = React.useState<string | null>(null);
  const [slideCibleDropUid, setSlideCibleDropUid] = React.useState<string | null>(null);

  // Reformulation ciblée d'une seule slide
  const [reformulationOuverteUid, setReformulationOuverteUid] = React.useState<string | null>(null);
  const [consigneReformulation, setConsigneReformulation] = React.useState("");
  const [reformulationEnCoursUid, setReformulationEnCoursUid] = React.useState<string | null>(null);

  // Présentation plein écran (HTML autonome rendu par le serveur)
  const [htmlDeck, setHtmlDeck] = React.useState<string>("");
  const [presentationOuverte, setPresentationOuverte] = React.useState(false);
  // Aperçu d'une slide : la même présentation, ouverte directement sur cette slide (numéro dans le rendu, dès 1)
  const [apercuSlide, setApercuSlide] = React.useState<number | null>(null);
  const pleinEcranDemandeRef = React.useRef(false);

  // États réseau, annulation (AbortController) & feedback/Undo toast
  const [extractionEnCours, setExtractionEnCours] = React.useState(false);
  const [storyboardEnCours, setStoryboardEnCours] = React.useState(false);
  const [etapeGeneration, setEtapeGeneration] = React.useState<EtapeGeneration | null>(null);
  const [renduEnCours, setRenduEnCours] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [toastInfo, setToastInfo] = React.useState<{ message: string; peutAnnuler?: boolean } | null>(null);

  const inputDocumentRef = React.useRef<HTMLInputElement | null>(null);
  const inputProjetRef = React.useRef<HTMLInputElement | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  // Alerte beforeunload si modifications non sauvegardées
  React.useEffect(() => {
    if (!modifieNonSauve) return;
    const prevenir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", prevenir);
    return () => window.removeEventListener("beforeunload", prevenir);
  }, [modifieNonSauve]);

  // Ferme les menus déroulants au clic extérieur ou Échap
  React.useEffect(() => {
    if (!menuExportOuvert && !menuCarteOuvertUid) return;
    const fermer = () => {
      setMenuExportOuvert(false);
      setMenuCarteOuvertUid(null);
    };
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
    };
    window.addEventListener("click", fermer);
    window.addEventListener("keydown", surTouche);
    return () => {
      window.removeEventListener("click", fermer);
      window.removeEventListener("keydown", surTouche);
    };
  }, [menuExportOuvert, menuCarteOuvertUid]);

  // Commit d'une mutation storyboard avec historique Undo/Redo (15 niveaux)
  const appliquerMutation = React.useCallback(
    (producteur: (courant: StoryboardUI) => StoryboardUI, avecHistorique = true) => {
      setStoryboard((courant) => {
        if (!courant) return courant;
        const suivant = producteur(courant);
        if (suivant === courant) return courant;
        if (avecHistorique) {
          setPileUndo((pile) => [...pile.slice(-14), courant]);
          setPileRedo([]);
        }
        return suivant;
      });
      setModifieNonSauve(true);
      setHtmlObsolete(true);
    },
    [],
  );

  const annulerAction = React.useCallback(() => {
    setPileUndo((pile) => {
      if (pile.length === 0) return pile;
      const precedent = pile[pile.length - 1];
      setStoryboard((actuel) => {
        if (actuel) setPileRedo((redo) => [...redo.slice(-14), actuel]);
        return precedent;
      });
      setHtmlObsolete(true);
      setToastInfo({ message: t.messages.undone });
      return pile.slice(0, -1);
    });
  }, [t]);

  const retablirAction = React.useCallback(() => {
    setPileRedo((pile) => {
      if (pile.length === 0) return pile;
      const suivant = pile[pile.length - 1];
      setStoryboard((actuel) => {
        if (actuel) setPileUndo((undo) => [...undo.slice(-14), actuel]);
        return suivant;
      });
      setHtmlObsolete(true);
      setToastInfo({ message: t.messages.redone });
      return pile.slice(0, -1);
    });
  }, [t]);

  // Raccourcis clavier Cmd/Ctrl+Z et Cmd/Ctrl+Shift+Z hors champs texte
  React.useEffect(() => {
    if (page !== "studio") return;
    const surClavier = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) retablirAction();
        else annulerAction();
      }
    };
    window.addEventListener("keydown", surClavier);
    return () => window.removeEventListener("keydown", surClavier);
  }, [page, annulerAction, retablirAction]);

  const annulerRequeteEnCours = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const choisirDuree = (duree: DurationMinutes) => {
    if (!dureeValide(duree)) return;
    setDurationMinutes(duree);
    setNbSlides(slidesPourDuree(duree));
  };

  const extraireFichier = async (fichier: File) => {
    setErreur(null);
    setToastInfo(null);
    setExtractionEnCours(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const formData = new FormData();
      formData.append("file", fichier);
      const reponse = await fetch("/api/extract", { method: "POST", body: formData, signal: controller.signal });
      const donnees = await reponse.json();
      if (!reponse.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Impossible d'extraire ce document.");
      }
      const images: ImageExtrait[] = Array.isArray(donnees.images) ? donnees.images : [];
      setMarkdown(donnees.markdown);
      setGalerieImages(images);
      setVisuelsOuverts(false);
      setExtractionInfo({
        filename: donnees.filename,
        words: donnees.words,
        characters: donnees.characters,
        imagesCount: images.length,
      });
      if (donnees.source_slides >= 2) {
        // Une présentation existante : on propose de garder son découpage, la consigne reste modifiable
        setNbSlides(Math.max(SLIDES_MIN, Math.min(SLIDES_MAX, donnees.source_slides)));
        setConsigneSupplementaire((c) => c.trim() || t.messages.keepSourceSlides(donnees.source_slides));
      }
      if (!titreSouhaite) {
        const nomSansExt = String(donnees.filename).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
        setTitreSouhaite(nomSansExt);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setToastInfo({ message: t.messages.extractCancelled });
      } else {
        setErreur(err instanceof Error ? err.message : "Document extraction failed.");
      }
    } finally {
      abortRef.current = null;
      setExtractionEnCours(false);
    }
  };

  const genererSlides = async () => {
    if (!markdown.trim()) return;
    setErreur(null);
    setToastInfo(null);
    setStoryboardEnCours(true);
    const session = sessionRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setEtapeGeneration(null);
      const reponse = await fetch("/api/storyboard/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          markdown,
          title: titreSouhaite.trim() || null,
          audience_preset: audiencePreset,
          audience: publicCible.trim() || null,
          duration_minutes: durationMinutes,
          slide_count: nbSlides,
          extra_instructions: consigneSupplementaire.trim(),
          include_appendix: includeAppendix,
          theme_mode: themeMode,
          language: langueSlides,
        }),
      });
      const donnees = await lireGenerationEnDirect(reponse, setEtapeGeneration);
      const board: StoryboardUI = {
        ...attacherUids(donnees),
        key_message: typeof donnees.key_message === "string" ? donnees.key_message : "",
        audience_action: typeof donnees.audience_action === "string" ? donnees.audience_action : "",
      };
      const corrections = Array.isArray(donnees.review) ? donnees.review.length : 0;
      if (sessionRef.current !== session) {
        // Une autre présentation a été ouverte pendant la génération : celle-ci rejoint la liste sans la remplacer
        if (await sauvegarderDansHistorique(board, { forcerNouveau: true, sansOuvrir: true })) {
          setToastInfo({ message: t.messages.generatedInBackground(board.title) });
        } else {
          setErreur(t.messages.errSaveGenerated);
        }
        return;
      }
      sessionRef.current += 1;
      ignorerAutoSauvegardeRef.current = true;
      setStoryboard(board);
      setPileUndo([]);
      setPileRedo([]);
      setSlideActiveUid(board.slides[0]?._uid ?? null);
      setDiagrammeOuvert({});
      setDonneesOuvertes({});
      setCustomSvgOuvert({});
      setDebordements({});
      setReformulationOuverteUid(null);
      setHtmlDeck("");
      setHtmlObsolete(true);
      setModifieNonSauve(true);
      if (pageRef.current === "nouvelle") naviguer("studio", { remplacer: true });
      if (corrections > 0) setToastInfo({ message: t.messages.reviewDone(corrections) });
      void sauvegarderDansHistorique(board, { forcerNouveau: true }).then((ok) => {
        if (ok && !sauvegardeEnAttenteRef.current) setModifieNonSauve(false);
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setToastInfo({ message: t.messages.generateCancelled });
      } else {
        setErreur(err instanceof Error ? err.message : "Could not generate slides.");
      }
    } finally {
      abortRef.current = null;
      setStoryboardEnCours(false);
      setEtapeGeneration(null);
    }
  };

  const reformulerSlide = async (uid: string, instructionLibre?: string) => {
    if (!storyboard) return;
    const index = storyboard.slides.findIndex((s) => s._uid === uid);
    if (index === -1) return;
    const consigne = (instructionLibre ?? consigneReformulation).trim();
    if (!consigne) {
      setErreur(t.messages.rewriteEmpty);
      return;
    }
    setErreur(null);
    setToastInfo(null);
    setReformulationEnCoursUid(uid);
    try {
      const { _uid, ...slidePropre } = storyboard.slides[index];
      void _uid;
      const reponse = await fetch("/api/slide/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slide: slidePropre,
          instruction: consigne,
          deck_title: storyboard.title,
          audience_preset: audiencePreset,
          audience: publicCible.trim() || null,
          duration_minutes: durationMinutes,
          language: langueSlides,
          source_markdown: markdown,
        }),
      });
      const donnees = await reponse.json();
      if (!reponse.ok) {
        throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Could not rewrite slide.");
      }
      modifierSlideParUid(uid, donnees, true);
      setConsigneReformulation("");
      setReformulationOuverteUid(null);
      setToastInfo({ message: t.messages.slideRewritten(index + 1), peutAnnuler: true });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Could not rewrite slide.");
    } finally {
      setReformulationEnCoursUid(null);
    }
  };

  const sauvegarderDansHistorique = React.useCallback(
    async (
      board: StoryboardUI,
      options?: { forcerNouveau?: boolean; sansOuvrir?: boolean; afficherToast?: boolean },
    ) => {
      if (!board || board.slides.length === 0) return false;
      const session = sessionRef.current;
      try {
        const rep = await fetch("/api/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: options?.forcerNouveau ? "" : (historiqueActifId ?? ""),
            title: board.title || t.messages.defaultPresentationTitle,
            subtitle: board.subtitle || "",
            slides: nettoyerSlidesPourApi(board.slides),
            style: deckStyle,
            custom_accent: !themePersonnaliseActif && deckStyle === "corporate" ? customAccent : null,
            custom_theme_id: selectedCustomThemeId,
            custom_theme: themePersonnaliseActif,
            transition: deckTransition,
            footer_text: footerText,
            footer_image: footerImage,
            progressive_reveal: progressiveReveal,
            audience_preset: audiencePreset,
            audience_note: publicCible,
            extra_instructions: consigneSupplementaire,
            duration_minutes: durationMinutes,
            markdown,
            gallery: galerieImages,
            language: langueSlides,
          }),
        });
        if (!rep.ok) return false;
        const resume = (await rep.json()) as HistorySummary;
        if (!options?.sansOuvrir && sessionRef.current === session) onHistoriqueActifChange(resume.id);
        onHistoriqueModifie();
        if (options?.afficherToast) {
          setToastInfo({ message: t.history.savedToHistoryToast });
        }
        return true;
      } catch {
        // Silencieux en arrière-plan pour ne jamais bloquer l'édition
        return false;
      }
    },
    [
      historiqueActifId,
      deckStyle,
      customAccent,
      selectedCustomThemeId,
      themePersonnaliseActif,
      deckTransition,
      progressiveReveal,
      footerText,
      footerImage,
      audiencePreset,
      publicCible,
      consigneSupplementaire,
      durationMinutes,
      markdown,
      galerieImages,
      langueSlides,
      onHistoriqueActifChange,
      onHistoriqueModifie,
      t,
    ],
  );

  const construirePayloadRendu = React.useCallback(
    (board: StoryboardUI, themeForce?: CustomTheme | null) => {
      const slidesApi = nettoyerSlidesPourApi(board.slides);
      const images: Record<string, string> = {};
      slidesApi.forEach((slide, idx) => {
        if (slide.image_data) images[String(idx)] = slide.image_data;
      });
      const themeActif = themeForce !== undefined ? themeForce : themePersonnaliseActif;
      return {
        title: board.title,
        subtitle: board.subtitle,
        slides: slidesApi,
        images,
        style: deckStyle,
        transition: deckTransition,
        progressive_reveal: progressiveReveal,
        footer_text: footerText,
        footer_image: footerImage,
        custom_accent: !themeActif && deckStyle === "corporate" ? customAccent : null,
        custom_theme: themeActif,
        custom_theme_id: !themeActif && selectedCustomThemeId ? selectedCustomThemeId : null,
        duration_minutes: durationMinutes,
        audience_label: DICT[langueSlides].messages.audiencePrefix(DICT[langueSlides].audiences[audiencePreset].label),
        language: langueSlides,
      };
    },
    [
      audiencePreset,
      themePersonnaliseActif,
      deckStyle,
      deckTransition,
      progressiveReveal,
      footerText,
      footerImage,
      customAccent,
      selectedCustomThemeId,
      durationMinutes,
      langueSlides,
      t,
    ],
  );

  const rendreHtml = async (
    board: StoryboardUI | null = storyboard,
    options?: { telechargerDirect?: boolean; exporterPdf?: boolean; presenter?: boolean },
  ) => {
    if (!board || board.slides.length === 0) return;
    setErreur(null);
    setToastInfo(null);
    setRenduEnCours(true);
    const session = sessionRef.current;
    try {
      const reponse = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construirePayloadRendu(board)),
      });
      if (!reponse.ok) {
        let message = "Impossible de générer le fichier HTML.";
        try {
          const errJson = await reponse.json();
          if (typeof errJson.detail === "string") message = errJson.detail;
        } catch {
          // réponse non-JSON
        }
        throw new Error(message);
      }
      const html = await reponse.text();
      if (sessionRef.current === session) {
        setHtmlDeck(html);
        setHtmlObsolete(false);
        void sauvegarderDansHistorique(board);
      }
      if (options?.exporterPdf) {
        imprimerHtmlEnPdf(html);
      } else if (options?.telechargerDirect) {
        telechargerFichier(html, `${slugifier(board.title)}.html`, "text/html;charset=utf-8");
        setToastInfo({ message: t.messages.htmlDownloaded });
      }
    } catch (err) {
      if (options?.presenter) fermerPresentation();
      setErreur(err instanceof Error ? err.message : "Erreur lors du rendu HTML.");
    } finally {
      setRenduEnCours(false);
    }
  };

  const exporterMemoOral = async (board: StoryboardUI | null = storyboard) => {
    if (!board || board.slides.length === 0) return;
    setErreur(null);
    setToastInfo(null);
    setRenduEnCours(true);
    const session = sessionRef.current;
    try {
      const reponse = await fetch("/api/render/memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construirePayloadRendu(board)),
      });
      if (!reponse.ok) throw new Error("Impossible de générer la fiche mémo oral.");
      const htmlMemo = await reponse.text();
      if (sessionRef.current === session) void sauvegarderDansHistorique(board);
      const blob = new Blob([htmlMemo], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const onglet = window.open(url, "_blank", "noopener,noreferrer");
      if (!onglet) {
        telechargerFichier(htmlMemo, `${slugifier(board.title)}-memo-oral.html`, "text/html;charset=utf-8");
        setToastInfo({ message: t.messages.memoDownloaded });
      }
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Erreur lors de l'export du mémo oral.");
    } finally {
      setRenduEnCours(false);
    }
  };

  const sauvegarderProjetJson = () => {
    if (!storyboard) return;
    const projet: ProjetSlideForge = {
      format: 1,
      app: "slideforge",
      saved_at: new Date().toISOString(),
      storyboard: {
        title: storyboard.title,
        subtitle: storyboard.subtitle,
        slides: nettoyerSlidesPourApi(storyboard.slides),
      },
      style: deckStyle,
      custom_accent: customAccent,
      custom_theme_id: selectedCustomThemeId,
      custom_theme: themePersonnaliseActif,
      transition: deckTransition,
      progressive_reveal: progressiveReveal,
      footer_text: footerText,
      footer_image: footerImage,
      language: langueSlides,
      audience_preset: audiencePreset,
      audience_note: publicCible,
      extra_instructions: consigneSupplementaire,
      duration_minutes: durationMinutes,
      markdown,
      gallery: galerieImages,
    };
    telechargerFichier(
      JSON.stringify(projet, null, 2),
      `${slugifier(storyboard.title)}.slideforge.json`,
      "application/json;charset=utf-8",
    );
    setModifieNonSauve(false);
    setToastInfo({ message: t.messages.projectSaved });
    void sauvegarderDansHistorique(storyboard);
  };

  /** Tout fichier choisi ou déposé : un projet ou une page SlideForge se rouvre, le reste sert de document source. */
  const ouvrirFichier = async (fichier: File) => {
    const nom = fichier.name.toLowerCase();
    if (nom.endsWith(".json")) return ouvrirProjet(async () => JSON.parse(await fichier.text()));
    if (/\.html?$/.test(nom)) {
      const projet = projetDepuisPageHtml(await fichier.text());
      if (projet) return ouvrirProjet(async () => projet);
    }
    return extraireFichier(fichier);
  };

  const ouvrirProjet = async (
    lire: () => Promise<Partial<ProjetSlideForge> & { title?: string; subtitle?: string; slides?: Slide[] }>,
  ) => {
    setErreur(null);
    setToastInfo(null);
    try {
      const donnees = await lire();
      const brutBoard =
        donnees.storyboard && Array.isArray(donnees.storyboard.slides)
          ? donnees.storyboard
          : Array.isArray(donnees.slides)
            ? { title: donnees.title || t.messages.defaultPresentationTitle, subtitle: donnees.subtitle || "", slides: donnees.slides }
            : null;

      if (!brutBoard || brutBoard.slides.length === 0) {
        throw new Error(t.messages.invalidProject);
      }

      // Une image distante ne serait ni exportable ni privée : seules les images intégrées sont gardées
      const slides = brutBoard.slides.map((s) => ({
        ...s,
        image_data: s.image_data?.startsWith("data:image/") ? s.image_data : null,
        visuals: visuelsValides(s.visuals),
      }));
      const board = attacherUids({ ...brutBoard, slides });
      sessionRef.current += 1;
      ignorerAutoSauvegardeRef.current = true;
      setStoryboard(board);
      setPileUndo([]);
      setPileRedo([]);
      if (donnees.style && STYLES_DECK.some((s) => s.value === donnees.style)) setDeckStyle(donnees.style);
      if (typeof donnees.custom_accent === "string" && /^#[0-9a-fA-F]{6}$/.test(donnees.custom_accent)) {
        setCustomAccent(donnees.custom_accent);
      }
      if (donnees.custom_theme && typeof donnees.custom_theme === "object" && typeof donnees.custom_theme.name === "string") {
        const ct = donnees.custom_theme;
        setCustomThemes((prev) => (prev.some((t) => t.id === ct.id) ? prev : ct.id ? [...prev, ct] : prev));
        setSelectedCustomThemeId(ct.id || null);
      } else if (typeof donnees.custom_theme_id === "string") {
        setSelectedCustomThemeId(donnees.custom_theme_id);
      } else {
        setSelectedCustomThemeId(null);
      }
      if (donnees.transition && TRANSITIONS_DECK.some((t) => t.value === donnees.transition)) {
        setDeckTransition(donnees.transition);
      }
      setLangueChoisie(donnees.language === "fr" || donnees.language === "en" ? donnees.language : null);
      setFooterText(typeof donnees.footer_text === "string" ? donnees.footer_text : "");
      setFooterImage(donnees.footer_image?.startsWith("data:image/") ? donnees.footer_image : null);
      if (typeof donnees.progressive_reveal === "boolean") setProgressiveReveal(donnees.progressive_reveal);
      if (donnees.audience_preset && AUDIENCES.some((a) => a.value === donnees.audience_preset)) {
        setAudiencePreset(donnees.audience_preset);
      }
      if (typeof donnees.audience_note === "string") setPublicCible(donnees.audience_note);
      if (typeof donnees.extra_instructions === "string") setConsigneSupplementaire(donnees.extra_instructions);
      if (dureeValide(donnees.duration_minutes)) setDurationMinutes(donnees.duration_minutes);
      if (typeof donnees.markdown === "string") setMarkdown(donnees.markdown);
      if (Array.isArray(donnees.gallery)) setGalerieImages(donnees.gallery);

      setSlideActiveUid(board.slides[0]?._uid ?? null);
      setHtmlDeck("");
      setHtmlObsolete(true);
      setModifieNonSauve(false);
      naviguer("studio", { remplacer: true });
      setToastInfo({ message: t.messages.projectOpened(board.title, board.slides.length) });
      enregistrerProjetOuvertRef.current = true;
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.messages.invalidProject);
    }
  };

  const modifierSlideParUid = (uid: string, patch: Partial<Slide>, avecHistorique = false) => {
    appliquerMutation((courant) => {
      const misesAJour = courant.slides.map((s) => (s._uid === uid ? { ...s, ...patch } : s));
      if (patch.is_appendix !== undefined) {
        const principales = misesAJour.filter((s) => !s.is_appendix);
        const annexes = misesAJour.filter((s) => s.is_appendix);
        if (principales.length === 0) {
          setErreur(t.messages.keepOneMain);
          return courant;
        }
        return { ...courant, slides: [...principales, ...annexes] };
      }
      return { ...courant, slides: misesAJour };
    }, avecHistorique);
  };

  const changerLayoutSlide = (uid: string, nouveauLayout: SlideLayout) => {
    if (!storyboard) return;
    const courante = storyboard.slides.find((s) => s._uid === uid);
    if (!courante) return;
    const patch: Partial<Slide> = { layout: nouveauLayout };
    if (nouveauLayout === "big_stat" && !courante.stat) {
      patch.stat = extraireStatAutomatique(courante) || null;
    }
    if ((nouveauLayout === "split_visual" || nouveauLayout === "full_bleed_image") && !courante.image_query) {
      patch.image_query = `Visuel illustrant : ${courante.headline}`;
    }
    if (nouveauLayout === "donut_metric") {
      // Jamais de valeur d'exemple : le pourcentage vient de la slide, sinon l'orateur le saisit.
      if (courante.target_percent == null) {
        const brut = extraireStatAutomatique(courante);
        const num = parseFloat(brut.replace(",", ".").replace(/[^0-9.-]/g, ""));
        if (/%/.test(brut) && Number.isFinite(num)) {
          patch.target_percent = Math.max(0, Math.min(100, Math.abs(num)));
          if (!courante.stat) patch.stat = brut;
        }
      }
      setDonneesOuvertes((prev) => ({ ...prev, [uid]: true }));
    }
    if (
      nouveauLayout === "scale_bars" ||
      nouveauLayout === "sparkline_trend" ||
      nouveauLayout === "column_chart" ||
      nouveauLayout === "versus" ||
      nouveauLayout === "stacked_share" ||
      nouveauLayout === "comparison_table"
    ) {
      // Les données déjà saisies sont gardées ; sinon le graphique attend celles du document.
      if (nouveauLayout === "versus" && courante.chart_data && courante.chart_data.length > 2) {
        patch.chart_data = courante.chart_data.slice(0, 2);
      }
      setDonneesOuvertes((prev) => ({ ...prev, [uid]: true }));
    }
    if (nouveauLayout === "custom_visual") {
      if (!courante.custom_svg) patch.custom_svg = MODELES_SVG_CUSTOM[0].svg;
      setCustomSvgOuvert((prev) => ({ ...prev, [uid]: true }));
    }
    modifierSlideParUid(uid, patch, true);
  };

  const reordonnerParUid = (sourceUid: string, cibleUid: string) => {
    if (sourceUid === cibleUid) return;
    appliquerMutation((courant) => {
      const srcIdx = courant.slides.findIndex((s) => s._uid === sourceUid);
      const dstIdx = courant.slides.findIndex((s) => s._uid === cibleUid);
      if (srcIdx === -1 || dstIdx === -1) return courant;
      // Ne réordonne qu'au sein du même groupe (principales ou annexes) pour garder la cohérence Q&A
      if (Boolean(courant.slides[srcIdx].is_appendix) !== Boolean(courant.slides[dstIdx].is_appendix)) {
        return courant;
      }
      const slides = [...courant.slides];
      const [deplacee] = slides.splice(srcIdx, 1);
      slides.splice(dstIdx, 0, deplacee);
      return { ...courant, slides };
    }, true);
    setSlideActiveUid(sourceUid);
  };

  const deplacerParDelta = (uid: string, delta: -1 | 1) => {
    if (!storyboard) return;
    const idx = storyboard.slides.findIndex((s) => s._uid === uid);
    const cibleIdx = idx + delta;
    if (idx === -1 || cibleIdx < 0 || cibleIdx >= storyboard.slides.length) return;
    if (Boolean(storyboard.slides[idx].is_appendix) !== Boolean(storyboard.slides[cibleIdx].is_appendix)) return;
    reordonnerParUid(uid, storyboard.slides[cibleIdx]._uid);
  };

  const dupliquerSlide = (uid: string) => {
    const nouveauUid = genererUid();
    appliquerMutation((courant) => {
      const idx = courant.slides.findIndex((s) => s._uid === uid);
      if (idx === -1) return courant;
      const copie: SlideUI = {
        ...courant.slides[idx],
        _uid: nouveauUid,
        body_items: [...courant.slides[idx].body_items],
        visuals: courant.slides[idx].visuals?.map((v) => ({ ...v, id: nouveauVisuel({}).id })),
        chart_data: courant.slides[idx].chart_data ? courant.slides[idx].chart_data.map((c) => ({ ...c })) : undefined,
      };
      const slides = [...courant.slides];
      slides.splice(idx + 1, 0, copie);
      return { ...courant, slides };
    }, true);
    setSlideActiveUid(nouveauUid);
  };

  const supprimerSlide = (uid: string) => {
    if (!storyboard || storyboard.slides.length <= 1) return;
    const cible = storyboard.slides.find((s) => s._uid === uid);
    if (!cible) return;
    const principalesRestantes = storyboard.slides.filter((s) => !s.is_appendix && s._uid !== uid);
    if (principalesRestantes.length === 0) {
      setErreur(t.messages.cantDeleteLastMain);
      return;
    }
    const idx = storyboard.slides.findIndex((s) => s._uid === uid);
    const prochaine = storyboard.slides[idx + 1] ?? storyboard.slides[idx - 1];
    appliquerMutation(
      (courant) => ({ ...courant, slides: courant.slides.filter((s) => s._uid !== uid) }),
      true,
    );
    if (slideActiveUid === uid && prochaine) setSlideActiveUid(prochaine._uid);
    setToastInfo({
      message: t.messages.slideDeleted(cible.headline || cible.layout),
      peutAnnuler: true,
    });
  };

  const ajouterSlide = (annexe = false) => {
    const nouveauUid = genererUid();
    appliquerMutation((courant) => {
      const groupe = courant.slides.filter((s) => Boolean(s.is_appendix) === annexe);
      const derniere = groupe[groupe.length - 1] ?? courant.slides[courant.slides.length - 1];
      const themeSuivant: SlideTheme = derniere?.theme === "dark" ? "light" : "dark";
      const layoutSuivant: SlideLayout = annexe
        ? "split_visual"
        : derniere?.layout === "split_visual"
          ? "three_pillars"
          : "split_visual";
      const nouvelle: SlideUI = {
        _uid: nouveauUid,
        layout: layoutSuivant,
        theme: themeSuivant,
        kicker: annexe ? t.messages.newAppendixKicker : t.messages.newSlideKicker,
        headline: annexe ? t.messages.newAppendixHeadline : t.messages.newSlideHeadline,
        body_items: layoutSuivant === "three_pillars" ? [...t.messages.newPillarItems] : [...t.messages.newBulletItems],
        stat: null,
        image_query: layoutSuivant === "split_visual" ? t.messages.newImageQuery : null,
        image_data: null,
        diagram_code: null,
        is_appendix: annexe,
        speaker_notes: "",
      };
      const principales = courant.slides.filter((s) => !s.is_appendix);
      const annexes = courant.slides.filter((s) => s.is_appendix);
      return {
        ...courant,
        slides: annexe ? [...principales, ...annexes, nouvelle] : [...principales, nouvelle, ...annexes],
      };
    }, true);
    setSlideActiveUid(nouveauUid);
  };

  /** Ajoute un visuel sur la slide active, sans changer sa mise en page. */
  const ajouterVisuel = (contenu: Partial<Visuel>) => {
    const cible = storyboard?.slides.find((s) => s._uid === slideActiveUid) ?? storyboard?.slides[0];
    if (!cible) return;
    const existants = cible.visuals ?? [];
    if (existants.length >= VISUELS_MAX) {
      setErreur(t.visuals.tooMany(VISUELS_MAX));
      return;
    }
    // Sur une image plein écran, le texte est en bas : le visuel est posé librement, sans le resserrer.
    const place = cible.layout === "full_bleed_image" ? { place: "free" as const, x: 62, y: 14 } : { place: "right" as const };
    // Un schéma a besoin de largeur pour que ses textes restent lisibles.
    const largeur = contenu.kind === "diagram" && place.place === "right" ? { w: 42 } : {};
    const visuel = nouveauVisuel({ ...largeur, ...place, ...contenu });
    modifierSlideParUid(cible._uid, { visuals: [...existants, visuel] }, true);
    setVisuelActif(visuel.id);
  };

  /** Une image va dans l'emplacement prévu par la mise en page s'il est vide, sinon elle s'ajoute à la slide. */
  const ajouterImage = (dataUrl: string, nom = "") => {
    const cible = storyboard?.slides.find((s) => s._uid === slideActiveUid) ?? storyboard?.slides[0];
    if (!cible) return;
    setErreur(null);
    const alt = nom.replace(/\.[a-z0-9]{2,5}$/i, "");
    const emplacementVide =
      (cible.layout === "split_visual" && !cible.image_data && !cible.diagram_code && !cible.svg_graphic) ||
      (cible.layout === "full_bleed_image" && !cible.image_data);
    if (emplacementVide) modifierSlideParUid(cible._uid, { image_data: dataUrl }, true);
    else ajouterVisuel({ src: dataUrl, alt });
  };

  const ajouterFichierImage = async (fichier: File) => {
    try {
      ajouterImage(await lireImage(fichier, t.image), fichier.name);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.image.errRead);
    }
  };

  // Coller une image (capture d'écran, image copiée) l'ajoute à la slide ; coller du texte reste normal.
  const ajouterFichierImageRef = React.useRef(ajouterFichierImage);
  ajouterFichierImageRef.current = ajouterFichierImage;
  React.useEffect(() => {
    if (page !== "studio") return;
    const surCollage = (e: ClipboardEvent) => {
      const fichier = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (!fichier) return;
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      const dansUnChamp = tag === "INPUT" || tag === "TEXTAREA";
      if (dansUnChamp && e.clipboardData?.types.includes("text/plain")) return;
      e.preventDefault();
      void ajouterFichierImageRef.current(fichier);
    };
    window.addEventListener("paste", surCollage);
    return () => window.removeEventListener("paste", surCollage);
  }, [page]);

  /** Enregistre ce qui ne l'est pas encore. Rend false si l'on préfère rester sur la présentation ouverte. */
  const enregistrerAvantDeQuitter = async (): Promise<boolean> => {
    if (!storyboard || !(modifieNonSauve || sauvegardeEnAttenteRef.current)) return true;
    if (await sauvegarderDansHistorique(storyboard)) return true;
    return window.confirm(t.messages.confirmLeaveUnsaved);
  };

  /** Ferme la présentation ouverte sans l'enregistrer et remet l'écran Préparer à zéro. */
  const fermerPresentationOuverte = () => {
    sessionRef.current += 1;
    sauvegardeEnAttenteRef.current = false;
    onHistoriqueActifChange(null);
    setStoryboard(null);
    setPileUndo([]);
    setPileRedo([]);
    setModifieNonSauve(false);
    setHtmlDeck("");
    setSlideActiveUid(null);
    setMarkdown("");
    setExtractionInfo(null);
    setGalerieImages([]);
    setVisuelsOuverts(false);
    setTexteSourceVisible(false);
    setTitreSouhaite("");
    setPublicCible("");
    setConsigneSupplementaire("");
    setAudiencePreset("direction");
    choisirDuree(15);
    selectionnerStyleIntegree("midnight");
    setLangueChoisie(null);
    setFooterText("");
    setFooterImage(null);
    setApparenceOuverte(false);
    setErreur(null);
    setToastInfo(null);
  };

  /** Écran Préparer vide. Sans présentation ouverte, une préparation déjà commencée est gardée. */
  const nouvellePresentation = async () => {
    if (storyboard) {
      if (!(await enregistrerAvantDeQuitter())) return;
      fermerPresentationOuverte();
    }
    naviguer("nouvelle");
  };

  const reprendrePresentation = (mode: ModeOuverture) => {
    naviguer("studio");
    if (mode === "presenter") presenter();
  };

  const ouvrirPresentation = async (entry: HistoryEntry, mode: ModeOuverture) => {
    if (!(await enregistrerAvantDeQuitter())) return;
    if (extractionEnCours) annulerRequeteEnCours();
    sessionRef.current += 1;
    const session = sessionRef.current;
    sauvegardeEnAttenteRef.current = false;
    onHistoriqueActifChange(entry.id);
    const board = attacherUids({ title: entry.title, subtitle: entry.subtitle, slides: entry.slides });

    ignorerAutoSauvegardeRef.current = true;
    setStoryboard(board);
    setPileUndo([]);
    setPileRedo([]);
    if (STYLES_DECK.some((s) => s.value === entry.style)) setDeckStyle(entry.style);
    if (entry.custom_accent && /^#[0-9a-fA-F]{6}$/.test(entry.custom_accent)) {
      setCustomAccent(entry.custom_accent);
    }
    if (entry.custom_theme) {
      const ct = entry.custom_theme;
      setCustomThemes((prev) => (prev.some((item) => item.id === ct.id) ? prev : ct.id ? [...prev, ct] : prev));
      setSelectedCustomThemeId(ct.id || null);
      setThemeBrouillon(ct.id ? null : ct);
      setEditeurThemeOuvert(false);
    } else if (entry.custom_theme_id) {
      setSelectedCustomThemeId(entry.custom_theme_id);
      setThemeBrouillon(null);
      setEditeurThemeOuvert(false);
    } else {
      setSelectedCustomThemeId(null);
      setThemeBrouillon(null);
      setEditeurThemeOuvert(false);
    }
    if (TRANSITIONS_DECK.some((tr) => tr.value === entry.transition)) setDeckTransition(entry.transition);
    setProgressiveReveal(entry.progressive_reveal);
    setLangueChoisie(entry.language ?? null);
    setFooterText(entry.footer_text ?? "");
    setFooterImage(entry.footer_image ?? null);
    if (entry.audience_preset && AUDIENCES.some((a) => a.value === entry.audience_preset)) {
      setAudiencePreset(entry.audience_preset);
    }
    setPublicCible(entry.audience_note || "");
    setConsigneSupplementaire(entry.extra_instructions || "");
    if (dureeValide(entry.duration_minutes)) setDurationMinutes(entry.duration_minutes);
    setMarkdown(entry.markdown || "");
    setExtractionInfo(null);
    setGalerieImages(Array.isArray(entry.gallery) ? entry.gallery : []);
    setSlideActiveUid(board.slides[0]?._uid ?? null);
    setDiagrammeOuvert({});
    setDonneesOuvertes({});
    setCustomSvgOuvert({});
    setDebordements({});
    setReformulationOuverteUid(null);
    setHtmlDeck("");
    setHtmlObsolete(true);
    setModifieNonSauve(false);
    setErreur(null);
    setToastInfo({ message: t.history.reopenedToast(board.title) });

    naviguer("studio");
    if (mode === "presenter") {
      // Rend directement avec les paramètres de l'entrée chargée
      setApercuSlide(null);
      setPresentationOuverte(true);
      void (async () => {
        setRenduEnCours(true);
        try {
          const slidesApi = nettoyerSlidesPourApi(board.slides);
          const images: Record<string, string> = {};
          slidesApi.forEach((sl, idx) => {
            if (sl.image_data) images[String(idx)] = sl.image_data;
          });
          const rep = await fetch("/api/render", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: board.title,
              subtitle: board.subtitle,
              slides: slidesApi,
              images,
              style: entry.style,
              transition: entry.transition,
              progressive_reveal: entry.progressive_reveal,
              footer_text: entry.footer_text ?? "",
              footer_image: entry.footer_image ?? null,
              custom_accent: !entry.custom_theme && entry.style === "corporate" ? (entry.custom_accent ?? null) : null,
              custom_theme: entry.custom_theme ?? null,
              custom_theme_id: !entry.custom_theme && entry.custom_theme_id ? entry.custom_theme_id : null,
              duration_minutes: entry.duration_minutes ?? 15,
              audience_label: entry.audience_preset
                ? DICT[entry.language ?? lang].messages.audiencePrefix(DICT[entry.language ?? lang].audiences[entry.audience_preset].label)
                : "",
              language: entry.language ?? lang,
            }),
          });
          if (rep.ok) {
            const html = await rep.text();
            if (sessionRef.current !== session) return;
            setHtmlDeck(html);
            setHtmlObsolete(false);
          } else {
            setPresentationOuverte(false);
          }
        } catch {
          setPresentationOuverte(false);
        } finally {
          setRenduEnCours(false);
        }
      })();
    }
  };

  function fermerPresentation() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    pleinEcranDemandeRef.current = false;
    setPresentationOuverte(false);
  }

  // Chaque écran s'ouvre en haut de page
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  const ouvrirPleinEcran = (numeroApercu: number | null) => {
    if (!storyboard) return;
    // Le plein écran doit être demandé pendant le clic, avant le rendu
    const racine = document.documentElement;
    if (racine.requestFullscreen && !document.fullscreenElement) {
      pleinEcranDemandeRef.current = true;
      racine.requestFullscreen().catch(() => {
        pleinEcranDemandeRef.current = false;
      });
    }
    setApercuSlide(numeroApercu);
    setPresentationOuverte(true);
    if (!htmlDeck || htmlObsolete) void rendreHtml(storyboard, { presenter: true });
  };
  const presenter = () => ouvrirPleinEcran(null);
  const apercevoirSlide = () => {
    // Le rendu place toujours les annexes après les slides principales
    const rang = [...slidesPrincipales, ...slidesAnnexes].findIndex((s) => s._uid === slideActive?._uid);
    ouvrirPleinEcran(Math.max(0, rang) + 1);
  };

  // Échap (sortie du plein écran) referme la présentation
  React.useEffect(() => {
    const suivre = () => {
      if (!document.fullscreenElement && pleinEcranDemandeRef.current) {
        pleinEcranDemandeRef.current = false;
        setPresentationOuverte(false);
      }
    };
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, []);

  // Enregistrement automatique dans l'historique, quelques secondes après la dernière modification
  const sauvegarderDansHistoriqueRef = React.useRef(sauvegarderDansHistorique);
  sauvegarderDansHistoriqueRef.current = sauvegarderDansHistorique;
  const ignorerAutoSauvegardeRef = React.useRef(true);
  const enregistrerProjetOuvertRef = React.useRef(false);
  const sauvegardeEnAttenteRef = React.useRef(false);
  React.useEffect(() => {
    if (!storyboard) return;
    if (ignorerAutoSauvegardeRef.current) {
      ignorerAutoSauvegardeRef.current = false;
      if (enregistrerProjetOuvertRef.current) {
        // Après le rendu : la palette, la langue et le pied de page du projet sont alors en place
        enregistrerProjetOuvertRef.current = false;
        void sauvegarderDansHistoriqueRef.current(storyboard, { forcerNouveau: true });
      }
      return;
    }
    sauvegardeEnAttenteRef.current = true;
    const minuteur = window.setTimeout(async () => {
      sauvegardeEnAttenteRef.current = false;
      if (!(await sauvegarderDansHistoriqueRef.current(storyboard))) sauvegardeEnAttenteRef.current = true;
      else if (!sauvegardeEnAttenteRef.current) setModifieNonSauve(false);
    }, 2500);
    return () => window.clearTimeout(minuteur);
  }, [storyboard, deckStyle, customAccent, selectedCustomThemeId, deckTransition, progressiveReveal, footerText, footerImage]);

  const slideActiveIdx = React.useMemo(() => {
    if (!storyboard || storyboard.slides.length === 0) return 0;
    const found = storyboard.slides.findIndex((s) => s._uid === slideActiveUid);
    return found === -1 ? 0 : found;
  }, [storyboard, slideActiveUid]);

  const slideActive = storyboard?.slides[slideActiveIdx] ?? null;

  // Aperçu animé (panneau Apparence) : la slide précédente puis la slide active, rendues comme le vrai deck, pour
  // voir la transition et l'apparition des points à chaque changement de réglage.
  const [apercuHtml, setApercuHtml] = React.useState("");
  const apercuFrameRef = React.useRef<HTMLIFrameElement | null>(null);
  const rejouerApercu = React.useCallback(() => {
    apercuFrameRef.current?.contentWindow?.postMessage({ type: "slideforge-apercu" }, "*");
  }, []);
  React.useEffect(() => {
    if (!apparenceOuverte || !storyboard || storyboard.slides.length === 0) return;
    const idx = slideActiveIdx;
    const paire =
      idx > 0
        ? storyboard.slides.slice(idx - 1, idx + 1)
        : storyboard.slides.slice(0, Math.min(2, storyboard.slides.length));
    const mini: StoryboardUI = { ...storyboard, slides: paire.map((sl) => ({ ...sl, is_appendix: false })) };
    const controleur = new AbortController();
    const minuteur = window.setTimeout(async () => {
      try {
        const rep = await fetch("/api/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(construirePayloadRendu(mini)),
          signal: controleur.signal,
        });
        if (rep.ok) setApercuHtml(await rep.text());
      } catch {
        // Aperçu facultatif : une erreur ne doit jamais gêner l'édition
      }
    }, 400);
    return () => {
      window.clearTimeout(minuteur);
      controleur.abort();
    };
  }, [apparenceOuverte, storyboard, slideActiveIdx, construirePayloadRendu]);

  const slidesPrincipales = React.useMemo(
    () => (storyboard ? storyboard.slides.filter((s) => !s.is_appendix) : []),
    [storyboard],
  );
  const slidesAnnexes = React.useMemo(
    () => (storyboard ? storyboard.slides.filter((s) => s.is_appendix) : []),
    [storyboard],
  );

  const statsRythme = React.useMemo(() => {
    let secondesTotales = 0;
    slidesPrincipales.forEach((s) => {
      secondesTotales += estimerSecondesSlide(s);
    });
    const cible = durationMinutes * 60;
    return {
      principales: slidesPrincipales.length,
      annexes: slidesAnnexes.length,
      secondesTotales,
      ecartSecondes: secondesTotales - cible,
    };
  }, [slidesPrincipales, slidesAnnexes, durationMinutes]);

  const chargementActif: ModeChargement | null = extractionEnCours
    ? "extraction"
    : storyboardEnCours
      ? "storyboard"
      : renduEnCours
        ? "rendu"
        : null;

  const glisserSlideProps = (uid: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(MIME_SLIDE_DND, uid);
      e.dataTransfer.effectAllowed = "move";
      setSlideGlisseeUid(uid);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(MIME_SLIDE_DND)) return;
      e.preventDefault();
      setSlideCibleDropUid(uid);
    },
    onDrop: (e: React.DragEvent) => {
      const srcUid = e.dataTransfer.getData(MIME_SLIDE_DND);
      if (!srcUid) return;
      e.preventDefault();
      setSlideGlisseeUid(null);
      setSlideCibleDropUid(null);
      reordonnerParUid(srcUid, uid);
    },
    onDragEnd: () => {
      setSlideGlisseeUid(null);
      setSlideCibleDropUid(null);
    },
  });

  const renderMiniature = (slide: SlideUI, indexDansGroupe: number) => {
    const uid = slide._uid;
    const active = slideActive?._uid === uid;
    const estCible = slideCibleDropUid === uid && slideGlisseeUid !== null && slideGlisseeUid !== uid;
    const numero = slide.is_appendix ? `Q${indexDansGroupe + 1}` : String(indexDansGroupe + 1);
    return (
      <li key={uid} className="flex w-[148px] flex-none items-start gap-2 lg:w-auto">
        <span
          aria-hidden="true"
          className={`w-6 flex-none pt-1 text-right text-xs font-medium ${active ? "text-accent" : "text-ink-subtle"}`}
        >
          {numero}
        </span>
        <button
          type="button"
          {...glisserSlideProps(uid)}
          onClick={() => setSlideActiveUid(uid)}
          aria-current={active ? "true" : undefined}
          aria-label={t.ui.slideLabel(numero, slide.headline)}
          title={t.ui.dragHint}
          className={`block w-full cursor-pointer overflow-hidden rounded-md border-2 p-0 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
            estCible ? "border-accent bg-accent-soft" : active ? "border-accent" : "border-transparent hover:border-line-strong"
          }`}
        >
          <div className="pointer-events-none">
            <SlideCanvas
              slide={slide}
              deckStyle={deckStyle}
              customAccent={customAccent}
              customTheme={themePersonnaliseActif}
              subtitleFallback={!slide.is_appendix && indexDansGroupe === 0 ? storyboard?.subtitle : ""}
              footerText={footerText}
              footerImage={footerImage}
              editable={false}
            />
          </div>
        </button>
      </li>
    );
  };


  return {
    ia,
    onChoisirModele,
    historiqueActifId,
    onHistoriqueActifChange,
    onHistoriqueModifie,
    lang,
    t,
    page,
    markdown,
    setMarkdown,
    extractionInfo,
    setExtractionInfo,
    galerieImages,
    setGalerieImages,
    visuelsOuverts,
    setVisuelsOuverts,
    texteSourceVisible,
    setTexteSourceVisible,
    optionsOuvertes,
    setOptionsOuvertes,
    titreSouhaite,
    setTitreSouhaite,
    audiencePreset,
    setAudiencePreset,
    publicCible,
    setPublicCible,
    consigneSupplementaire,
    setConsigneSupplementaire,
    durationMinutes,
    setDurationMinutes,
    langueSlides,
    setLangueChoisie,
    includeAppendix,
    setIncludeAppendix,
    themeMode,
    setThemeMode,
    nbSlides,
    setNbSlides,
    glisserDocument,
    setGlisserDocument,
    storyboard,
    setStoryboard,
    pileUndo,
    setPileUndo,
    pileRedo,
    setPileRedo,
    modifieNonSauve,
    setModifieNonSauve,
    htmlObsolete,
    setHtmlObsolete,
    deckStyle,
    setDeckStyle,
    customAccent,
    setCustomAccent,
    deckTransition,
    setDeckTransition,
    progressiveReveal,
    setProgressiveReveal,
    footerText,
    footerImage,
    modifierPiedDePage,
    slideActiveUid,
    setSlideActiveUid,
    customThemes,
    setCustomThemes,
    selectedCustomThemeId,
    setSelectedCustomThemeId,
    editeurThemeOuvert,
    setEditeurThemeOuvert,
    themeBrouillon,
    setThemeBrouillon,
    sauvegardeThemeEnCours,
    setSauvegardeThemeEnCours,
    suppressionThemeId,
    setSuppressionThemeId,
    themePersonnaliseActif,
    chargerThemesPersonnalises,
    ouvrirNouveauTheme,
    ouvrirEditionTheme,
    selectionnerThemePersonnalise,
    selectionnerStyleIntegree,
    sauvegarderThemeBrouillon,
    supprimerThemePersonnalise,
    apparenceOuverte,
    setApparenceOuverte,
    menuExportOuvert,
    setMenuExportOuvert,
    menuCarteOuvertUid,
    setMenuCarteOuvertUid,
    notesVisibles,
    setNotesVisibles,
    diagrammeOuvert,
    setDiagrammeOuvert,
    donneesOuvertes,
    setDonneesOuvertes,
    customSvgOuvert,
    setCustomSvgOuvert,
    debordements,
    setDebordements,
    slideGlisseeUid,
    setSlideGlisseeUid,
    slideCibleDropUid,
    setSlideCibleDropUid,
    reformulationOuverteUid,
    setReformulationOuverteUid,
    consigneReformulation,
    setConsigneReformulation,
    reformulationEnCoursUid,
    setReformulationEnCoursUid,
    htmlDeck,
    setHtmlDeck,
    presentationOuverte,
    setPresentationOuverte,
    pleinEcranDemandeRef,
    extractionEnCours,
    setExtractionEnCours,
    storyboardEnCours,
    setStoryboardEnCours,
    etapeGeneration,
    setEtapeGeneration,
    renduEnCours,
    setRenduEnCours,
    erreur,
    setErreur,
    toastInfo,
    setToastInfo,
    inputDocumentRef,
    inputProjetRef,
    abortRef,
    appliquerMutation,
    annulerAction,
    retablirAction,
    annulerRequeteEnCours,
    choisirDuree,
    extraireFichier,
    genererSlides,
    reformulerSlide,
    sauvegarderDansHistorique,
    construirePayloadRendu,
    rendreHtml,
    exporterMemoOral,
    sauvegarderProjetJson,
    ouvrirFichier,
    modifierSlideParUid,
    changerLayoutSlide,
    reordonnerParUid,
    deplacerParDelta,
    dupliquerSlide,
    supprimerSlide,
    ajouterSlide,
    visuelActif,
    setVisuelActif,
    ajouterVisuel,
    ajouterImage,
    ajouterFichierImage,
    nouvellePresentation,
    reprendrePresentation,
    ouvrirPresentation,
    fermerPresentationOuverte,
    fermerPresentation,
    presenter,
    apercevoirSlide,
    apercuSlide,
    sauvegarderDansHistoriqueRef,
    ignorerAutoSauvegardeRef,
    slideActiveIdx,
    slideActive,
    apercuHtml,
    setApercuHtml,
    apercuFrameRef,
    rejouerApercu,
    slidesPrincipales,
    slidesAnnexes,
    statsRythme,
    chargementActif,
    glisserSlideProps,
    renderMiniature,
  };
}

export type Atelier = ReturnType<typeof useAtelier>;
