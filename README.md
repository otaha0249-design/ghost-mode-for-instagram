<p align="center"><img src="docs/icon.png" width="96" alt="Ghost Mode icon"></p>

<h1 align="center">Ghost Mode for Instagram</h1>

<p align="center">
A browser extension for Instagram on the web: watch stories and read DMs without sending "Seen",<br>
hear the music on photo posts, control everything from the keyboard, and give Instagram a dark fantasy manga glass look.
</p>

<p align="center"><img src="docs/theme.jpg" width="820" alt="Instagram with the Eclipse wallpaper and glass theme"></p>

> **Not affiliated with Instagram or Meta.** "Instagram" is a trademark of Meta Platforms, Inc.
> Hiding read receipts goes against Instagram's Terms of Use — use it at your own risk.

---

## Features

### 👻 Privacy
- **Hide story views** — watch stories without appearing in the viewer list.
- **Hide DM "Seen"** — read messages without the other person seeing "Seen".

### 🎵 Music on photo posts
Instagram's website plays no sound on photo posts that have a song attached. Ghost Mode plays that song
(the same part the poster picked, on loop) — on the post page, in post pop-ups and in your home feed.
A small glass speaker button on the photo turns it on/off, and it stops when you scroll to another post.

### 🕒 Note times
Open someone's note in your DMs and a small line under their name shows when they posted it and how long ago
(*Posted today at 22:14 · 1 h 5 min ago*). It reads the time from what Instagram has already loaded — nothing is
sent and nobody is notified.

### ⌨️ Keyboard controls
| Key | Action |
|---|---|
| `W` / `S` | Previous / next post or reel (feed posts stop exactly in the middle of the screen) |
| `A` / `D` | Previous / next picture in a multi-picture post (in an opened post with just one picture: previous / next post) |
| `Space` | Pause / play |
| `Space` `Space` (quickly) | Like / unlike |

Keys are off while you're typing, and on DM and story pages.

### 🗡️ Dark fantasy manga glass theme
- **Wallpaper gallery** — six original artworks made for this project (Ink Wash, Eclipse, Lone Sword, Abyss,
  Gothic Castle, White Feathers), or **your own image** from your PC.
- Fixed behind the whole site with adjustable **blur, brightness, contrast, darkness, opacity, vignette,
  film grain and manga screentone**, plus optional slow parallax, slow drift and ash particles.
- **Compact liquid glass** on every icon, button and input bar: hairline edges, light frost, soft highlights.
  Strength, edge, blur, highlight and shadow are all adjustable.
- **Accent colours** — Crimson, Dark wine, Monochrome, Pure black or any colour you pick. Used sparingly:
  the current page in the menu, focus lines, main buttons, links and your sent DM bubbles.
- **Presets** — Ink Wash, Eclipse, Lone Sword, Monochrome Manga, Minimal Dark.
- Dark frosted Notifications panel and pop-up chat, so text always stays readable.
- Changes apply **live** — no reload. Instagram's layout and behaviour are not changed.
- Respects your system's *reduce motion* setting.

### ↔️ Reels + chat
When the small pop-up chat is open, reels slide left so the like/comment/share buttons aren't hidden behind it.

### The popup
<p align="center"><img src="docs/popup-tabs.png" width="900" alt="The Ghost tab, Look tab, Wallpaper tab and Motion tab of the popup"></p>

**Ghost** (privacy + extras) · **Look** (theme switch, live preview, presets, accent, glass) ·
**Wallpaper** (gallery, your own image, background sliders) · **Motion** (animations + advanced switches).

---

## Install (Opera, Chrome, Edge, Brave)

1. **Download** — grab the ZIP from **[Releases](../../releases/latest)** (or the green **Code** button → **Download ZIP**).
2. **Unzip** it somewhere you'll keep it (don't delete the folder afterwards — the browser loads it from there).
3. Open your browser's extensions page:
   - Opera / Opera GX: `opera://extensions`
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
4. Turn on **Developer mode** (top-right corner).
5. Click **Load unpacked** and select the **`extension`** folder from the unzipped download.
6. Open or reload [instagram.com](https://www.instagram.com). Click the ghost icon in the toolbar for settings
   (if you don't see it, pin it from the puzzle-piece menu).

**Updating:** download the new version, replace the folder, then press the ↻ reload button on the extension
in the extensions page. Your settings are kept.

---

## Good to know
- Works on **instagram.com in a desktop browser** only — not the phone app.
- Instagram changes its website often; if something stops working, open an issue.
- Hiding DM "Seen" is best-effort: replying to or reacting to a message can still mark it as seen.
- Liking with the keyboard finds the heart by its English label; on other languages it double-clicks the media
  instead (that can like, but not unlike).
- The privacy and extra switches apply after reloading Instagram — use the **↻ Reload Instagram** button.
  Everything on the Look, Wallpaper and Motion tabs applies instantly.

## Privacy
Ghost Mode has no server and collects nothing. Settings (and your wallpaper, if you pick one) are stored only
in your own browser. The only network requests it makes are to instagram.com itself, using your existing login,
to read a post's music. See [PRIVACY.md](PRIVACY.md).

## Changes
See [CHANGELOG.md](CHANGELOG.md).

## Licence
[MIT](LICENSE). All built-in wallpapers and the icon are generated by code in [`tools/`](tools) and are covered
by the same licence.
