# Needle

Needle shows your last known Album of the Year rating beside each album title. It's free, runs in Chrome and makes no background requests.

## Install

1. Choose the right copy. The repository's `extension` folder starts empty. A personal ZIP includes saved ratings and shows the username and rating count in its extension name. Keep that ZIP private.
2. Extract the ZIP if needed. In `chrome://extensions`, disable older Needle copies. Enable Developer mode, choose **Load unpacked** and select the folder containing `manifest.json`.
3. Reload the AOTY list. The popup shows the detected account, library size and visible score count.

## Where scores come from

If the library is empty, open your own AOTY ratings pages while signed in. Needle remembers scores displayed on each page you visit, matches them by album ID and updates open lists. It can also recognize a personal rating panel on supported album pages. Personal builds can fall back to a unique artist and title pair when album links change.

A dash means no saved score for that album. A zero is a real rating. Needle cannot reconstruct scores from a list total and does not automatically visit other pages. Changes made elsewhere, especially removed ratings, may leave stale scores. Changes to AOTY markup can affect detection.

Version 0.6 isolates badges from older builds. An empty library now displays a link to the user's ratings on year-end lists. The popup counts visible scores in the list.

## Privacy

Use a personal build only in a private browser profile. If no account is detected, it displays the bundled snapshot even when signed out. Learning requires a detected account. Other AOTY page scripts can read badges. Scores are cached by username in `chrome.storage.local`. Uninstalling clears that extension's storage. To remove embedded scores, also delete the ZIP and extracted copy.

Needle is independent of AOTY. Review [AOTY terms](https://www.albumoftheyear.org/terms-of-use/) before use. Local processing alone does not establish permission.

## Build and test

Build a generic ZIP with `python tools/package.py ../Needle.zip`. Add `--snapshot /path/to/ratings.json` for a personal build. The packager uses Python's standard library. Keep personal files outside the repository.

Example input with fictional data

```json
{"user":"listener","scores":{"1":85,"2":0},"albums":{"1":["Artist","Album"]}}
```

The optional albums mapping supports title matching. Ratings are integers from 0 to 100 keyed by album ID.

Run the browser tests from the repository root in a Python environment with Playwright and Chrome for Testing.

```sh
python -m pip install playwright
python -m playwright install --no-shell chromium
python -B -m unittest discover -s tests -v
```

The tests install local builds into disposable browser profiles, serve synthetic pages offline and exercise real extension storage, multiple tabs, reloads, legacy badges and account switching.
