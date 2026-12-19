# Recipe: let an agent fill your photo calendar project

The picker ends with 24 door photos and a cover in a folder. You can drag them into your photo service's software by
hand. If you want an AI agent to put them into the project for you, this recipe describes how I did it with BIPA
FotoShop. It works the same way with other desktop software for photo products, as long as the project is a file on
your computer.

The repo has no script for the Advent calendar; for the wall calendar see below. Project files of photo services are
not documented, and each service has its own format, so your agent works it out from your own files.

## Steps

1. In your photo service's software, create the calendar and save it once without photos. This is the template.
2. Put one photo on door 1 and save the project again under a new name.
3. Give both files to the agent and let it compare them: how the file is packed (often a ZIP or SQLite file), where
   the photo itself is stored, and where the crop for each door is written.
4. Let it write a script that takes the template and a list of photos, and writes a new project file. It must never
   write to the template, so a mistake costs you nothing.
5. Open the new file in your photo service's software and check every door and the cover there before you order.

## Prompt

```
I have two saved projects from my photo service's desktop software: [empty file] is an
empty Advent calendar, [one-photo file] is the same calendar with one photo on door 1.
Find out how the project file stores a photo and its crop. Then write a script that takes
the template and the 25 files in the picker's calendar-photos folder (00_cover_... is
the cover, the number in 01_... to 24_... is the door) and writes a new project file with
those photos. Take each crop from calendar-photos/crops.json (left, top, width and height
as fractions of the photo); it holds where I moved the crop in the picker. Never write to
the template. Don't open or look at the photos yourself, run everything on this computer and don't upload anything.
Tell me what you could not work out from the two files. I'll check and adjust the crops
in the software before I order.
```

## Wall calendar

For my wall calendar I did not need new test files. An earlier wall calendar of mine already showed how a filled page
is stored, so the agent worked out the units from it. As the template I created the new calendar in the software and
saved it empty, with the design I wanted.

The export writes `calendar-photos/wall-<year>/pages.json`: for each page the frames as `mm` (left, top, width and
height on the page), the whole photo in `originals/` and its `crop` (left, top, width and height as fractions of the
photo). The agent's script places the frames exactly as listed there, because the picker's layouts are its own and
differ from the software's templates. It leaves the calendar grid, texts and background of the template alone. The
folders `01_january` and so on hold the same photos already cut, in case you would rather drag them in by hand.

Before your own photos go in, let the agent test the script with the demo's sketches (`make_demo.py`). Open that test
file in the software and check the cover and a few months: the frames, the crops, and that no photo covers the calendar
grid. If it does, the template's grid is taller than the picker leaves free (the picker keeps the bottom 38 mm for
it), so choose a design with a narrow grid.

**Script (unofficial, use at your own risk).** `contrib/fill_wall_project.py` puts the export into a wall calendar you
saved empty in your photo service's software: `python contrib/fill_wall_project.py calendar-photos/wall-2027
empty-calendar.mcfx`. It writes a new file and never changes yours. Check every page in the software's preview before
you order.

## Prompt for the wall calendar

```
The picker exported my wall calendar to [wall-<year> folder]. [template file] is the same
calendar saved empty in my photo service's software, and [earlier project] is one I filled
by hand last year. Work out from the earlier project how a photo, its frame and its crop
are stored. Then write a script that copies the template and puts every frame from
pages.json on its page at the position in mm, with the photo from originals/ and the crop
given there. Leave the calendar grid, texts and background alone, and tell me if a frame
covers any of them. Never write to the template or the earlier project. Don't open or look
at the photos, run everything on this computer and don't upload anything. Test it first
with the picker's demo, so I can check the result in the software before my photos go in.
```

## What to watch

- **Crops.** The software may add its own margin around a door. Compare a door filled by the script with one you
  filled by hand.
- **File size.** The finished project contains all 25 photos in full size. Some services pad the file to a fixed size,
  and the script has to keep that.
- **Your terms.** Check that your photo service allows editing project files outside its software. I filled the file
  for my own order only.
