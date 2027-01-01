/* Language Reader for Zotero — independent implementation, no dependencies. */
"use strict";

var patch = null;

// Use the runtime's BCP 47 canonicalization and CLDR language names.
// Catalogue spellings that aren't BCP 47 tags are handled by a small alias map.
const aliases = new Map(Object.entries({
    "chinese": "zh", "mandarin": "zh", "mandarin chinese": "zh",
    "simplified chinese": "zh", "traditional chinese": "zh",
    "chinese (simplified)": "zh", "chinese (traditional)": "zh",
    "chinese (china)": "zh", "chinese (taiwan)": "zh", "chinese (hong kong)": "zh",
    "中文": "zh", "汉语": "zh", "漢語": "zh", "华语": "zh", "華語": "zh",
    "简体中文": "zh", "簡體中文": "zh", "繁体中文": "zh", "繁體中文": "zh",
    "中文(简体)": "zh", "中文(簡體)": "zh", "中文(繁体)": "zh", "中文(繁體)": "zh",
    "简体": "zh", "簡體": "zh", "繁体": "zh", "繁體": "zh",
    "cantonese": "zh", "粤语": "zh", "粵語": "zh",
    "english": "en", "英语": "en", "英語": "en", "英文": "en",
    "english (us)": "en", "english (uk)": "en",
    "japanese": "ja", "日本語": "ja", "日语": "ja", "日語": "ja",
    "korean": "ko", "한국어": "ko", "朝鮮語": "ko", "韩语": "ko", "韓語": "ko",
    "german": "de", "deutsch": "de", "德语": "de", "德語": "de",
    "french": "fr", "français": "fr", "法语": "fr", "法語": "fr",
    "spanish": "es", "español": "es", "西班牙语": "es", "西班牙語": "es",
    "portuguese": "pt", "português": "pt",
    "italian": "it", "italiano": "it",
    "russian": "ru", "русский": "ru", "俄语": "ru", "俄語": "ru",
    "arabic": "ar", "العربية": "ar",
    "hindi": "hi", "हिन्दी": "hi", "हिंदी": "hi",
    "dutch": "nl", "nederlands": "nl",
    "polish": "pl", "polski": "pl",
    "turkish": "tr", "türkçe": "tr",
    "ukrainian": "uk", "українська": "uk",
    "persian": "fa", "farsi": "fa", "فارسی": "fa",
    "hebrew": "he", "עברית": "he",
    "greek": "el", "ελληνικά": "el",
    "vietnamese": "vi", "tiếng việt": "vi",
    "thai": "th", "ไทย": "th",
    "indonesian": "id", "bahasa indonesia": "id",
    "swedish": "sv", "svenska": "sv",
    "danish": "da", "dansk": "da",
    "finnish": "fi", "suomi": "fi",
    "norwegian": "no", "norsk": "no",
    "czech": "cs", "čeština": "cs",
    "romanian": "ro", "română": "ro",
    "hungarian": "hu", "magyar": "hu",
    "bengali": "bn", "বাংলা": "bn"
}));
const chineseVarieties = new Set(["cmn", "yue", "wuu", "nan", "hak", "gan", "hsn"]);
const nonLanguageCodes = new Set(["und", "mul", "mis", "zxx"]);
const languageNames = new Intl.DisplayNames(["en"], {type: "language", fallback: "none"});
const nativePref = "language-reader.nativeLanguages";
const altPref = "language-reader.altToExternal";

function normalizeLanguage(value) {
    if (typeof value !== "string") return null;
    let code = value.normalize("NFKC").trim().toLowerCase()
        .replace(/\s+/g, " ").replace(/_/g, "-");
    if (!code) return null;
    code = aliases.get(code) ?? aliases.get(code.replace(/\s+\(/g, "(")) ?? code;
    try {
        const base = new Intl.Locale(code).language;
        if (!base || nonLanguageCodes.has(base)) return null;
        if (chineseVarieties.has(base)) return "zh";
        // Intl.Locale alone accepts some syntactically valid but unassigned tags.
        // DisplayNames with fallback:none rejects those unknown to the runtime.
        return languageNames.of(base) ? base : null;
    } catch (_) {
        return null;
    }
}

function getNativeLanguages() {
    const override = Zotero.Prefs.get(nativePref);
    const configured = typeof override === "string"
        ? override.normalize("NFKC").split(/[,;、]/).map(normalizeLanguage).filter(Boolean)
        : [];
    if (configured.length) return new Set(configured);
    const locale = normalizeLanguage(Zotero.locale);
    return new Set(locale ? [locale] : []);
}

function debug(message) {
    Zotero.debug("[Language Reader] " + message);
}

function manualMode() {
    return Zotero.Prefs.get(altPref) === true;
}

// Zotero's native viewAttachment carries extraData.location to FileHandlers.open.
// Tag only this invocation with a private, weakly held marker; do not track a
// global keyboard state or bypass Zotero's sync, missing-file, or MIME checks.
function attachPane(state, window) {
    const pane = window?.ZoteroPane_Local || window?.ZoteroPane;
    if (!pane || typeof pane.viewAttachment !== "function" || state.panes.has(pane)) return;
    const original = pane.viewAttachment;
    const wrapper = function (itemIDs, event, noLocateOnMissing, extraData) {
        if (!state.active || !manualMode() || event?.altKey !== true
            || event.type !== "dblclick" || event.button !== 0
            || event.ctrlKey || event.metaKey || event.shiftKey) {
            return original.apply(this, arguments);
        }
        const location = extraData?.location;
        const marker = { ...location };
        state.intents.set(marker, { location });
        let result;
        try {
            result = original.call(this, itemIDs, event, noLocateOnMissing, { ...extraData, location: marker });
        } catch (error) {
            state.intents.delete(marker);
            throw error;
        }
        return Promise.resolve(result).finally(() => state.intents.delete(marker));
    };
    pane.viewAttachment = wrapper;
    state.panes.set(pane, { original, wrapper });
}

function detachPane(state, pane) {
    const entry = state.panes.get(pane);
    if (!entry) return;
    if (pane.viewAttachment === entry.wrapper) pane.viewAttachment = entry.original;
    state.panes.delete(pane);
}

function onMainWindowLoad({ window }) {
    if (patch?.active) attachPane(patch, window);
}

function onMainWindowUnload({ window }) {
    if (patch) detachPane(patch, window?.ZoteroPane_Local || window?.ZoteroPane);
}

function startup() {
    if (patch) return;
    const target = Zotero.FileHandlers;
    if (!target || typeof target.open !== "function") {
        debug("Unsupported FileHandlers API; no changes made.");
        return;
    }
    const state = { target, original: target.open, active: true, wrapper: null,
        panes: new Map(), intents: new WeakMap() };
    state.wrapper = async function (item, params) {
        const intent = params?.location ? state.intents.get(params.location) : undefined;
        if (intent) params = { ...params, location: intent.location };
        const args = intent ? [item, params, ...Array.prototype.slice.call(arguments, 2)] : arguments;
        const original = () => state.original.apply(this, args);
        if (!state.active || !item?.isPDFAttachment?.()) return original();

        // Manual mode bypasses language metadata entirely. A marked Alt +
        // double-click uses Zotero's configured external viewer; otherwise internal.
        let useInternal = !intent;
        if (!manualMode()) {
            let documentLanguage = null;
            try {
                const parent = item.parentItemID
                    ? await Zotero.Items.getAsync(item.parentItemID) : null;
                documentLanguage = normalizeLanguage(parent?.getField("language"));
            } catch (error) {
                Zotero.logError(error);
            }
            let nativeLanguages;
            try {
                nativeLanguages = getNativeLanguages();
            } catch (error) {
                Zotero.logError(error);
                nativeLanguages = new Set();
            }
            useInternal = !documentLanguage || !nativeLanguages.size || nativeLanguages.has(documentLanguage);
        }
        if (!state.active) return original();

        const path = await item.getFilePathAsync();
        if (!state.active) return original();
        if (!path) return original();

        if (useInternal) {
            // Keep Zotero's page location and tab/window behavior.
            const openInWindow = params?.openInWindow ?? false;
            await Zotero.Reader.open(item.id, params?.location, {
                openInWindow,
                allowDuplicate: openInWindow,
                window: params?.window
            });
        } else {
            // Let Zotero's own fileHandler.pdf preference choose the application.
            // With "Zotero" selected, the native behavior remains internal.
            // Choosing a custom app (or explicitly choosing system default)
            // uses Zotero's native external-launch and page handling.
            const handler = Zotero.Prefs.get("fileHandler.pdf");
            if (handler) {
                const file = Zotero.File.pathToFile(path);
                if (file.isDirectory() || file.isExecutable()) {
                    debug("Refused to launch a directory or executable.");
                    return false;
                }
                if (params?.fromLink &&
                    typeof state.target.canLaunch === "function" &&
                    !state.target.canLaunch(path, {
                        libraryID: item.libraryID,
                        fromLink: true,
                        window: params?.window
                    })) return false;
            } else {
                debug("No external PDF viewer selected; using Zotero's current PDF preference.");
            }
            return original();
        }
        return true;
    };
    target.open = state.wrapper;
    patch = state;
    for (const window of Zotero.getMainWindows?.() || []) attachPane(state, window);
    debug("Enabled.");
}

function shutdown() {
    if (!patch) return;
    patch.active = false;
    for (const pane of patch.panes.keys()) detachPane(patch, pane);
    // If another plugin wrapped our function, don't destroy its wrapper.
    if (patch.target.open === patch.wrapper) patch.target.open = patch.original;
    patch = null;
    debug("Disabled.");
}

function install() {}
function uninstall() { shutdown(); }
