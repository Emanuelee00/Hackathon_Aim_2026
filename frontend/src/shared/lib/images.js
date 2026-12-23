// Réduit une photo choisie sur l'ordinateur (1600 px au plus, JPEG ; PNG pour les logos, qui gardent leur transparence) avant de l'envoyer.
export function shrinkPhoto(file, max = 1600, type = 'image/jpeg') {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(image.src);
      resolve(canvas.toDataURL(type, 0.82));
    };
    image.onerror = () => reject(new Error('Cette image n’a pas pu être lue.'));
    image.src = URL.createObjectURL(file);
  });
}
