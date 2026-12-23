import { PDFCheckBox, PDFDocument, PDFDropdown, PDFRadioGroup, PDFTextField } from 'pdf-lib';

// Ouvrir un fichier : un PDF tel quel, une image devient un PDF d'une page A4. Le fichier ne quitte pas l'ordinateur.

const A4 = [595.28, 841.89];

// Les champs d'un formulaire PDF que l'on sait remplir (texte, case, liste, choix unique), avec leur valeur actuelle.
function formFields(doc) {
  return doc.getForm().getFields().map(field => {
    const name = field.getName();
    if (field instanceof PDFTextField) return { name, type: 'text', value: field.getText() || '' };
    if (field instanceof PDFCheckBox) return { name, type: 'check', value: field.isChecked() };
    if (field instanceof PDFDropdown || field instanceof PDFRadioGroup) {
      const value = field instanceof PDFDropdown ? field.getSelected()[0] : field.getSelected();
      return { name, type: 'choice', options: field.getOptions(), value: value || '' };
    }
    return null;
  }).filter(Boolean);
}

// Une source : les octets du PDF, la taille de chaque page (sans rotation) et sa rotation d'origine, les champs du formulaire.
export async function readPdf(bytes, name) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages().map(page => {
    const { width, height } = page.getCropBox();
    return { width, height, rotate: ((page.getRotation().angle % 360) + 360) % 360 };
  });
  return { id: crypto.randomUUID(), name, bytes, pages, fields: formFields(doc) };
}

// Une photo (JPEG, PNG, WebP…) posée au milieu d'une page A4, dans le sens qui lui va.
export async function imageToPdf(jpegDataUrl, width, height) {
  const doc = await PDFDocument.create();
  const [pageWidth, pageHeight] = width > height ? [A4[1], A4[0]] : A4;
  const margin = 24;
  const scale = Math.min((pageWidth - 2 * margin) / width, (pageHeight - 2 * margin) / height);
  const image = await doc.embedJpg(jpegDataUrl);
  const page = doc.addPage([pageWidth, pageHeight]);
  page.drawImage(image, { x: (pageWidth - width * scale) / 2, y: (pageHeight - height * scale) / 2, width: width * scale, height: height * scale });
  return doc.save();
}

export { A4 };
