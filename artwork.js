/* The sample photograph is embedded so its color plates also work when opened from disk. */
window.PrintArtwork = {
  async make() {
    const image = new Image();
    image.src = window.citrusPhoto;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 820;
    const g = canvas.getContext('2d');
    const ink = '#192f70';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1080, 820);

    // The crop marks sit outside the trim, as they would on a printer's proof.
    g.strokeStyle = '#312f36';
    g.lineWidth = 1.4;
    for (const x of [38, 1042]) {
      for (const y of [44, 752]) {
        const dx = x < 100 ? -1 : 1;
        const dy = y < 100 ? -1 : 1;
        g.beginPath();
        g.moveTo(x + dx * 7, y);
        g.lineTo(x + dx * 23, y);
        g.moveTo(x, y + dy * 7);
        g.lineTo(x, y + dy * 23);
        g.stroke();
      }
    }

    g.save();
    g.beginPath();
    g.rect(38, 44, 1004, 708);
    g.clip();
    g.fillStyle = '#ffdf50';
    g.fillRect(38, 44, 1004, 708);
    g.fillStyle = ink;
    g.textBaseline = 'alphabetic';

    // Keep the masthead aligned to the trim across browser font fallbacks.
    g.font = '900 255px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    const title = 'CITRUS';
    const widths = [...title].map(letter => g.measureText(letter).width);
    const tracking = -12;
    const titleWidth = widths.reduce((sum, width) => sum + width, 0) + tracking * (title.length - 1);
    g.save();
    g.translate(51, 270);
    g.scale(976 / titleWidth, 1.13);
    let pen = 0;
    [...title].forEach((letter, i) => {
      g.fillText(letter, pen, 0);
      pen += widths[i] + tracking;
    });
    g.restore();

    g.imageSmoothingQuality = 'high';
    const specimenWidth = 660;
    const specimenHeight = specimenWidth * image.naturalHeight / image.naturalWidth;
    g.drawImage(image, 378, 119, specimenWidth, specimenHeight);

    g.fillStyle = ink;
    g.font = 'italic 86px Georgia, "Times New Roman", serif';
    g.fillText('Ruby', 69, 553);
    g.fillText('Red', 68, 624);
    g.fillRect(76, 654, 47, 3);
    g.font = '500 22px "Helvetica Neue", Arial, sans-serif';
    g.fillText('Citrus × paradisi', 74, 696);
    g.restore();

    g.fillStyle = '#24242b';
    g.font = 'bold 15px "Courier New", monospace';
    g.fillText('FIG. 01    /    GRAPEFRUIT', 38, 793);
    const inks = ['#00a6ca', '#ed2773', '#ffd234', '#24242b'];
    inks.forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect(901 + i * 35, 780, 35, 15);
    });
    return canvas;
  }
};
