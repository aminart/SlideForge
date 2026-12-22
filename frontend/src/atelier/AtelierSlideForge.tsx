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
    renduEnCours,
    inputDocumentRef,
    inputProjetRef,
    extraireFichier,
    ouvrirProjetJson,
    fermerPresentation,
    chargementActif,
  } = a;
  return (
    <>
      <input
        ref={inputProjetRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) void ouvrirProjetJson(fichier);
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
          if (fichier) void extraireFichier(fichier);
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
        <div role="dialog" aria-modal="true" aria-label={t.ui.presentationAria} className="fixed inset-0 z-50 bg-black">
          {htmlDeck && !renduEnCours ? (
            <iframe
              title={storyboard?.title ?? t.step3.iframeDefaultTitle}
              srcDoc={htmlDeck}
              className="h-full w-full border-0"
              allowFullScreen
              onLoad={(e) => e.currentTarget.contentWindow?.focus()}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/80">{t.ui.preparing}</div>
          )}
          <button
            type="button"
            onClick={fermerPresentation}
            className="absolute left-4 top-4 min-h-[40px] rounded-lg border border-white/30 bg-black/50 px-3.5 text-sm font-medium text-white opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100"
          >
            {t.ui.exitPresentation}
          </button>
        </div>
      )}
    </>
  );
};
