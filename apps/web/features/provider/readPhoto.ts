const MAX_SIDE = 1200;
/** Papers need more detail, so that small print stays readable. */
const MAX_PAPER_SIDE = 2400;

/** Drawing a photo again also drops the location stored inside the file. */
async function draw(file: File, maxSide: number): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Photos cannot be prepared on this device');
  // A see-through photo would turn black as a JPEG.
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas;
}

/** Shrinks a picked photo and returns it as a data URL. */
export async function readPhoto(file: File): Promise<string> {
  return (await draw(file, MAX_SIDE)).toDataURL('image/jpeg', 0.85);
}

/** Shrinks a photo of a paper and returns it as a file with the same name. */
export async function shrinkPhoto(file: File): Promise<File> {
  const canvas = await draw(file, MAX_PAPER_SIDE);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Photos cannot be prepared on this device');
  return new File([blob], file.name, { type: 'image/jpeg' });
}
