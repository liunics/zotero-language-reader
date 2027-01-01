/* Integration-style test with actual upstream Zotero FileHandlers source
 * and mocked platform APIs. Usage: node .github/tests/test-native.js /path/to/fileHandlers.js
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

(async () => {
    assert.ok(process.argv[2], "Provide Zotero FileHandlers source path");
    let handler = "", language = "en", calls = [], override = "";
    const pdf = "C:/资料/论文 A.pdf";
    const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
    const sys = "C:/Apps/SystemPDF.exe";
    const Zotero = {
        debug() {}, warn() {}, logError(e) { throw e; },
        isWin: true, isMac: false, isLinux: false, locale: "zh-CN",
        Prefs: { get: key => { if (key === "language-reader.nativeLanguages") return override; assert.equal(key, "fileHandler.pdf"); return handler; } },
        Items: { getAsync: async () => ({getField: () => language}) },
        Reader: { open: async (...args) => calls.push(["internal", ...args]) },
        File: { pathToFile: p => ({isDirectory: () => false, isExecutable: () => p.endsWith(".exe")}) },
        Utilities: {Internal:{Environment:{clearMozillaVariables(){}},exec:(app,args) => calls.push(["exec", app, Array.from(args)])}},
        launchFile: p => calls.push(["system", p]),
        launchFileWithApplication: (p, app) => calls.push(["application", p, app])
    };
    const context = vm.createContext({Zotero, IOUtils:{exists:async () => true},OS:{File:{exists:async () => true}}});
    vm.runInContext(fs.readFileSync(process.argv[2], "utf8"), context);
    Zotero.FileHandlers._getSystemHandler = () => sys;
    Zotero.FileHandlers.canLaunch = () => true;
    const original = Zotero.FileHandlers.open;
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../../bootstrap.js"), "utf8"), context);
    context.startup();
    const item = {id:1, parentItemID:2, libraryID:1, attachmentReaderType:"pdf",
        attachmentContentType:"application/pdf", isPDFAttachment:() => true,
        getFilePathAsync:async () => pdf};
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
    context.shutdown(); assert.equal(Zotero.FileHandlers.open,original);
    console.log("PASS: upstream Zotero FileHandlers source + mocked Windows launch API: custom Edge, other app, system choice, built-in choice, locale matching, unknown language, manual multi-language override.");
})().catch(e => {console.error(e); process.exit(1);});
