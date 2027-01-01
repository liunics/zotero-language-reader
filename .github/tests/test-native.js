/* Integration-style test with actual upstream Zotero FileHandlers source
 * and mocked platform APIs. Usage: node .github/tests/test-native.js /path/to/fileHandlers.js [/path/to/zoteroPane.js]
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

(async () => {
    assert.ok(process.argv[2], "Provide Zotero FileHandlers source path");
    let handler = "", language = "en", calls = [], override = "", altToExternal = false;
    const pdf = "C:/资料/论文 A.pdf";
    const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
    const sys = "C:/Apps/SystemPDF.exe";
    const pane = { collectionsView:{editable:true} };
    const window = {ZoteroPane:pane};
    const item = {id:1, parentItemID:2, libraryID:1, attachmentReaderType:"pdf",
        attachmentContentType:"application/pdf", isPDFAttachment:() => true,
        isAttachment:()=>true, isRegularItem:()=>false, isNote:()=>false, isStoredFileAttachment:()=>true,
        getFilePath:()=>pdf, getFilePathAsync:async () => pdf};
    const parent = {isRegularItem:()=>true,getBestAttachment:async()=>item};
    const Zotero = {
        debug() {}, warn() {}, logError(e) { throw e; },
        isWin: true, isMac: false, isLinux: false, locale: "zh-CN",
        Prefs: { get: key => { if (key === "language-reader.nativeLanguages") return override; if (key === "language-reader.altToExternal") return altToExternal; if (key==="openReaderInNewWindow") return false; assert.equal(key, "fileHandler.pdf"); return handler; } },
        Items: { getAsync: async id => id===1 ? item : ({getField: () => language}) },
        Attachments:{LINK_MODE_LINKED_URL:3}, Sync:{Storage:{Local:{getEnabledForLibrary:()=>false}}},
        Notifier:{trigger(){}}, serial: fn=>function(...args){return fn.apply(this,args);},
        getMainWindows:()=>[window],
        Reader: { open: async (...args) => calls.push(["internal", ...args]) },
        File: { pathToFile: p => ({isDirectory: () => false, isExecutable: () => p.endsWith(".exe")}) },
        Utilities: {Internal:{Environment:{clearMozillaVariables(){}},exec:(app,args) => calls.push(["exec", app, Array.from(args)])}},
        launchFile: p => calls.push(["system", p]),
        launchFileWithApplication: (p, app) => calls.push(["application", p, app])
    };
    const context = vm.createContext({Zotero, window, ZoteroPane:pane, ZoteroPane_Local:pane, IOUtils:{exists:async () => true},OS:{File:{exists:async () => true}}});
    vm.runInContext(fs.readFileSync(process.argv[2], "utf8"), context);
    Zotero.FileHandlers._getSystemHandler = () => sys;
    Zotero.FileHandlers.canLaunch = () => true;
    const original = Zotero.FileHandlers.open;
    // Extract and execute the original pane methods without starting a UI or database.
    if (process.argv[3]) {
        const src=fs.readFileSync(process.argv[3],"utf8");
        const begin=src.indexOf("this.viewItems = async function");
        const end=src.indexOf("this.viewPDF = async function",begin);
        assert.ok(begin>=0 && end>begin,"Native ZoteroPane methods not found");
        vm.runInContext("(function(){"+src.slice(begin,end)+"}).call(ZoteroPane);",context);
    }
    const nativePaneOpen=pane.viewAttachment;
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../../bootstrap.js"), "utf8"), context);
    context.startup();
    for (const viewer of [edge, "C:/Apps/OtherReader.exe", "system", ""]) {
        handler = viewer; language = "en"; calls = [];
        assert.equal(await Zotero.FileHandlers.open(item), true);
        if (!viewer) assert.equal(calls[0][0],"internal");
        else assert.deepEqual(calls, [["exec", viewer === "system" ? sys : viewer, [pdf]]]);
        language = "zh-CN"; calls = [];
        assert.equal(await Zotero.FileHandlers.open(item), true);
        assert.equal(calls.length,1); assert.equal(calls[0][0],"internal");
    }
    handler = edge; Zotero.locale = "fr-CA"; language = "fre"; calls = [];
    assert.equal(await Zotero.FileHandlers.open(item), true); assert.equal(calls[0][0], "internal");
    language = "ja"; calls = []; assert.equal(await Zotero.FileHandlers.open(item), true);
    assert.deepEqual(calls, [["exec", edge, [pdf]]]);
    override = "en,ja"; calls=[]; assert.equal(await Zotero.FileHandlers.open(item), true);
    assert.equal(calls[0][0], "internal");
    language = "und"; calls=[]; assert.equal(await Zotero.FileHandlers.open(item),true);
    assert.equal(calls[0][0],"internal");
    if (nativePaneOpen) {
        const plain={type:"dblclick",button:0,altKey:false};
        const alt={...plain,altKey:true};
        altToExternal=true;
        for (const selected of [item,parent]) {
            for (const value of ["zh","en","und"]) {
                language=value; calls=[];
                await pane.viewItems([selected],plain);
                assert.equal(calls[0][0],"internal");
                calls=[];
                await pane.viewItems([selected],alt);
                assert.deepEqual(calls,[["exec",edge,[pdf]]]);
            }
        }
        handler=""; calls=[]; await pane.viewItems([parent],alt);
        assert.equal(calls[0][0],"internal"); // no external app configured
        handler=edge; altToExternal=false; override=""; Zotero.locale="zh-CN";
        language="en"; calls=[]; await pane.viewItems([parent],plain);
        assert.deepEqual(calls,[["exec",edge,[pdf]]]);
        language="zh"; calls=[]; await pane.viewItems([parent],alt);
        assert.equal(calls[0][0],"internal");
    }
    context.shutdown(); assert.equal(Zotero.FileHandlers.open,original);
    assert.equal(pane.viewAttachment,nativePaneOpen);
    console.log("PASS: upstream Zotero FileHandlers + mocked Windows launch API"+(nativePaneOpen?" + native pane viewItems/viewAttachment for parent and PDF double-click in both modes":""));
})().catch(e => {console.error(e); process.exit(1);});
