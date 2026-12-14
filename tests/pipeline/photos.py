"""Made-up photos for the pipeline tests: shapes and noise, with the EXIF fields the scripts read. No real photos."""
import random
from PIL import Image, ImageDraw, ImageFilter


def make_photo(path, when, seed, size=(1600, 1200), blur=0, dark=False, camera=True):
    """A JPEG with sharp shapes. when: 'YYYY:MM:DD HH:MM:SS' or None (no EXIF date, like a WhatsApp copy)."""
    r = random.Random(seed)
    im = Image.new("RGB", size, (20, 20, 20) if dark else tuple(r.randrange(120, 240) for _ in range(3)))
    d = ImageDraw.Draw(im)
    for _ in range(60):
        x, y = r.randrange(size[0]), r.randrange(size[1])
        w, h = r.randrange(20, 300), r.randrange(20, 300)
        c = tuple(r.randrange(0, 40) for _ in range(3)) if dark else tuple(r.randrange(256) for _ in range(3))
        (d.ellipse if r.random() < .5 else d.rectangle)([x, y, x + w, y + h], fill=c, outline=(0, 0, 0), width=3)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    exif = Image.Exif()
    if camera:
        exif[271] = "TestCam"                                  # Make
    if when:
        exif.get_ifd(0x8769)[36867] = when                     # DateTimeOriginal
    im.save(path, "JPEG", quality=90, exif=exif)
    return path
