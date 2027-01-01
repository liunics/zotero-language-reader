const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

(async () => {
    let calls = [], language = "zh-CN", filePath = "C:/资料/论文 A.pdf";
    let safe = true, executable = false, directory = false, metadataError = false;
    let handler = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
    let nativeLanguages = "", altToExternal = false, metadataReads = 0;
    const item = { id: 42, libraryID: 1, parentItemID: 90,
        isPDFAttachment: () => true, getFilePathAsync: async () => filePath };
    const original = async (...args) => { calls.push(["original", handler, ...args]); return "native"; };
    const target = { open: original, canLaunch: () => safe };
    const Zotero = {
        FileHandlers: target, locale: "zh-CN", Prefs: {get: key => { if(key === "language-reader.nativeLanguages") return nativeLanguages; if(key === "language-reader.altToExternal") return altToExternal; assert.equal(key, "fileHandler.pdf"); return handler; }}, Items: { getAsync: async () => {
            metadataReads++;
            if (metadataError) throw Error("metadata unavailable");
            return { getField: field => { assert.equal(field, "language"); return language; } };
        }},
        Reader: { open: async (...args) => calls.push(["reader", ...args]) },
        File: { pathToFile: () => ({ isDirectory: () => directory, isExecutable: () => executable }) },
        launchFile: p => calls.push(["external", p]), debug() {}, logError() {}
    };
    const paneOpen = async function (ids, event, noLocate, extra) {
        await Promise.resolve(); // Native viewAttachment passes the location after awaits.
        if (ids === -1) return false; // missing file, no FileHandlers call
        return target.open(item, { location: extra?.location, openInWindow: !!event?.shiftKey });
    };
    const window = { ZoteroPane: { viewAttachment: paneOpen }};
    Zotero.getMainWindows = () => [window];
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
    // Two modes, with mouse intent attached only to the exact invocation.
    const pane = window.ZoteroPane;
    const plain = {type:"dblclick",button:0,altKey:false};
    const alt = {...plain,altKey:true};
    const loc = {pageIndex:3};
    language="zh"; calls=[]; await pane.viewAttachment(42,alt,false); assert.equal(calls[0][0],"reader");
    language="en"; calls=[]; await pane.viewAttachment(42,plain,false); assert.equal(calls[0][0],"original");
    altToExternal=true; const before=metadataReads;
    for (language of ["zh","en","und",null]) {
        calls=[]; await pane.viewAttachment(42,plain,false); assert.equal(calls[0][0],"reader");
        calls=[]; await pane.viewAttachment(42,alt,false,{location:loc});
        assert.equal(calls[0][0],"original"); assert.equal(calls[0][3].location,loc);
    }
    assert.equal(metadataReads,before);
    // The actual mouse gesture matters: keydown, single click and combined modifiers
    // remain internal, as do direct attachment calls without an intent.
    for (const event of [{...alt,type:"click"}, {...alt,type:"keydown"}, {...alt,button:1}, {...alt,ctrlKey:true}, {...alt,metaKey:true}, {...alt,shiftKey:true}, null]) {
        calls=[]; await pane.viewAttachment(42,event,false); assert.equal(calls[0][0],"reader");
    }
    calls=[]; await pane.viewAttachment(-1,alt,false);
    await target.open(item); assert.equal(calls.length,1); assert.equal(calls[0][0],"reader");
    calls=[]; await Promise.all([pane.viewAttachment(42,alt,false),pane.viewAttachment(42,plain,false)]);
    assert.deepEqual(calls.map(c=>c[0]).sort(),["original","reader"]);
    calls=[]; executable=true; assert.equal(await pane.viewAttachment(42,alt,false),false);
    assert.equal(calls.length,0); executable=false;
    const second = {ZoteroPane:{viewAttachment:paneOpen}};
    context.onMainWindowLoad({window:second});
    calls=[]; await second.ZoteroPane.viewAttachment(42,alt,false); assert.equal(calls[0][0],"original");
    context.onMainWindowUnload({window:second}); assert.equal(second.ZoteroPane.viewAttachment,paneOpen);
    altToExternal=false; language="en"; calls=[];
    await pane.viewAttachment(42,plain,false); assert.equal(calls[0][0],"original");
    context.shutdown(); assert.equal(target.open, original);
    assert.equal(pane.viewAttachment,paneOpen);
    context.startup(); const inner=target.open; const outer=(...args)=>inner.apply(target,args);
    target.open=outer; context.shutdown(); assert.equal(target.open, outer);
    assert.equal(await target.open(item), "native");
    Zotero.FileHandlers=null; context.startup(); context.shutdown();
    console.log("PASS: auto language routing; manual Alt + double-click mode with no metadata reads; isolated concurrent intent; location preservation; lifecycle and launch safety.");
})().catch(err => { console.error(err); process.exit(1); });
