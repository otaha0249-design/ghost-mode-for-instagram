# Privacy

**Ghost Mode for Instagram does not collect, send or sell any data.** It has no server of its own.

## What it stores
Only in your own browser (`chrome.storage.local`), never anywhere else:
- your on/off settings in the popup,
- the wallpaper image you choose, if you choose one.

Removing the extension deletes all of it.

## What it accesses
- It runs only on `instagram.com` pages.
- To play the song on a photo post it asks instagram.com for that post's details, using the login you already
  have in your browser. That request goes only to Instagram.
- It blocks Instagram's own "seen" requests for stories and DMs inside your browser, so they are never sent.

## Permissions
| Permission | Why |
|---|---|
| `storage` | Remember your settings and wallpaper |
| `declarativeNetRequest` | Block Instagram's "seen" requests |
| `instagram.com` access | Run the features on Instagram pages |
