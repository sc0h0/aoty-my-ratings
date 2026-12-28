# Needle

Free Chrome extension for displaying your last known Album of the Year ratings on lists. No setup form, sync button, background requests, or server.

## Install

Extract the ZIP, disable any older copy, then open chrome://extensions. Enable Developer mode and select Load unpacked. Choose the folder containing manifest.json (extension in this repo). Refresh AOTY while signed in. Open the extension popup for the detected account and badge count.

## How ratings appear

Needle identifies the account from AOTY navigation. When you browse your own album ratings pages, it remembers the scores displayed there by album ID. It can also recognize a personal rating panel on supported album pages. Open lists update when a score is learned in another tab. Each list title has a score out of 100 or a dash for an unknown score. Personal builds can also match unique artist and title pairs when album links change. Removing a rating or changing it elsewhere can leave stale data.

The generic build starts empty. A personal build may contain an initial snapshot in defaults.js. Keep that ZIP private. Needle cannot recover unseen history from a list total. It never loads additional pages. AOTY markup changes can affect detection.

## Privacy

Scores are stored per username in chrome.storage.local. Page scripts may read displayed badges. Uninstall to clear storage and delete any personal ZIP and extracted folder to remove embedded scores. This project is independent of AOTY. Review [AOTY terms](https://www.albumoftheyear.org/terms-of-use/) before use. Local processing alone does not establish permission.

## Smoke test

While signed in, open a list and your own ratings in separate tabs. Verify a matching score appears on the list without refreshing. Check that zero is preserved, unrelated profiles do not overwrite scores, and switching to a different detected account hides the previous scores.

## Packaging

Run `cd extension && zip -r ../needle.zip .` from the repository root. No dependencies.

Version 0.5 keeps the score count in the popup. Personal builds display the named snapshot even when the header is unrecognized or signed out. Use them only on a private browser profile. Learning requires a detected account.
