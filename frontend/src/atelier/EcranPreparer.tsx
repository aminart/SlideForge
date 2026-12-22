import React from "react";
import { ADRESSES, AUDIENCES, DUREE_MAX, DUREE_MIN, DUREES, LANGUES_SLIDES, SLIDES_MAX, SLIDES_MIN, STYLES_DECK } from "../outils";
import { BarreChargement } from "../BarreChargement";
import { ChoixModele } from "./ChoixModele";
import { Icone, MessagesAtelier } from "./Petits";
import { type Atelier } from "./useAtelier";
import { type DeckStyle } from "../SlideCanvas";
import { type ThemeMode, MODES_THEME } from "../types";

/** Écran « Préparer » : document, audience, durée et options. */
export const EcranPreparer: React.FC<{ a: Atelier }> = ({ a }) => {
  const {
    ia,
    t,
    markdown,
    setMarkdown,
    extractionInfo,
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
    pileUndo,
    setHtmlObsolete,
    deckStyle,
    setDeckStyle,
    extractionEnCours,
    storyboardEnCours,
    etapeGeneration,
    erreur,
    setErreur,
    toastInfo,
    setToastInfo,
    inputDocumentRef,
    inputProjetRef,
    annulerAction,
    annulerRequeteEnCours,
    choisirDuree,
    extraireFichier,
    genererSlides,
    ouvrirProjetJson,
    chargementActif,
  } = a;
  const dureeProposee = DUREES.some((d) => d.value === durationMinutes);
  const [dureeAutre, setDureeAutre] = React.useState(!dureeProposee);
  const [saisieDuree, setSaisieDuree] = React.useState(String(durationMinutes));
  React.useEffect(() => {
    if (!dureeProposee) setDureeAutre(true);
    setSaisieDuree(String(durationMinutes));
  }, [durationMinutes, dureeProposee]);
  return (
    <section className="mx-auto flex w-full max-w-[640px] flex-col gap-8">
      <div className="nn-page-head">
        <div>
          <h1 className="nn-page-title">{t.ui.prepTitle}</h1>
          <p className="nn-page-subtitle">{t.ui.prepSubtitle}</p>
        </div>
        <a className="nn-btn nn-btn-secondary" href={ADRESSES.presentations}>
          {t.nav.presentations}
        </a>
      </div>

      <MessagesAtelier
        erreur={erreur}
        onFermerErreur={() => setErreur(null)}
        toast={toastInfo}
        peutAnnuler={pileUndo.length > 0}
        onAnnuler={annulerAction}
        onFermerToast={() => setToastInfo(null)}
      />

      {/* Document : zone de dépôt, ou une ligne une fois chargé */}
      {extractionInfo || markdown.trim() || texteSourceVisible ? (
        <div className="flex flex-col gap-3">
          <div className="nn-card flex flex-wrap items-center gap-4 px-5 py-4">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Icone nom="fichier" taille={22} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-medium text-ink">
                {extractionEnCours ? t.ui.extracting : extractionInfo?.filename ?? t.ui.pastedText}
              </span>
              <span className="text-[13px] text-ink-subtle">
                {t.ui.docStats(
                  markdown.trim() ? markdown.trim().split(/\s+/).length : 0,
                  extractionInfo?.imagesCount ?? 0,
                )}
              </span>
            </div>
            <button
              type="button"
              className="nn-btn nn-btn-secondary"
              aria-expanded={texteSourceVisible}
              onClick={() => setTexteSourceVisible((v) => !v)}
            >
              {texteSourceVisible ? t.ui.hideText : t.ui.showText}
            </button>
            <button
              type="button"
              className="nn-btn nn-btn-secondary"
              disabled={extractionEnCours}
              onClick={() => inputDocumentRef.current?.click()}
            >
              {t.ui.changeDoc}
            </button>
          </div>
          {texteSourceVisible && (
            <textarea
              aria-label={t.ui.sourceTextAria}
              className="nn-input min-h-[220px] py-2.5 font-mono text-[13px]"
              placeholder={t.ui.pastePlaceholder}
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
            />
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setGlisserDocument(true);
          }}
          onDragLeave={() => setGlisserDocument(false)}
          onDrop={(e) => {
            e.preventDefault();
            setGlisserDocument(false);
            const fichier = e.dataTransfer.files?.[0];
            if (!fichier) return;
            if (fichier.name.toLowerCase().endsWith(".json")) {
              void ouvrirProjetJson(fichier);
            } else {
              void extraireFichier(fichier);
            }
          }}
          className={`flex flex-col items-center justify-center gap-3 rounded-[14px] border-2 border-dashed px-6 py-10 text-center transition-colors ${
            glisserDocument ? "border-accent bg-accent-soft" : "border-line-dashed bg-surface"
          }`}
        >
          <p className="m-0 text-base font-medium text-ink">
            {extractionEnCours ? t.ui.extracting : t.ui.dropPrompt}
          </p>
          <p className="m-0 text-[13px] text-ink-subtle">{t.ui.dropFormats}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              className="nn-btn nn-btn-secondary"
              disabled={extractionEnCours}
              onClick={() => inputDocumentRef.current?.click()}
            >
              {t.ui.chooseDoc}
            </button>
            <button type="button" className="nn-btn nn-btn-soft" onClick={() => setTexteSourceVisible(true)}>
              {t.ui.pasteText}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <span id="choix-audience" className="text-[15px] font-bold text-ink">
          {t.ui.forWhom}
        </span>
        <div
          className="nn-segmented h-11 w-full [&>button]:flex-1 [&>button]:text-[15px]"
          role="group"
          aria-labelledby="choix-audience"
        >
          {AUDIENCES.map((a) => (
            <button
              key={a.value}
              type="button"
              aria-pressed={audiencePreset === a.value}
              onClick={() => setAudiencePreset(a.value)}
            >
              {t.ui.audiences[a.value]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <span id="choix-duree" className="text-[15px] font-bold text-ink">
          {t.ui.howLong}
        </span>
        <div
          className="nn-segmented h-11 w-full [&>button]:flex-1 [&>button]:text-[15px]"
          role="group"
          aria-labelledby="choix-duree"
        >
          {DUREES.map((d) => (
            <button
              key={d.value}
              type="button"
              aria-pressed={!dureeAutre && durationMinutes === d.value}
              onClick={() => {
                setDureeAutre(false);
                choisirDuree(d.value);
              }}
            >
              {t.durations[d.value]}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={dureeAutre}
            aria-controls="duree-libre"
            onClick={() => setDureeAutre(true)}
          >
            {t.ui.customDuration}
          </button>
        </div>
        {dureeAutre && (
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="duree-libre" className="text-sm font-medium text-ink">
              {t.ui.customDurationLabel}
            </label>
            <input
              id="duree-libre"
              type="number"
              inputMode="numeric"
              min={DUREE_MIN}
              max={DUREE_MAX}
              step={1}
              className="nn-input w-28"
              aria-describedby="duree-libre-aide"
              value={saisieDuree}
              onChange={(e) => {
                setSaisieDuree(e.target.value);
                const minutes = Number(e.target.value);
                if (Number.isInteger(minutes) && minutes >= DUREE_MIN && minutes <= DUREE_MAX) choisirDuree(minutes);
              }}
              onBlur={() => setSaisieDuree(String(durationMinutes))}
            />
            <span id="duree-libre-aide" className="text-[13px] text-ink-subtle">
              {t.ui.customDurationHelp}
            </span>
          </div>
        )}
        <span className="text-[13px] text-ink-subtle">{t.ui.aboutSlides(nbSlides)}</span>
      </div>

      <div className="flex flex-col gap-2.5">
        <span id="choix-langue" className="text-[15px] font-bold text-ink">
          {t.ui.whichLanguage}
        </span>
        <div
          className="nn-segmented h-11 w-full [&>button]:flex-1 [&>button]:text-[15px]"
          role="group"
          aria-labelledby="choix-langue"
        >
          {LANGUES_SLIDES.map((l) => (
            <button
              key={l.value}
              type="button"
              lang={l.value}
              aria-pressed={langueSlides === l.value}
              onClick={() => setLangueChoisie(l.value)}
            >
              {l.label}
            </button>
          ))}
        </div>
        <span className="text-[13px] text-ink-subtle">{t.ui.languageHelp}</span>
      </div>

      <div className="flex flex-col gap-2.5">
        <label htmlFor="consigne-supplementaire" className="text-[15px] font-bold text-ink">
          {t.ui.extraInstructionsLabel}
        </label>
        <textarea
          id="consigne-supplementaire"
          className="nn-input min-h-[88px] py-2.5 text-[15px]"
          maxLength={2000}
          aria-describedby="consigne-supplementaire-aide"
          placeholder={t.ui.extraInstructionsPlaceholder}
          value={consigneSupplementaire}
          onChange={(e) => setConsigneSupplementaire(e.target.value)}
        />
        <span id="consigne-supplementaire-aide" className="text-[13px] text-ink-subtle">
          {t.ui.extraInstructionsHelp}
        </span>
      </div>

      <div className="flex flex-col gap-4">
        <button
          type="button"
          aria-expanded={optionsOuvertes}
          aria-controls="options-generation"
          className="flex min-h-[44px] items-center gap-2 self-start border-0 bg-transparent p-0 text-sm font-medium text-accent"
          onClick={() => setOptionsOuvertes((v) => !v)}
        >
          <Icone nom={optionsOuvertes ? "chevronBas" : "chevronDroite"} taille={16} />
          {t.ui.moreOptions}
        </button>
        {optionsOuvertes && (
          <div id="options-generation" className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="titre-souhaite" className="text-sm font-medium text-ink">
                {t.ui.titleLabel}
              </label>
              <input
                id="titre-souhaite"
                type="text"
                className="nn-input"
                value={titreSouhaite}
                onChange={(e) => setTitreSouhaite(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="public-cible" className="text-sm font-medium text-ink">
                {t.ui.audienceNoteLabel}
              </label>
              <input
                id="public-cible"
                type="text"
                className="nn-input"
                aria-describedby="public-cible-aide"
                value={publicCible}
                onChange={(e) => setPublicCible(e.target.value)}
              />
              <span id="public-cible-aide" className="text-[13px] text-ink-subtle">
                {t.ui.audienceNoteHelp}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="theme-initial" className="text-sm font-medium text-ink">
                {t.ui.paletteLabel}
              </label>
              <select
                id="theme-initial"
                className="nn-input"
                value={deckStyle}
                onChange={(e) => {
                  setDeckStyle(e.target.value as DeckStyle);
                  setHtmlObsolete(true);
                }}
              >
                {STYLES_DECK.map((s) => (
                  <option key={s.value} value={s.value}>
                    {t.styles[s.value].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="nb-slides" className="text-sm font-medium text-ink">
                {t.ui.slideCountLabel(nbSlides)}
              </label>
              <input
                id="nb-slides"
                type="range"
                min={SLIDES_MIN}
                max={SLIDES_MAX}
                value={nbSlides}
                onChange={(e) => setNbSlides(Number(e.target.value))}
                className="mt-3 w-full accent-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="rythme-themes" className="text-sm font-medium text-ink">
                {t.ui.rhythmLabel}
              </label>
              <select
                id="rythme-themes"
                className="nn-input"
                aria-describedby="rythme-themes-aide"
                value={themeMode}
                onChange={(e) => setThemeMode(e.target.value as ThemeMode)}
              >
                {MODES_THEME.map((mode) => (
                  <option key={mode} value={mode}>
                    {t.ui.rhythmOptions[mode]}
                  </option>
                ))}
              </select>
              <span id="rythme-themes-aide" className="text-[13px] text-ink-subtle">
                {t.ui.rhythmHelp}
              </span>
            </div>
            <label className="nn-check sm:col-span-2">
              <input
                type="checkbox"
                checked={includeAppendix}
                onChange={(e) => setIncludeAppendix(e.target.checked)}
              />
              <span>{t.ui.appendixOption}</span>
            </label>
          </div>
        )}
      </div>

      <ChoixModele a={a} />

      {ia && !ia.configure && (
        <p className="m-0 rounded border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning-text">
          {ia.modeles?.length ? t.step1.aiChoose : t.step1.aiWarning}
        </p>
      )}

      {(chargementActif === "extraction" || chargementActif === "storyboard") && (
        <BarreChargement
          mode={chargementActif}
          etape={chargementActif === "storyboard" ? etapeGeneration : null}
          modeleIA={ia?.configure ? ia.modele : undefined}
          onCancel={annulerRequeteEnCours}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <button
          type="button"
          className="min-h-[44px] border-0 bg-transparent p-0 text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline"
          onClick={() => inputProjetRef.current?.click()}
        >
          {t.ui.openProject}
        </button>
        <button
          type="button"
          className="nn-btn nn-btn-primary min-h-[48px] px-7"
          disabled={storyboardEnCours || extractionEnCours || !markdown.trim()}
          onClick={() => void genererSlides()}
        >
          {storyboardEnCours ? t.ui.creating : t.ui.create}
        </button>
      </div>
    </section>
  );
};
