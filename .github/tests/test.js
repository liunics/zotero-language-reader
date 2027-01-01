const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

(async () => {
    let calls = [], language = "zh-CN", filePath = "C:/资料/论文 A.pdf";
    let safe = true, executable = false, directory = false, metadataError = false;
    let handler = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
    let nativeLanguages = "";
    const item = { id: 42, libraryID: 1, parentItemID: 90,
        isPDFAttachment: () => true, getFilePathAsync: async () => filePath };
    const original = async (...args) => { calls.push(["original", handler, ...args]); return "native"; };
    const target = { open: original, canLaunch: () => safe };
    const Zotero = {
        FileHandlers: target, locale: "zh-CN", Prefs: {get: key => { if(key === "language-reader.nativeLanguages") return nativeLanguages; assert.equal(key, "fileHandler.pdf"); return handler; }}, Items: { getAsync: async () => {
            if (metadataError) throw Error("metadata unavailable");
            return { getField: field => { assert.equal(field, "language"); return language; } };
        }},
        Reader: { open: async (...args) => calls.push(["reader", ...args]) },
        File: { pathToFile: () => ({ isDirectory: () => directory, isExecutable: () => executable }) },
        launchFile: p => calls.push(["external", p]), debug() {}, logError() {}
    };
    const context = vm.createContext({ Zotero });
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../../bootstrap.js"), "utf8"), context);
    context.startup();
    const wrapped = target.open;
    context.startup();
    assert.equal(target.open, wrapped);
    for (const value of ["zh", "zh-CN", "zh-Hant", "zh_Hans_CN", "ZH-tw", "chi", "zho", "cmn", "中文", "简体中文", "繁體中文", "Chinese", "Chinese (Traditional)", " Chinese (Simplified) "]) {
        language = value; calls = [];
        assert.equal(await target.open(item, {openInWindow:true, location:{pageIndex:3}}), true);
        assert.equal(calls.length, 1); assert.equal(calls[0][0], "reader");
        assert.equal(calls[0][1], 42); assert.equal(calls[0][2].pageIndex, 3);
        assert.equal(calls[0][3].allowDuplicate, true);
    }
    for (const value of ["en", "eng", "ja", "ko", "fr-FR", "de", "es"]) {
        language = value; calls = []; assert.equal(await target.open(item), "native");
        assert.equal(calls[0][0], "original"); assert.equal(calls[0][1], handler);
    }
    for (const value of ["", undefined, null, "und", "unknown", "zz", "qaa", "mul", "mis", "zxx", "Chinese English", "en;ja", "zhnot", "n/a"]) {
        language = value; calls = [];
        assert.equal(await target.open(item), true);
        assert.equal(calls[0][0], "reader");
    }
    calls=[]; await target.open({...item, parentItemID:null}); assert.equal(calls[0][0], "reader");
    // Language normalization and actual routing with different Zotero UI locales.
    const matches = [
      ["en-US", "eng"], ["en-GB", "English"], ["fr-FR", "fre"], ["fr-CA", "Français"],
      ["de-DE", "ger"], ["de-AT", "Deutsch"], ["ja-JP", "jpn"], ["ja-JP", "日本語"],
      ["ko-KR", "kor"], ["ko-KR", "한국어"], ["pt-BR", "pt-PT"], ["es-ES", "Spanish"],
      ["ar", "العربية"], ["ru-RU", "rus"], ["hi-IN", "hin"], ["nl-NL", "dut"],
      ["zh-TW", "中文（简体）"], ["zh-Hans", "yue"], ["zh-CN", "中文 (繁體)"]
    ];
    for (const [locale, value] of matches) {
        Zotero.locale = locale; language = value; calls = [];
        assert.equal(await target.open(item), true);
        assert.equal(calls[0][0], "reader", locale + " / " + value);
        language = locale.startsWith("ja") ? "en" : "ja"; calls = [];
        assert.equal(await target.open(item), "native");
        assert.equal(calls[0][0], "original", locale + " / " + language);
    }
    // Override replaces the locale, accepts canonical aliases and multiple selections.
    Zotero.locale = "ja-JP"; nativeLanguages = " zh_CN, eng； Français ; invalid-value";
    for (const value of ["zh-Hant", "en-GB", "fre"]) {
        language=value; calls=[]; assert.equal(await target.open(item),true);
        assert.equal(calls[0][0],"reader");
    }
    language="ja"; calls=[]; assert.equal(await target.open(item),"native");
    nativeLanguages="invalid-value"; calls=[]; assert.equal(await target.open(item),true);
    assert.equal(calls[0][0],"reader"); // all invalid override -> UI language
    nativeLanguages=""; Zotero.locale=undefined; language="fr"; calls=[];
    assert.equal(await target.open(item),true); assert.equal(calls[0][0],"reader");
    Zotero.locale="zh-CN";
    // Setting changes are read live; no restart needed for hidden preference.
    nativeLanguages="en"; language="zh"; calls=[];
    assert.equal(await target.open(item),"native");
    nativeLanguages=""; calls=[]; assert.equal(await target.open(item),true);
    assert.equal(calls[0][0],"reader");
    const edge = handler;
    for (const choice of ["D:/Apps/SumatraPDF.exe", "system", "", edge]) {
        handler = choice; language = "en"; calls = [];
        const params = {location:{pageIndex:3}, openInWindow:true};
        assert.equal(await target.open(item, params), "native");
        assert.equal(calls[0][1], choice);
        assert.equal(calls[0][3], params);
        language = "zh"; calls = [];
        assert.equal(await target.open(item, params), true);
        assert.equal(calls[0][0], "reader");
    }
    calls=[]; assert.equal(await target.open({...item,isPDFAttachment:()=>false}), "native");
    filePath=false; calls=[]; assert.equal(await target.open(item), "native"); filePath="C:/资料/论文 A.pdf";
    metadataError=true; calls=[]; assert.equal(await target.open(item), true); assert.equal(calls[0][0],"reader"); metadataError=false;
    language="en"; safe=false; calls=[]; assert.equal(await target.open(item,{fromLink:true}), false); assert.equal(calls.length, 0);
    safe=true; executable=true; assert.equal(await target.open(item), false); executable=false;
    directory=true; assert.equal(await target.open(item), false); directory=false;
    delete target.canLaunch; calls=[]; assert.equal(await target.open(item), "native"); assert.equal(calls[0][0], "original");
    context.shutdown(); assert.equal(target.open, original);
    context.startup(); const inner=target.open; const outer=(...args)=>inner.apply(target,args);
    target.open=outer; context.shutdown(); assert.equal(target.open, outer);
    assert.equal(await target.open(item), "native");
    Zotero.FileHandlers=null; context.startup(); context.shutdown();
    console.log("PASS: locale-based routing, standard and named languages, unknowns, multi-language override and live changes, configured PDF viewer delegation, standalone PDFs, non-PDF delegation, missing file, metadata failure, launch safety, lifecycle.");
})().catch(err => { console.error(err); process.exit(1); });
