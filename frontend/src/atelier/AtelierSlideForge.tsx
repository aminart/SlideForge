import React from "react";
import { BarreChargement } from "../BarreChargement";
import { EXTENSIONS_ACCEPTEES } from "../outils";
import { EcranAtelier } from "./EcranAtelier";
import { EcranPreparer } from "./EcranPreparer";
import { type AtelierProps, useAtelier } from "./useAtelier";

/** L'atelier : l'état et les actions viennent de useAtelier, les deux écrans les reçoivent tels quels. */
export const AtelierSlideForge: React.FC<AtelierProps> = (props) => {
  const a = useAtelier(props);
  const {
    t,
    etape,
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
      {etape === 1 && <EcranPreparer a={a} />}

      {/* ==================== ATELIER : miniatures, grande slide, réglages ==================== */}
      {etape === 2 && storyboard && <EcranAtelier a={a} />}

      {chargementActif === "rendu" && !presentationOuverte && <BarreChargement mode="rendu" />}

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
