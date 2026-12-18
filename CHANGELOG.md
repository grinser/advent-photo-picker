# Changelog

All notable changes to the Advent photo picker are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version numbers follow
[Semantic Versioning](https://semver.org/):

- **Major:** results in `work/`, `data.js` or a saved selection from an older version no longer fit, so you have to run
  the scripts again or lose picks.
- **Minor:** a new feature. Your results and picks keep working.
- **Patch:** a bug fix.

Each version is a [release on GitHub](https://github.com/grinser/advent-photo-picker/releases) with a ZIP to download.

## [Unreleased]

### Added

- Export for the wall calendar: the command writes one folder per page with each photo cut to its frame and crop,
  the whole photos in `originals/`, and `pages.json` with frames in millimetres, crops and dpi. The dialog says which
  frames are still empty, which photos don't fit their layout and which have too few dpi.
- Advent photos are back in the wall calendar's page editor: they stand sorted in with the others and carry their
  Advent badge, but are never suggested in a frame on their own. The gallery has a new filter "Advent only" next to
  "Not in Advent". The page editor's list has its own switch "Advent: all / hide / only".
- Choosing a filled frame in the page editor marks its photo in the list on the right ("✓ in the frame") and
  scrolls to it. Arrow keys go on from there; Enter or a click on that same photo changes nothing.
- Flip through the finished wall calendar in full screen: "Flip through" in the page editor or the overview shows
  one page at a time with only the placed photos and their crops. Arrow keys, Page Up/Down or a swipe turn pages,
  Esc goes back.
- Only one tab edits at a time. When another tab saves, an older tab covers itself and stops saving, so it can
  never overwrite newer picks. It offers "Continue here" (loads the latest state) or, on purpose only, "Keep this
  state".
- Undo and redo for everything you pick: star, reject, doors, door numbers, cover, crop, names and merged people or
  places, and a loaded backup. Cmd+Z / Shift+Cmd+Z on a Mac, Ctrl+Z / Ctrl+Y on Windows, or ↶ ↷ in the status bar (Cmd+Y stays the browser history on a Mac). A
  short hint says what was undone. What you only looked at ("seen", filters, theme) is not undone. The steps last until
  the page is reloaded; everything is saved anyway.
- The page works with the keyboard and a screen reader. Tab reaches a "Skip to the photos" button first; the gallery is
  one tab stop, and the arrow keys move the focus with the marker. Star and door are real buttons that say whether
  they are on, and each tile reads its date and state. The large view, export, people and places are dialogs: the
  focus moves in, Tab stays inside, and Esc returns it to where it was. Menus, toggles and hints are announced. Keys
  1, 2 and 3 switch between review, shortlist and doors in the gallery. The space bar no longer stars a photo: Enter
  or Space opens it, Space closes the large view again (like Quick Look), and . or S puts it on the shortlist. People and places have a "Mark" button, so
  merging works without a mouse.
- A wall calendar next to the Advent calendar: choose the project at the top. Both share the shortlist, rejected and
  seen photos. The Pages tab shows a cover page and 12 months, each with a layout of 1 to 4 photos, and suggests photos
  from the shortlist of the same month. A click or F puts a photo on a page, T on the cover page; places swap by drag.
  Photos in the Advent calendar are never suggested for a page. In the gallery they carry a badge ("Advent 7"), a
  filter hides them, and you can still put one on a page by hand. The Advent calendar can't change
  from the wall view. Exporting the pages comes later.
- Wall calendar pages are A4 portrait with room for the calendar grid at the bottom. Each month offers nine layouts of 1
  to 4 photos (portrait, landscape, staggered, one large and three small); the cover has two more of its own. Suggestions favour photos that match the shape of the next free frame and push photos that would print
  poorly to the back.
- A page editor for the wall calendar. The Pages tab shows one page large and, next to it, the shortlist for the chosen
  frame, sorted by fit and with the part the frame would show. Empty frames are filled with the best free suggestion
  (pale until you take it): accept the whole page, take one, or pick another photo. Arrow keys walk the photos, Enter
  puts the marked one into the frame (a placed photo only after you moved the mark), F in the large view too, 1 to 4 choose a frame, Page Up / Page Down or [ ] switch pages, Esc shows all 13
  pages. Drag a photo onto a frame, or a frame onto another to swap them. "Vary layouts" gives empty pages layouts that
  fit the portrait and landscape photos of their month, never the same one twice in a row.
- Faces in the frame: `build.py` writes the area of all clear faces into `data.js` (run it again, no need for
  `process.py`). A wide group photo whose faces don't all fit a narrow frame, such as the tall cover, comes after every photo
  whose faces fit and shows "✂ faces"; a placed photo starts with its faces in the middle of the frame.
- Rules for the wall calendar suggestions. "Rules" in the page editor opens them in an overlay, each with a switch and a weight: children
  about equally often on a page, parents about equally often in the whole calendar, not the same scene twice on a page
  (same burst or within 30 minutes), photos from the page's month first, shape that fits the frame, enough resolution
  for print, all faces in the frame. Your settings stay in the browser and "Defaults" brings back the values from
  `app/rules.js`, where the rules and their defaults live. Roles (child, parent) are set per person in the People dialog
  and stay in the browser too. The tooltip of each suggestion lists the rules that moved it.
- Empty wall calendar pages get varied layouts by themselves (a rule you can switch off): never the same layout as the
  page before or after, fitting the portrait and landscape photos of the month. A layout you choose yourself stays.
- When a month's shortlist is thin, the page editor also offers up to 12 well-rated photos without a star (sharp, with
  faces): always below the starred ones, behind a line and marked "☆ no star". An empty frame gets one only when no
  starred photo is left; putting one on a page stars it. A rule switches this off.
- Person names, roles, merges and hidden people survive a new `build.py` run with more photos. The page keeps a few
  sample photos per named, merged, hidden or role-holding person in the browser and finds each person again in the new groups; a note says how many
  were carried over. Open the page once with this version before you add photos, so the samples are saved.
- When the photos hold the same month in more than one year (December 2025 and December 2026), the older ones show
  their year on the tile, on the suggestions and in the page frames.
- Suggestions freeze as soon as a page has one photo: the other frames keep their suggestions, also after a reload or a
  change of rules (stored with the page as `sug`). "Suggest again" or a new layout recomputes them.
- The page editor's header has two rows, so the arrows keep their place whatever the month's name.
- Crop on the page: in the chosen frame, drag the photo to move it and pinch or, once you have clicked the frame, use the wheel to zoom; a bar under
  the frame zooms in steps, resets and removes. A photo that prints too small shows a red warning in the frame, one that
  prints just enough an orange bar.
- The pipeline records the pixel size of the original photo, not of the shrunk copy it analyses. For photos read by
  an older version, `python process.py --sizes` updates only the sizes (fast, no faces, person names stay), then run
  `python build.py`.
- Sort "Recommended": main people and faces first, bursts a little forward, blurry photos last.
- In the large view you can drag the crop frame to the part of the photo you want, and double-click it to centre it
  again. The position is saved per photo, separately for the door and the cover. The export still writes whole photos
  and lists every crop in `calendar-photos/crops.json`, which the recipe uses to fill the project file.
- You can choose door numbers yourself. The Doors view shows the doors in calendar order; drag one onto another to
  swap their places, and a preview shows which numbers change. In the large view you can fix a door to a number.
  All other doors keep filling the free numbers by date, "Order by date again" undoes it, and the export uses these
  numbers.
- You can set the tile size in the gallery: a slider in the bar at the bottom, or the keys + and − (0 goes back to
  the default). There are five steps, the number of columns follows the window width, and the photo you were looking
  at stays in place. Large tiles load the sharper preview instead of the small thumbnail.

### Changed

- New header and sidebar. The header shows the 24 doors as a calendar bar with the cover, and "Who is in it?" with
  the people. Export says what is still missing. The views (all photos, shortlist, doors), the months with their doors
  and the places moved into a sidebar on the left, like in a photo app. On a phone the views and Export sit in a bar
  at the bottom, and the months are a strip. There, two fingers change the tile size, and the slider and the counts
  moved from the status bar into ⚙.
- Each colour now has one meaning. A gold frame marks a door, in both themes; the shortlist shows the filled gold star
  without a frame. Active tabs, months, chips and filters are light instead of gold, and menus have a plain border.
  Red is for door numbers and errors only: the main button in a dialog is gold, hints are neutral, and "Rejected" in the
  large view has a grey badge instead of the door's red one.
- The status line at the bottom stays visible and shows only how many photos are shown and seen. The other numbers
  appear when you point at it, or tap it.
- Picks are saved in a new format. Stars, rejects, seen photos, people and places form one pool for every project; the
  doors, the cover, door numbers and crops belong to the Advent calendar project. This prepares a wall calendar next to
  the Advent calendar. The first save copies your picks over and leaves the old entry untouched as a backup, so an
  older version of the page still opens with your picks from before the update. "Save selection as file" writes the
  new format with every project. "Load selection" reads old and new files; a new file replaces only the projects it
  contains. After the update, use only the new page: picks made later in an older copy stay in the old entry. If the
  saved selection comes from a newer version or is damaged, the page says so and saves nothing instead of overwriting it.
- The page is split into `index.html` and the files in `app/` (styles and scripts). Nothing changes in how
  it works, and you still open `index.html`. If you copy the page somewhere else, copy the `app/` folder with it.
  The Content Security Policy no longer allows inline scripts.
- The strip next to the large view stays where it is when you click a photo in it, so the photo under the mouse no
  longer changes. It scrolls only when the current photo would leave the view, and only as far as needed.
- You can give more than 24 photos a door while you decide. The counter then shows how many are too many, the doors
  get a ✓ instead of a number, and the export waits until exactly 24 are left. The numbers return at 24.

### Fixed

- The export command on Mac and Linux puts photo names in single quotes, so a name with `!` no longer stops it in
  Terminal.
- Your picks are no longer lost when the page opens with photos from another folder or another first day. Stars,
  doors, the cover, door numbers and crops of photos that are not in the current `data.js` stay saved and come back
  when you load that set again. The same holds when you load a selection file. A note tells you once how many picks are
  kept this way.
- In the large view, the photos on the right no longer overlap when a burst has many photos.
- Closing the large view scrolls the gallery back to the last photo you looked at. If that photo is not in the
  gallery (sorted out, already seen, or opened from the row on the right), it scrolls to the nearest photo by time.
- The Doors view always shows the cover at the top, even when a filter such as month or orientation would hide it.

## [1.1.0] - 2026-11-25

### Added

- A second photo source: `EXTRA="partner=/path/to/folder"` adds another person's photo folder. Its photos are named
  `@partner/...`, so your own photos and picks stay as they are. `process.py` reads only the new photos.
- WhatsApp images get their own label: no camera data, no date and a typical WhatsApp size, or a name like
  `IMG-20250101-WA0001`.
- Photos in the second source that are copies of your own photos (perceptual hash with
  [ImageHash](https://github.com/JohannesBuchner/imagehash) and the same aspect ratio) are sorted out as "sent by you"
  and take the date of your original. `WA_T` sets how close a match has to be.
- Filter › Source in the page: all, yours, the other source, or the photos you sent.

### Changed

- `requirements.txt` includes ImageHash. Run `python -m pip install -r requirements.txt` once after the update.

## [1.0.0] - 2026-11-24

### Added

- First public version: `process.py`, `arc.py`, `build.py` and `export.py` sort out blurry and dark photos,
  screenshots, duplicates and bursts, group faces and places, and write one page to pick 24 doors and a cover.
- Optional `look2.py` for open eyes and looking at the camera.
- `make_demo.py` for a demo with sketches instead of photos.
- Interface in English and German.

[Unreleased]: https://github.com/grinser/advent-photo-picker/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/grinser/advent-photo-picker/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/grinser/advent-photo-picker/releases/tag/v1.0.0
