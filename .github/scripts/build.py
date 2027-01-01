"""Build and validate the XPI using only the Python standard library.

Required app keys match Zotero 11.0.0's manifest parser patch in
app/scripts/fetch_xulrunner, lines 245–263.
"""
import json
import re
from pathlib import Path
from urllib.parse import urlparse
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[2]

def validate_manifest(manifest):
    if manifest.get("manifest_version") != 2 or not manifest.get("name"):
        raise ValueError("Invalid manifest version or missing plugin name")
    if not re.fullmatch(r"\d+\.\d+\.\d+", manifest.get("version", "")):
        raise ValueError("Missing/invalid plugin version")
    app = manifest.get("applications", {}).get("zotero", {})
    for key in ("id", "update_url", "strict_max_version"):
        if not app.get(key):
            raise ValueError(f"applications.zotero.{key} not provided")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+", app["id"]):
        raise ValueError("Invalid plugin ID")
    url = urlparse(app["update_url"])
    if url.scheme != "https" or not url.hostname:
        raise ValueError("An HTTPS update_url is required")
    if app.get("strict_min_version") != "7.0" or app["strict_max_version"] != "11.*":
        raise ValueError("Unexpected target version range")

def build():
    manifest = json.loads((root / "manifest.json").read_text())
    validate_manifest(manifest)
    output = root.parent / f"zotero-language-reader-{manifest['version']}.xpi"
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name in ("manifest.json", "bootstrap.js", "prefs.js"):
            archive.write(root / name, name)
    with ZipFile(output) as archive:
        assert archive.testzip() is None
        assert set(archive.namelist()) == {"manifest.json", "bootstrap.js", "prefs.js"}
        validate_manifest(json.loads(archive.read("manifest.json")))
        for name in ("bootstrap.js", "prefs.js"):
            assert archive.read(name) == (root / name).read_bytes()
    print(output)

if __name__ == "__main__":
    build()
