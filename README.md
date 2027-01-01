# Language Reader for Zotero 2.0.0

Automatically choose between Zotero's built-in PDF reader and the external PDF reader configured in Zotero, based on document language and your preferred languages. No additional dependencies or setup page.

[简体中文说明](README.zh-CN.md)

## Install and use

1. Download the XPI from [Releases](https://github.com/liunics/zotero-language-reader/releases/latest) and install it from **Tools → Plugins → Install Plugin From File** in Zotero.
2. In **Settings → General → Language**, choose your preferred UI language (or leave it automatic).
3. In **Settings → General → Open PDFs using**, choose your preferred external PDF application, such as Edge, Acrobat, or SumatraPDF.
4. Double-click a PDF attachment or its parent item.

| Document language | Reader |
| --- | --- |
| Matches your preferred language(s) | Zotero built-in |
| Recognized non-matching language | Zotero's configured PDF reader |
| Empty, unrecognized, ambiguous multilingual field, or standalone PDF | Zotero built-in |

If the configured PDF reader is Zotero itself, all PDFs open internally. No system file associations are changed. Explicitly choosing the system viewer in Zotero, or a native launcher fallback, can use the system viewer.

## Optional override (no dedicated settings pane)

In Zotero's Advanced settings, open the Config Editor and find the string preference:

```text
extensions.zotero.language-reader.nativeLanguages
```

The empty string follows `Zotero.locale`. A comma- or semicolon-separated list replaces that default. For example, `zh,en` opens both Chinese and English PDFs internally even if Zotero's UI is Japanese. Invalid entries are ignored; if none are valid, the effective UI language is used. Changes to this preference are read on the next PDF open. Changing Zotero's UI language itself may require restarting Zotero.

Standard language identifiers use `Intl.Locale` for canonicalization, then compare base language codes (e.g. `en-US` and `en-GB` both become `en`). Chinese scripts and common Chinese varieties are grouped under `zh`. A small alias table handles common nonstandard language names, not every possible spelling. Unrecognized values are conservatively treated as unknown. No PDF scanning, OCR, network language detection or metadata modifications.

## Build and test

Requires Python 3 for building and Node.js for development tests only.

```sh
node --check bootstrap.js
node --check prefs.js
node .github/tests/test.js
python3 .github/scripts/build.py
# Optional integration-style test against original Zotero 11.0.0 source:
# node .github/tests/test-native.js /path/to/fileHandlers.js
```

The build creates the versioned XPI in the parent directory and checks the archive and required manifest fields.

## Automated releases

The GitHub Actions workflow runs the tests and builds the XPI on changes to `main`. To release a new version, update `manifest.json`, commit the changes, and push a matching `vMAJOR.MINOR.PATCH` tag. The workflow checks the tag against the manifest and publishes the XPI and its SHA-256 checksum. An existing release is left unchanged. The workflow can also be run manually for an existing version tag.

## Compatibility and limitations

Target Zotero 7–11. The language-routing tests and integration-style tests with Zotero 11.0.0 source and mocked Windows launch APIs have passed. Installation and operation have been tested successfully by the project maintainer in the Zotero 11 desktop application. Other supported major versions have not yet been verified in the desktop application. The plugin wraps `FileHandlers.open` after Zotero's file synchronization and missing-file handling; it restores native behavior on disable. Other plugins modifying the same function may conflict.

The manifest contains a reserved `.invalid` update URL because Zotero requires the field; the plugin has no online update feed. Install new XPI versions manually. No global security preferences need to be changed.

## References

- [Open PDF for Zotero](https://github.com/retorquere/zotero-open-pdf) — inspiration for integration and reader selection
- [Zotero 11 general preferences source](https://github.com/zotero/zotero/blob/11.0.0/chrome/content/zotero/preferences/preferences_general.js)
- [Zotero 11 FileHandlers source](https://github.com/zotero/zotero/blob/11.0.0/chrome/content/zotero/xpcom/fileHandlers.js)
- [Zotero 11 manifest validation patch](https://github.com/zotero/zotero/blob/11.0.0/app/scripts/fetch_xulrunner#L245-L263)
- [Zotero 7 developer documentation](https://www.zotero.org/support/dev/zotero_7_for_developers)

Independently implemented; Open PDF is not a required dependency.
