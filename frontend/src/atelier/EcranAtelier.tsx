import React from "react";
import { ChampNotes, ApercuPalette, ChampImage, Icone, MenuActions, MessagesAtelier } from "./Petits";
import { EditeurCustomVisual, EditeurChartData, EditeurDiagramme, EditeurTableau, PanneauReformulation } from "./Editeurs";
import { PanneauExplications } from "./PanneauExplications";
import { chiffresDeLaSlide } from "../explications";
import { ChoixMiseEnPage } from "./ChoixMiseEnPage";
import { PanneauVisuels, ReglagesVisuel } from "./PanneauVisuels";
import { LAYOUTS_CHART, LAYOUTS_TABLEAU, STYLES_DECK, TRANSITIONS_DECK, estimerSecondesSlide, formaterDuree } from "../outils";
import { SlideCanvas, type DeckTransition } from "../SlideCanvas";
import { EditeurThemePersonnalise, SectionThemesPersonnalises } from "./ThemesPersonnalises";
import { type Atelier } from "./useAtelier";
import { type Visuel } from "../Visuels";

/** Écran « Atelier » : miniatures, grande slide et réglages. */
export const EcranAtelier: React.FC<{ a: Atelier }> = ({ a }) => {
  const {
    ia,
    t,
    galerieImages,
    visuelsOuverts,
    setVisuelsOuverts,
    visuelActif,
    setVisuelActif,
    ajouterVisuel,
    ajouterImage,
    ajouterFichierImage,
    durationMinutes,
    storyboard,
    pileUndo,
    pileRedo,
    setHtmlObsolete,
    deckStyle,
    customAccent,
    setCustomAccent,
    deckTransition,
    setDeckTransition,
    progressiveReveal,
    setProgressiveReveal,
    customThemes,
    editeurThemeOuvert,
    setEditeurThemeOuvert,
    themeBrouillon,
    setThemeBrouillon,
    sauvegardeThemeEnCours,
    suppressionThemeId,
    themePersonnaliseActif,
    ouvrirNouveauTheme,
    ouvrirEditionTheme,
    selectionnerThemePersonnalise,
    selectionnerStyleIntegree,
    sauvegarderThemeBrouillon,
    supprimerThemePersonnalise,
    footerText,
    footerImage,
    modifierPiedDePage,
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
    reformulationOuverteUid,
    setReformulationOuverteUid,
    consigneReformulation,
    setConsigneReformulation,
    reformulationEnCoursUid,
    renduEnCours,
    erreur,
    setErreur,
    toastInfo,
    setToastInfo,
    appliquerMutation,
    annulerAction,
    retablirAction,
    reformulerSlide,
    rendreHtml,
    exporterMemoOral,
    sauvegarderProjetJson,
    modifierSlideParUid,
    changerLayoutSlide,
    deplacerParDelta,
    dupliquerSlide,
    supprimerSlide,
    ajouterSlide,
    presenter,
    apercevoirSlide,
    slideActiveIdx,
    slideActive,
    apercuHtml,
    apercuFrameRef,
    rejouerApercu,
    slidesPrincipales,
    slidesAnnexes,
    statsRythme,
    renderMiniature,
  } = a;
  // Chiffre dont l'explication est ouverte ; propre à une slide, donc fermé quand on en change.
  const [explication, setExplication] = React.useState<{ uid: string; cle: string; saisir: boolean } | null>(null);
  if (!storyboard) return null;
  const chiffres = slideActive ? chiffresDeLaSlide(slideActive, t.ui.explainStat) : [];
  const chiffreOuvert =
    explication && explication.uid === slideActive?._uid ? chiffres.find((ch) => ch.cle === explication.cle) ?? null : null;
  const visuels = slideActive?.visuals ?? [];
  const visuelSelectionne = visuels.find((v) => v.id === visuelActif);
  const changerVisuels = (suivants: Visuel[], avecHistorique: boolean) => {
    if (slideActive) modifierSlideParUid(slideActive._uid, { visuals: suivants }, avecHistorique);
  };
  const themeEnEdition = editeurThemeOuvert ? themeBrouillon : null;
  return (
    <section className="flex flex-col gap-5">
      <div className="nn-page-head">
        <div>
          <input
            aria-label={t.ui.deckTitleAria}
            className="nn-page-title -mx-2 w-full min-w-0 rounded border border-transparent bg-transparent px-2 hover:border-line focus:border-line-strong focus:outline-none"
            value={storyboard.title}
            onChange={(e) => appliquerMutation((c) => ({ ...c, title: e.target.value }), false)}
          />
          <div className="flex flex-wrap items-center gap-x-2 text-[15px] text-ink-muted">
            <input
              aria-label={t.ui.deckSubtitleAria}
              placeholder={t.ui.deckSubtitlePh}
              className="-mx-2 min-w-0 max-w-full rounded border border-transparent bg-transparent px-2 py-0.5 text-ink-muted placeholder:text-ink-subtle hover:border-line focus:border-line-strong focus:outline-none"
              size={Math.max(14, storyboard.subtitle.length)}
              value={storyboard.subtitle}
              onChange={(e) => appliquerMutation((c) => ({ ...c, subtitle: e.target.value }), false)}
            />
            <span
              className={statsRythme.ecartSecondes > 120 ? "text-warning-text" : ""}
              title={t.ui.paceTitle}
            >
              {t.ui.deckMeta(statsRythme.principales, formaterDuree(statsRythme.secondesTotales), durationMinutes)}
            </span>
          </div>
          {(storyboard.key_message || storyboard.audience_action) && (
            <dl className="m-0 mt-2 flex flex-col gap-0.5 text-sm">
              {storyboard.key_message && (
                <div className="flex flex-wrap gap-x-1.5">
                  <dt className="font-medium text-ink">{t.ui.keyMessage}</dt>
                  <dd className="m-0 text-ink-muted">{storyboard.key_message}</dd>
                </div>
              )}
              {storyboard.audience_action && (
                <div className="flex flex-wrap gap-x-1.5">
                  <dt className="font-medium text-ink">{t.ui.audienceAction}</dt>
                  <dd className="m-0 text-ink-muted">{storyboard.audience_action}</dd>
                </div>
              )}
            </dl>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="nn-icon-btn"
            disabled={pileUndo.length === 0}
            onClick={annulerAction}
            title={t.step2.undoTitle}
            aria-label={t.step2.undoAria}
          >
            <Icone nom="annuler" />
          </button>
          <button
            type="button"
            className="nn-icon-btn"
            disabled={pileRedo.length === 0}
            onClick={retablirAction}
            title={t.step2.redoTitle}
            aria-label={t.step2.redoAria}
          >
            <Icone nom="retablir" />
          </button>
          <span aria-hidden="true" className="mx-1 h-6 w-px bg-line" />
          <button
            type="button"
            aria-expanded={apparenceOuverte}
            aria-controls="panneau-apparence"
            className={`nn-btn ${apparenceOuverte ? "nn-btn-soft" : "nn-btn-secondary"}`}
            onClick={() => setApparenceOuverte((v) => !v)}
          >
            <Icone nom="palette" taille={16} />
            {t.step2.appearance}
          </button>

          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuExportOuvert}
              disabled={renduEnCours}
              className="nn-btn nn-btn-secondary"
              onClick={(e) => {
                e.stopPropagation();
                setMenuExportOuvert((v) => !v);
              }}
            >
              {t.ui.export}
              <Icone nom="chevronBas" taille={14} />
            </button>
            {menuExportOuvert && (
              <MenuActions
                className="right-0 top-12 min-w-[240px]"
                onFermer={() => setMenuExportOuvert(false)}
                actions={[
                  { label: t.ui.exportHtml, onClick: () => void rendreHtml(storyboard, { telechargerDirect: true }) },
                  { label: t.ui.exportPdf, onClick: () => void rendreHtml(storyboard, { exporterPdf: true }) },
                  { label: t.ui.exportMemo, onClick: () => void exporterMemoOral(storyboard) },
                  { label: t.ui.exportProject, onClick: sauvegarderProjetJson, separe: true },
                ]}
              />
            )}
          </div>

          <button type="button" className="nn-btn nn-btn-primary" disabled={renduEnCours} onClick={presenter}>
            <Icone nom="lecture" taille={14} />
            {t.step2.presentCta}
          </button>
        </div>
      </div>

      <MessagesAtelier
        erreur={erreur}
        onFermerErreur={() => setErreur(null)}
        toast={toastInfo}
        peutAnnuler={pileUndo.length > 0}
        onAnnuler={annulerAction}
        onFermerToast={() => setToastInfo(null)}
      />

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Miniatures : slides principales puis annexes */}
        <nav aria-label={t.ui.slidesNavAria} className="flex flex-col gap-3 lg:w-[176px] lg:flex-none">
          <ol className="m-0 flex list-none gap-3 overflow-x-auto p-0 pb-1 lg:flex-col lg:overflow-visible">
            {slidesPrincipales.map((s, idx) => renderMiniature(s, idx))}
          </ol>
          <button
            type="button"
            className="nn-btn nn-btn-secondary self-start border-dashed lg:ml-8 lg:self-stretch"
            onClick={() => ajouterSlide(false)}
          >
            {t.ui.addSlide}
          </button>
          <div className="mt-2 flex flex-col gap-3 border-t border-line pt-3 lg:ml-8">
            <span className="text-[13px] font-medium text-ink-muted" title={t.ui.appendixHelp}>
              {t.ui.appendixTitle(slidesAnnexes.length)}
            </span>
          </div>
          {slidesAnnexes.length > 0 && (
            <ol className="m-0 flex list-none gap-3 overflow-x-auto p-0 pb-1 lg:flex-col lg:overflow-visible">
              {slidesAnnexes.map((s, idx) => renderMiniature(s, idx))}
            </ol>
          )}
          <button
            type="button"
            className="nn-btn nn-btn-secondary self-start border-dashed lg:ml-8 lg:self-stretch"
            onClick={() => ajouterSlide(true)}
          >
            {t.ui.addAppendix}
          </button>
        </nav>

        {/* Slide active en grand, réglages de cette slide en dessous */}
        {slideActive && (
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {reformulationOuverteUid === slideActive._uid && (
              <PanneauReformulation
                uid={slideActive._uid}
                enCours={reformulationEnCoursUid === slideActive._uid}
                consigne={consigneReformulation}
                onConsigneChange={setConsigneReformulation}
                onSubmit={(txt) => void reformulerSlide(slideActive._uid, txt)}
                onClose={() => setReformulationOuverteUid(null)}
              />
            )}

            <SlideCanvas
              key={slideActive._uid}
              slide={slideActive}
              deckStyle={deckStyle}
              customAccent={customAccent}
              customTheme={themePersonnaliseActif}
              subtitleFallback={slideActiveIdx === 0 ? storyboard.subtitle : ""}
              footerText={footerText}
              footerImage={footerImage}
              editable
              onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
              onError={setErreur}
              onExpliquer={(cle, saisir) => {
                setVisuelActif(null);
                setExplication({ uid: slideActive._uid, cle, saisir });
              }}
              chiffreActif={chiffreOuvert?.cle ?? null}
              onImageDeposee={ajouterImage}
              visuelActif={visuelActif}
              onVisuelActif={setVisuelActif}
              onVisuels={changerVisuels}
              onOverflowChange={(ov) =>
                setDebordements((prev) =>
                  prev[slideActive._uid] === ov ? prev : { ...prev, [slideActive._uid]: ov },
                )
              }
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <ChoixMiseEnPage
                layout={slideActive.layout}
                theme={slideActive.theme}
                deckStyle={deckStyle}
                customAccent={customAccent}
                customTheme={themePersonnaliseActif}
                onChoisir={(layout) => changerLayoutSlide(slideActive._uid, layout)}
              />
              <div className="nn-segmented h-10" role="group" aria-label={t.step2.focusThemeAria}>
                <button
                  type="button"
                  aria-pressed={slideActive.theme === "dark"}
                  onClick={() => modifierSlideParUid(slideActive._uid, { theme: "dark" }, true)}
                >
                  {t.step2.dark}
                </button>
                <button
                  type="button"
                  aria-pressed={slideActive.theme === "light"}
                  onClick={() => modifierSlideParUid(slideActive._uid, { theme: "light" }, true)}
                >
                  {t.step2.light}
                </button>
              </div>
              {debordements[slideActive._uid] && (
                <span className="nn-chip nn-chip-danger" title={t.step2.overflowTitle}>
                  {t.ui.overflow}
                </span>
              )}
              {(slideActive.alerts?.length ?? 0) > 0 && (
                <span className="nn-chip nn-chip-warning">{t.ui.checks(slideActive.alerts?.length ?? 0)}</span>
              )}

              <span className="flex-1" />

              <button
                type="button"
                className="nn-btn nn-btn-secondary"
                disabled={renduEnCours}
                title={t.ui.previewTitle}
                onClick={apercevoirSlide}
              >
                <Icone nom="pleinEcran" taille={16} />
                {t.ui.preview}
              </button>
              <button
                type="button"
                aria-expanded={visuelsOuverts}
                className={`nn-btn ${visuelsOuverts ? "nn-btn-soft" : "nn-btn-secondary"}`}
                onClick={() => setVisuelsOuverts((v) => !v)}
              >
                {t.visuals.button}
              </button>
              {slideActive.layout === "custom_visual" && (
                <button
                  type="button"
                  aria-expanded={Boolean(customSvgOuvert[slideActive._uid])}
                  className={`nn-btn ${customSvgOuvert[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                  onClick={() => setCustomSvgOuvert((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                >
                  {t.ui.drawing}
                </button>
              )}
              {LAYOUTS_CHART.includes(slideActive.layout) && (
                <button
                  type="button"
                  aria-expanded={Boolean(donneesOuvertes[slideActive._uid])}
                  className={`nn-btn ${donneesOuvertes[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                  onClick={() => setDonneesOuvertes((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                >
                  {t.step2.btnData}
                </button>
              )}
              {chiffres.length > 0 && (
                <button
                  type="button"
                  aria-expanded={Boolean(chiffreOuvert)}
                  className={`nn-btn ${chiffreOuvert ? "nn-btn-soft" : "nn-btn-secondary"}`}
                  onClick={() =>
                    setExplication(
                      chiffreOuvert
                        ? null
                        : { uid: slideActive._uid, cle: (chiffres.find((ch) => ch.texte) ?? chiffres[0]).cle, saisir: true },
                    )
                  }
                >
                  {t.ui.explanations}
                </button>
              )}
              {slideActive.layout === "split_visual" && (
                <button
                  type="button"
                  aria-expanded={Boolean(diagrammeOuvert[slideActive._uid])}
                  className={`nn-btn ${diagrammeOuvert[slideActive._uid] ? "nn-btn-soft" : "nn-btn-secondary"}`}
                  onClick={() => setDiagrammeOuvert((prev) => ({ ...prev, [slideActive._uid]: !prev[slideActive._uid] }))}
                >
                  {t.step2.btnDiagram}
                </button>
              )}
              <button
                type="button"
                aria-expanded={reformulationOuverteUid === slideActive._uid}
                className="nn-btn border-0 bg-ia-soft text-ia hover:opacity-90"
                onClick={() => {
                  setReformulationOuverteUid(reformulationOuverteUid === slideActive._uid ? null : slideActive._uid);
                  setConsigneReformulation("");
                }}
              >
                {reformulationEnCoursUid === slideActive._uid ? t.step2.focusRewriteBusy : t.step2.btnRewrite}
              </button>
              <button
                type="button"
                aria-expanded={notesVisibles}
                className={`nn-btn ${notesVisibles ? "nn-btn-soft" : "nn-btn-secondary"}`}
                onClick={() => setNotesVisibles((v) => !v)}
              >
                {t.step2.btnNotes}
              </button>
              <div className="relative">
                <button
                  type="button"
                  className="nn-icon-btn"
                  aria-haspopup="menu"
                  aria-expanded={menuCarteOuvertUid === slideActive._uid}
                  aria-label={t.step2.moreActionsTitle}
                  title={t.step2.moreActionsTitle}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuCarteOuvertUid(menuCarteOuvertUid === slideActive._uid ? null : slideActive._uid);
                  }}
                >
                  <Icone nom="points" />
                </button>
                {menuCarteOuvertUid === slideActive._uid && (
                  <MenuActions
                    className="bottom-12 right-0 min-w-[220px]"
                    onFermer={() => setMenuCarteOuvertUid(null)}
                    actions={[
                      {
                        label: t.ui.moveUp,
                        disabled: (slideActive.is_appendix ? slidesAnnexes : slidesPrincipales)[0]?._uid === slideActive._uid,
                        onClick: () => deplacerParDelta(slideActive._uid, -1),
                      },
                      {
                        label: t.ui.moveDown,
                        disabled:
                          (slideActive.is_appendix ? slidesAnnexes : slidesPrincipales).slice(-1)[0]?._uid ===
                          slideActive._uid,
                        onClick: () => deplacerParDelta(slideActive._uid, 1),
                      },
                      { label: t.ui.duplicate, onClick: () => dupliquerSlide(slideActive._uid) },
                      {
                        label: slideActive.is_appendix ? t.ui.toMain : t.ui.toAppendix,
                        onClick: () =>
                          modifierSlideParUid(slideActive._uid, { is_appendix: !slideActive.is_appendix }, true),
                      },
                      {
                        label: t.ui.deleteSlide,
                        danger: true,
                        separe: true,
                        disabled: storyboard.slides.length <= 1,
                        onClick: () => supprimerSlide(slideActive._uid),
                      },
                    ]}
                  />
                )}
              </div>
            </div>

            {chiffreOuvert && (
              <PanneauExplications
                slide={slideActive}
                chiffres={chiffres}
                ouvert={chiffreOuvert}
                saisir={explication?.saisir ?? true}
                onChoisir={(cle) => setExplication({ uid: slideActive._uid, cle, saisir: true })}
                onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                onClose={() => setExplication(null)}
              />
            )}

            {(slideActive.alerts?.length ?? 0) > 0 && (
              <div
                role="status"
                className="flex flex-col gap-2 rounded border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning-text"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{t.ui.checksTitle}</span>
                  <button
                    type="button"
                    className="nn-btn nn-btn-secondary h-8 px-3 text-[13px]"
                    onClick={() => modifierSlideParUid(slideActive._uid, { alerts: [] }, true)}
                  >
                    {t.ui.checksDismiss}
                  </button>
                </div>
                <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
                  {slideActive.alerts?.map((alerte, i) => (
                    <li key={i}>{alerte}</li>
                  ))}
                </ul>
              </div>
            )}

            {slideActive.source_excerpt && (
              <figure className="m-0 flex flex-col gap-1 rounded border border-line bg-surface px-4 py-3 text-sm">
                <figcaption className="text-[13px] text-ink-subtle">{t.ui.sourceExcerpt}</figcaption>
                <blockquote className="m-0 border-l-2 border-accent pl-3 italic text-ink">{slideActive.source_excerpt}</blockquote>
              </figure>
            )}

            {visuelSelectionne && (
              <ReglagesVisuel
                key={visuelSelectionne.id}
                visuel={visuelSelectionne}
                onChange={(v, avecHistorique) =>
                  changerVisuels(visuels.map((autre) => (autre.id === v.id ? v : autre)), avecHistorique)
                }
                onRetirer={() => changerVisuels(visuels.filter((v) => v.id !== visuelSelectionne.id), true)}
                onFermer={() => setVisuelActif(null)}
                onErreur={setErreur}
              />
            )}

            {visuelsOuverts && (
              <PanneauVisuels
                galerie={galerieImages}
                onFichier={(fichier) => void ajouterFichierImage(fichier)}
                onImage={ajouterImage}
                onSchema={(code) => ajouterVisuel({ kind: "diagram", code })}
                onFermer={() => setVisuelsOuverts(false)}
              />
            )}

            {slideActive.layout === "custom_visual" && customSvgOuvert[slideActive._uid] && (
              <EditeurCustomVisual
                uid={slideActive._uid}
                customSvg={slideActive.custom_svg ?? ""}
                imagePrompt={slideActive.image_prompt ?? ""}
                onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                onClose={() => setCustomSvgOuvert((prev) => ({ ...prev, [slideActive._uid]: false }))}
              />
            )}

            {LAYOUTS_TABLEAU.includes(slideActive.layout) && donneesOuvertes[slideActive._uid] && (
              <EditeurTableau
                slide={slideActive}
                onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                onClose={() => setDonneesOuvertes((prev) => ({ ...prev, [slideActive._uid]: false }))}
              />
            )}

            {LAYOUTS_CHART.includes(slideActive.layout) &&
              !LAYOUTS_TABLEAU.includes(slideActive.layout) &&
              donneesOuvertes[slideActive._uid] && (
              <EditeurChartData
                uid={slideActive._uid}
                slide={slideActive}
                onChange={(patch) => modifierSlideParUid(slideActive._uid, patch, false)}
                onClose={() => setDonneesOuvertes((prev) => ({ ...prev, [slideActive._uid]: false }))}
              />
            )}

            {slideActive.layout === "split_visual" && diagrammeOuvert[slideActive._uid] && (
              <EditeurDiagramme
                uid={slideActive._uid}
                code={slideActive.diagram_code ?? ""}
                onChange={(code) =>
                  modifierSlideParUid(slideActive._uid, { diagram_code: code || null, image_data: null }, false)
                }
                onClose={() => setDiagrammeOuvert((prev) => ({ ...prev, [slideActive._uid]: false }))}
              />
            )}

            {notesVisibles && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="notes-slide" className="text-[13px] font-medium text-ink-muted">
                  {t.ui.notesLabel(formaterDuree(estimerSecondesSlide(slideActive)))}
                </label>
                <ChampNotes
                  id="notes-slide"
                  placeholder={t.ui.notesPh}
                  value={slideActive.speaker_notes}
                  onChange={(v) => modifierSlideParUid(slideActive._uid, { speaker_notes: v }, false)}
                />
              </div>
            )}
          </div>
        )}

        {/* Panneau Apparence : palettes, thèmes, transition */}
        {apparenceOuverte && (
          <aside
            id="panneau-apparence"
            aria-labelledby="titre-apparence"
            className="nn-card flex flex-col gap-5 p-5 lg:w-[340px] lg:flex-none"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="titre-apparence" className="m-0 text-[19px] font-bold text-ink">
                {themeEnEdition ? (themeEnEdition.id ? t.themes.editorEditTitle : t.themes.editorNewTitle) : t.step2.appearance}
              </h2>
              <button
                type="button"
                className="nn-icon-btn"
                aria-label={t.ui.closePanel}
                onClick={() => setApparenceOuverte(false)}
              >
                <Icone nom="fermer" />
              </button>
            </div>

            {themeEnEdition ? (
              <EditeurThemePersonnalise
                theme={themeEnEdition}
                sauvegardeEnCours={sauvegardeThemeEnCours}
                onChange={(patch) => {
                  setThemeBrouillon((prev) => (prev ? { ...prev, ...patch } : prev));
                  setHtmlObsolete(true);
                }}
                onEnregistrer={() => void sauvegarderThemeBrouillon()}
                onFermer={() => {
                  setEditeurThemeOuvert(false);
                  setThemeBrouillon(null);
                  setHtmlObsolete(true);
                }}
                onErreur={setErreur}
              />
            ) : (
              <>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">{t.ui.animPreview}</span>
                  <button
                    type="button"
                    className="nn-btn nn-btn-secondary h-8 px-3 text-[13px]"
                    disabled={!apercuHtml}
                    onClick={rejouerApercu}
                  >
                    {t.ui.animReplay}
                  </button>
                </div>
                <div className="aspect-video w-full overflow-hidden rounded-md border border-line bg-surface-2">
                  {apercuHtml && (
                    <iframe
                      ref={apercuFrameRef}
                      title={t.ui.animPreview}
                      srcDoc={apercuHtml}
                      sandbox="allow-scripts"
                      tabIndex={-1}
                      className="pointer-events-none block h-full w-full border-0"
                      onLoad={rejouerApercu}
                    />
                  )}
                </div>
                <span className="text-[13px] text-ink-subtle">{t.ui.animPreviewHelp}</span>
              </div>

              <div className="flex flex-col gap-2.5 border-t border-line pt-4">
                <span className="text-sm font-bold text-ink">{t.ui.palette}</span>
                <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
                  {STYLES_DECK.map((s) => {
                    const actif = !themePersonnaliseActif && deckStyle === s.value;
                    const loc = t.styles[s.value];
                    return (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => selectionnerStyleIntegree(s.value)}
                        title={loc.description}
                        aria-pressed={actif}
                        className="flex cursor-pointer flex-col gap-1.5 border-0 bg-transparent p-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        <ApercuPalette style={s.value} accent={customAccent} actif={actif} />
                        <span className={`text-[13px] ${actif ? "font-medium text-accent" : "text-ink-muted"}`}>
                          {loc.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {!themePersonnaliseActif && deckStyle === "corporate" && (
                  <label htmlFor="brand-accent-picker" className="flex items-center gap-2 text-sm text-ink">
                    <input
                      id="brand-accent-picker"
                      type="color"
                      value={customAccent}
                      onChange={(e) => {
                        setCustomAccent(e.target.value.toUpperCase());
                        setHtmlObsolete(true);
                      }}
                      className="h-8 w-10 cursor-pointer rounded border border-line-strong bg-transparent p-0.5"
                    />
                    {t.ui.brandColor}
                  </label>
                )}
              </div>

              <SectionThemesPersonnalises
                themes={customThemes}
                activeThemeId={themePersonnaliseActif?.id ?? null}
                suppressionThemeId={suppressionThemeId}
                onSelect={selectionnerThemePersonnalise}
                onNouveau={ouvrirNouveauTheme}
                onModifier={ouvrirEditionTheme}
                onSupprimer={(theme) => void supprimerThemePersonnalise(theme)}
              />

              <div className="flex flex-col gap-3 border-t border-line pt-4">
                <span className="text-sm font-bold text-ink">{t.footer.title}</span>
                <label className="flex flex-col gap-1.5 text-[13px] text-ink">
                  {t.footer.textLabel}
                  <input
                    type="text"
                    className="nn-input"
                    maxLength={120}
                    placeholder={t.footer.textPh}
                    value={footerText}
                    onChange={(e) => modifierPiedDePage({ texte: e.target.value })}
                  />
                </label>
                <div role="group" aria-label={t.footer.imageLabel} className="flex flex-col gap-1.5">
                  <span className="text-[13px] text-ink">{t.footer.imageLabel}</span>
                  <ChampImage
                    image={footerImage}
                    onChange={(image) => modifierPiedDePage({ image })}
                    onErreur={setErreur}
                  />
                </div>
                <span className="text-[13px] text-ink-subtle">
                  {t.footer.help}
                  {themePersonnaliseActif?.logo_data_url && !footerImage ? ` ${t.footer.themeLogo}` : ""}
                </span>
              </div>

              <div className="flex flex-col gap-3 border-t border-line pt-4">
                <label htmlFor="deck-transition" className="flex flex-col gap-1.5 text-sm font-bold text-ink">
                  {t.ui.transition}
                  <select
                    id="deck-transition"
                    className="nn-input font-normal"
                    value={deckTransition}
                    onChange={(e) => {
                      setDeckTransition(e.target.value as DeckTransition);
                      setHtmlObsolete(true);
                    }}
                  >
                    {TRANSITIONS_DECK.map((tr) => (
                      <option key={tr.value} value={tr.value}>
                        {t.transitions[tr.value]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="nn-check">
                  <input
                    type="checkbox"
                    checked={progressiveReveal}
                    onChange={(e) => {
                      setProgressiveReveal(e.target.checked);
                      setHtmlObsolete(true);
                    }}
                  />
                  <span>{t.ui.reveal}</span>
                </label>
              </div>
              </>
            )}
          </aside>
        )}
      </div>
    </section>
  );
};
