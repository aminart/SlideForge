import React from "react";
import { BarreChargement } from "../BarreChargement";
import { EXTENSIONS_ACCEPTEES } from "../outils";
import { EcranAtelier } from "./EcranAtelier";
import { EcranPreparer } from "./EcranPreparer";
import { type Atelier } from "./useAtelier";

/** Les écrans Préparer et Studio, et la présentation en plein écran : tous reçoivent l'état de useAtelier tel quel. */
export const AtelierSlideForge: React.FC<{ a: Atelier }> = ({ a }) => {
  const {
    t,
    page,
    storyboard,
    htmlDeck,
    presentationOuverte,
    apercuSlide,
    renduEnCours,
    inputDocumentRef,
    inputProjetRef,
    ouvrirFichier,
    fermerPresentation,
    chargementActif,
  } = a;
  return (
    <>
      <input
        ref={inputProjetRef}
        type="file"
        accept=".json,.html,.htm"
        className="hidden"
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) void ouvrirFichier(fichier);
          e.target.value = "";
        }}
      />
      <input
        ref={inputDocumentRef}
        type="file"
        accept={EXTENSIONS_ACCEPTEES}
        className="hidden"
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) void ouvrirFichier(fichier);
          e.target.value = "";
        }}
      />

      {/* ==================== PRÉPARER : document, audience, durée ==================== */}
      {page === "nouvelle" && <EcranPreparer a={a} />}

      {/* ==================== STUDIO : miniatures, grande slide, réglages ==================== */}
      {page === "studio" && storyboard && <EcranAtelier a={a} />}

      {page === "studio" && chargementActif === "rendu" && !presentationOuverte && <BarreChargement mode="rendu" />}

      {/* ==================== PRÉSENTATION PLEIN ÉCRAN ==================== */}
      {presentationOuverte && (
        <div role="dialog" aria-modal="true" aria-label={apercuSlide ? t.ui.previewAria : t.ui.presentationAria} className="fixed inset-0 z-50 bg-black">
          {htmlDeck && !renduEnCours ? (
            <iframe
              title={storyboard?.title ?? t.step3.iframeDefaultTitle}
              // Lu par deck.html (window.name) pour s'ouvrir sur la slide à apercevoir
              name={apercuSlide ? `slideforge-slide-${apercuSlide}` : undefined}
              srcDoc={htmlDeck}
              className="h-full w-full border-0"
              allowFullScreen
              onLoad={(e) => {
                const fenetre = e.currentTarget.contentWindow;
                fenetre?.focus();
                // Si le navigateur a refusé le plein écran, Échap n'arrive qu'à l'iframe
                if (apercuSlide) fenetre?.addEventListener("keydown", (ev) => ev.key === "Escape" && fermerPresentation());
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/80">{apercuSlide ? t.ui.preparingPreview : t.ui.preparing}</div>
          )}
          <button
            type="button"
            onClick={fermerPresentation}
            className="absolute left-4 top-4 min-h-[40px] rounded-lg border border-white/30 bg-black/50 px-3.5 text-sm font-medium text-white opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100"
          >
            {apercuSlide ? t.ui.exitPreview : t.ui.exitPresentation}
          </button>
        </div>
      )}
    </>
  );
};
