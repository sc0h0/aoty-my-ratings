# AOTY – Put My Rating Where I Can See It Without Having to Click Into the Album Feature

This is a free Chrome extension that shows your personal Album of the Year scores on a separate line below album titles. It recognizes your signed-in account on AOTY. You can start on a year-end list without opening your ratings page, entering your username or importing a file.

**Before enabling the extension**, obtain written permission from AOTY for automated access. Read [AOTY's Terms of Use](https://www.albumoftheyear.org/terms-of-use/), especially sections 4 and 9. The extension automatically requests and parses ratings pages. Keeping the scores in memory does not change how those pages are accessed.

## Update from GitHub

1. In the existing checkout, run `git pull --ff-only`. If you downloaded the repository, replace the old extension files in the same folder with the latest ones.
2. Open `chrome://extensions`, disable any duplicate copies of the extension and click **Reload** on the extension (formerly Needle). Accept Chrome's request for site access if prompted.
3. Refresh your AOTY tabs while signed in. Ratings appear as the pages load.

On a first install, use Chrome 116 or newer. Enable **Developer mode** at `chrome://extensions`, choose **Load unpacked** and select the repository's `extension` directory or the extracted ZIP folder containing `manifest.json`.

The upgrade deletes the previous library in this installation's Chrome local storage. Uninstall any older separate copies and delete any personal ZIPs, exports and extracted copies you no longer want. The extension cannot remove those files for you.

## While browsing

The extension matches album IDs on lists, album grids, search results, discographies, album pages and other recognizable album links. A number is your rating out of 100, including zero. AOTY's listened count and the number of albums you rated can differ.

| Badge | Meaning |
| --- | --- |
| … | Looking up this album |
| — | No score found after checking the ratings pages |
| ? | The lookup stopped before the extension could check this album. Hover over the badge or open the extension for the page number and error. |

The first AOTY tab starts one read of your album ratings, one page at a time. Other tabs share the results. A change visible in your personal album rating panel can update open lists immediately. Use **Refresh ratings** in the popup to recheck changes made elsewhere or removed scores.

If one rating card is unreadable, the extension continues to show the other scores. If the account header is missing, the extension stays idle. If AOTY returns an error, challenge, unexpected page, or more than 500 pages, the extension stops. Private or hidden scores may be unavailable. Changes to AOTY's markup may affect recognition.

## Privacy

- The extension uses Chrome's in-memory `storage.session` to share scores across tabs. It clears the session when you close or navigate away from the last AOTY tab, or when it detects sign-out or an account change. Reopening AOTY starts a fresh lookup.
- Ratings requests go to the current AOTY origin with HTTP caching disabled. Chrome includes your existing sign-in cookies only on the same origin. The extension does not read or store the cookies and rejects redirects. The extension has no external server, analytics, import files or bundled ratings. It makes no changes to your AOTY account.
- Only AOTY pages receive the content script. Page scripts can read the badges that appear on the page. Chrome's own history and AOTY's own storage are separate.

## Build and test

Run these commands from the repository root. The ZIP contains only the extension files and uses Python's standard library to build.

```sh
python tools/package.py ../AOTY-Ratings-0.8.3.zip
python -m pip install playwright
python -m playwright install --no-shell chromium
python -B -m unittest discover -s tests -v
```

The tests load the unpacked source and the extracted ZIP in disposable Chromium profiles. They serve synthetic pages offline to test pagination, interrupted requests, account changes, multiple layouts, live updates and session cleanup.
