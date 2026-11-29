# Overprint

[Open the live print studio](https://kim2choi.github.io/overprint/)

Overprint is a four-color print studio for the desktop browser. Hide the magenta plate and the grapefruit’s red flesh turns yellow. Drag the plate out of alignment and color fringes appear along the lettering.

![Overprint showing ink separation and registration on the Citrus poster](preview.webp)

## Try it offline

Download [Overprint.html](Overprint.html) using GitHub’s **Download raw file** button, then open the file in a desktop browser. It includes the studio and the Citrus poster. Your images are processed locally.

- Choose an ink under **Ink plates**. Drag the print to move that plate, or use the arrow keys for one-pixel adjustments.
- Change **Dot spacing** and point at the print to inspect the screen through the 6× loupe.
- Use **Open image** to try a PNG, JPEG, WebP or AVIF. **Export PNG** saves the current view at 1080 × 820 pixels.

## Build and test

Open `index.html` to work from source. Run `python3 bundle.py` to rebuild the single-file edition. Open [the renderer test](tests/engine.html) locally to verify black plate isolation, exact pixel shifts and registration reset.
