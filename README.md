# Spread Designer

A wedding album design app for macOS and Windows. Import your photos, let the app lay out the whole album, fine-tune it and export files ready for the lab. It works without an internet connection, and it only reads your original photos, never changes them.

**[Download the latest version](https://github.com/igobrado/Spread-Designer/releases/latest)** · [Installation](#installation) · [How to use it](#how-to-use-it) · [Shortcuts](#shortcuts) · [Development](#development) · [License](#license)

## Which file to download

The installers are on the **[Releases](https://github.com/igobrado/Spread-Designer/releases/latest)** page, under **Assets** at the bottom of the release:

| Computer | Architecture | File |
| --- | --- | --- |
| Windows 10/11, Intel or AMD processor | x64 | `Spread-Designer-Setup-<version>.exe` |
| Mac with an Apple chip (M1 or newer) | arm64 | `Spread-Designer-<version>-arm64.dmg` |
| Mac with an Intel processor | x64 | `Spread-Designer-<version>-x64.dmg` (no face detection) |

Both Mac versions need macOS 12 or newer. To see which Mac you have, open the Apple menu → **About This Mac**: it shows either an Apple chip or an Intel processor. There is no separate build for Windows on ARM, and none for Linux.

### Mac: the app is damaged and can't be opened

If macOS shows this error, the app is not actually damaged: macOS blocks it because it is not signed with an Apple certificate. Drag the app to **Applications**, run this in Terminal, then open the app again:

```sh
xattr -dr com.apple.quarantine "/Applications/Spread Designer.app"
```

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/app-light.png">
  <img alt="Spread Designer: the spread in the middle, properties on the right, spreads and photos at the bottom" src="docs/images/app-dark.png">
</picture>

The pictures and photos in this guide are drawn as examples.

## Terms

| Term | Meaning |
| --- | --- |
| **Spread** | The two pages of an open album, left and right together. |
| **Bleed** | The edge that the lab trims off. On the canvas the cut is a red line and the safe zone a dashed blue one: keep faces and text inside it. |
| **Fold / gutter** | The fold in the middle, shown as a yellow band. Don't place a face across it. |
| **Effective PPI** | How many pixels of the photo go into one inch of print. The larger the photo is on the page, or the more it is zoomed, the lower the number. The app warns you when it gets too low. |
| **Grid / Free** | In Grid mode the app arranges the photos and keeps the gaps equal. In Free mode you move every frame yourself. |

An **Instagram carousel** is a separate kind of project: one wide spread that is cut into slides on export. See [Instagram carousel](#instagram-carousel).

The app has three parts, in the middle of the top bar: **Library** (viewing and rating photos), **Design** (laying out) and **Review** (the whole album and a check before export).

## How to use it

### 1. Create an album and import photos

![Creating a project and importing photos](docs/images/01-new-album.gif)

**New Project…** → enter a name and choose the lab's product and format; the formats are drawn in proportion, and the picture on the right shows the chosen spread. If your format is not there, choose **Custom size…** in the **Lab** field: there is then no product to choose, and you enter the width and height of the whole spread including bleed, in millimetres.

Add photos with **Import Photos** (one or as many as you select) or **Import Folder**, or drag them into the window. You can add more at any time. The project saves itself.

To find photos, use **All / Unused / Used** and **Filter** above the photo grid: rating, color label, orientation and sorting. In the **Library** the same filters are always open on the left.

To take photos out of the project, select them in the photo grid or in the **Library** and press `Delete`, or click **Remove**. If they are on spreads, the app asks first, because they leave those too. **Undo** brings them back, and the files on your disk are never deleted.

### 2. Auto Design lays out the whole album

![Auto Design](docs/images/02-auto-design.gif)

**Auto** (on the left of the spread) arranges the photos in the order they were taken. You choose the number of spreads, the fewest and most photos per spread, the margin and the gap. Photos stay whole; they are not cropped.

By default the first spread uses only the right page and the last one only the left. If your lab prints the other two pages as well, turn on **Use both pages**.

You can also build the album yourself: drag a photo to the empty space in the middle and it becomes the first spread. Later, drop a photo on **Add Spread** at the end of the spread strip to put it on a new spread, or click it to add an empty one after the open spread.

### 3. Change the layout

![Choosing a layout, swapping photos and moving a divider](docs/images/03-layouts.gif)

- **Another layout:** a few are drawn above the spread; click one, or step through them with the arrows. The button beside them, for example **1 of 33**, opens all the layouts on the right. They stay open while you go through the spreads, until you click **Done**. **Timeline order** keeps the photos in the order they were taken; **Rearranged** gives the large places to other photos.
- **To the page edge:** the layouts mix three kinds: whole photos inside the margin, some photos to the page edge and the others whole, and all photos to the edge. Photos at the edge are cropped to fit.
- **Swap two photos:** drag one onto the other.
- **Larger or smaller photo:** drag the divider between photos.
- **Your own layout:** save it with **Save Layout as Template** and use it on other spreads; it appears under **Saved layouts**.

### 4. Fine-tune a photo

![Zoom, panning, black and white, border and rounded corners](docs/images/04-photo.gif)

Click a photo on the spread, then:

- **Zoom:** pinch on the trackpad, Ctrl/Cmd + scroll wheel, or the **Zoom** slider. If no photo is selected, the whole spread is zoomed.
- **What shows in the frame:** move the photo in the panel at the top right, or double-click it on the spread and move it there.
- **Look:** black and white, border and rounded corners are in the **Style** section.

### 5. To the page edge and across both pages

![A photo to the edge and across the whole first spread](docs/images/05-page.gif)

In the **Page** section, for the open spread:

- **Fill to the page edge** stretches the current layout to the edge, all photos at once. This crops the photos slightly; turning it off makes them whole again.
- **First / Last spread uses both pages** appears only on the first and last spread. Before ordering, check with the lab that it prints those pages.

### 6. Move photos between spreads

![Moving a photo and shrinking the photo area](docs/images/06-photos.gif)

Drag a photo from the spread strip to another spread to move it there. Dragging it from the photo grid at the bottom adds it instead, so the same photo can be in the album more than once. The number on a photo shows how many times it is used, and **Unused** shows the ones not yet in the album.

Drag the top edge of the photo grid down to give the spread more room.

### 7. Check and export

![Album review and export](docs/images/07-export.gif)

**Review** shows the whole album, marks the spreads with a low PPI and warns about low PPI, unused or missing photos, and a number of spreads the product does not support. You can also reorder spreads here by dragging.

**Export…** offers JPEG, TIFF or PDF for the lab and a smaller PDF for the client. JPEG and TIFF can be one file per spread or per page.

### Instagram carousel

**New Project…** → **Instagram Carousel**: enter a name and choose the slide shape (4:5 or 1:1) and the number of slides, 2 to 20.

- The slides lie side by side on one canvas; red lines show where they are cut. Scroll sideways to move along them.
- **Photos:** import them as for an album and drag one onto a slide. On an empty slide it fills the slide, on others it goes on top. Move and resize it freely; its edges snap to the cuts. Drag an edge onto the next slide and the photo continues across the swipe.
- **Slides:** **+** and **−** beside the number of slides add a slide at the end or remove the last one, if it is empty.
- **Export…** writes one JPEG per slide, `name_01.jpg`, `name_02.jpg` and so on, 1080 px wide and in the order to post them.

Auto Design, Grid layouts and Review are for albums only. A carousel has its own photos, so import them again if they are already in an album.

### More

- **Text:** **Text** on the left of the spread, then double-click to type.
- **Background color:** the **Background** section, for one spread or the whole album; use the eyedropper to pick it from a photo.
- **Key photo:** mark it as **hero** (the `H` key) and Auto Design gives it a whole page or spread.
- **Photos edited in Lightroom:** **Photo → Replace with Edited Version** replaces the selected ones; the layout stays.
- **Moved photos:** **Photo → Relink Missing Photos…** finds them in their new folder.
- **Another format:** **Album → Change Format…** adapts the whole album.
- **Light and dark theme:** the sun or moon button at the top right.

## Shortcuts

On a Mac, `Ctrl` is `Cmd`. The full list is in the app: **Help → Keyboard Shortcuts** (`Ctrl+/`).

| Action | Key |
| --- | --- |
| Library / Design / Review | `Ctrl+1` / `Ctrl+2` / `Ctrl+3` |
| Previous / next spread | `←` / `→` or `Page Up` / `Page Down` |
| Next / previous layout | `Ctrl+L` / `Ctrl+Shift+L` |
| Auto Design | `Ctrl+Shift+D` |
| Grid / Free | `Ctrl+Shift+F` |
| Add text | `Ctrl+T` |
| Add spread | `Ctrl+Shift+N` |
| Rating, color label, hero | `0–5`, `6–9`, `H` |
| Remove the photo selected on the spread | `Delete` |
| Remove the photos selected in the photo grid from the project | `Delete` |
| Fit the whole spread in the window | `Ctrl+0` |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Import / export | `Ctrl+Shift+I` / `Ctrl+E` |

## Installation

First download the [right file for your computer](#which-file-to-download).

The app is not signed with an Apple or Microsoft certificate, so both systems show a warning the first time. This is expected.

### Windows 10/11

1. Run `Spread-Designer-Setup-<version>.exe`.
2. If a blue **"Windows protected your PC"** window appears, click **More info**, then **Run anyway**.
3. Choose the installation folder and finish the installation. The app is in the Start menu.

### macOS 12 or newer

1. Open the downloaded `.dmg` file.
2. Drag **Spread Designer** to the **Applications** folder.
3. Open it for the first time:
   - **macOS 15 and newer:** double-click the app, close the warning, open **System Settings → Privacy & Security**, click **Open Anyway** next to the message about Spread Designer near the bottom, and confirm.
   - **macOS 12–14:** right-click (or Control-click) the app → **Open** → **Open**.
4. From then on the app opens normally.

If macOS says the app is "damaged", see [the fix](#mac-the-app-is-damaged-and-cant-be-opened).

### Updates

The app checks for a new version when it starts. You can also check yourself: **Help → Check for Updates…**. Your projects and settings are kept.

- **Windows:** the new version downloads in the background. Click **Restart to Update**, or just close the app when you are done and it installs then.
- **Mac:** click **Download**, close the app and drag the new one to **Applications** over the old one. Open it the first time as described under installation.

Versions 0.1.0 and older do not check for updates; install the new version over them manually.

## Where your data is

| What | macOS | Windows |
| --- | --- | --- |
| Settings, thumbnail cache, your own lab profiles | `~/Library/Application Support/Spread Designer` | `%APPDATA%\Spread Designer` |
| Log and crash reports | same folder, `logs` subfolder (**Help → Show Logs**) | same |

Projects (`.sdalbum`) are wherever you save them. The app only reads your original photos and never changes them. To move to another computer, use **File → Export Project Package…**: a single ZIP file with the project and all its photos. Open it on the other computer with **File → Open Project Package…**.

Photos, projects, the log and crash reports are never sent over the internet. The app connects only to GitHub, to check for and download new versions. If something doesn't work, send the files from **Help → Show Logs**.

## Development

Run all commands from the `code/` folder, with Node 24. The working rules are in `CLAUDE.md` (in Croatian).

```sh
npm ci
npm run dev        # the app with live reload
npm test           # logic tests
npm run e2e        # tests through the interface
npm run docs:gifs  # record the pictures and GIFs in this guide again (leave the mouse alone meanwhile)
```

### A new release on GitHub

1. Raise `version` in `code/package.json` and commit it, e.g. with `npm version 1.0.0 --no-git-tag-version`.
2. Create a tag with the same version and push it:

   ```sh
   git tag v1.0.0
   git push origin main v1.0.0
   ```

3. GitHub Actions runs the tests, builds the installers for Windows, Apple chip and Intel Macs, checks that each app starts, and attaches them to a **draft** release.
4. On the **Releases** page, open the draft, try the installer, edit the description and click **Publish release**. Until then, the public can't see it.

To try a build without a release: **Actions → Release → Run workflow**; the installers are at the bottom of that run, under **Artifacts**.

### Building on your own computer

- **Windows** (from WSL): `npm run build:win:wsl`. The installer is in `code/dist/`.
- **macOS**: `npm run build:mac`. Builds a DMG for Apple silicon and one for Intel. To build the Intel DMG on an Apple silicon Mac, first run `npm install --no-save --os=darwin --cpu=x64 sharp`; without it, that version can't open photos.

## License

Spread Designer is free to use, change and share under the [MIT License](LICENSE). It comes without a warranty: check the exported files before you order a print.

The parts made by others keep their own licenses: the [Hanken Grotesk](code/src/renderer/src/styles/fonts/LICENSE.txt) font, the [face detection model](code/resources/models/ultraface-LICENSE.txt) and the libraries listed in `code/package.json`.
