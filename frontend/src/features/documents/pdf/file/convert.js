import { serverConvert } from '../../convert/server.js';

// Un fichier Word, LibreOffice, Excel ou PowerPoint ouvert dans l'éditeur devient d'abord un PDF, sur le serveur (LibreOffice).
export const OFFICE = /\.(docx?|odt|rtf|txt|xlsx?|ods|csv|pptx?|odp)$/i;
export const ACCEPT = 'application/pdf,image/*,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.odp';

export const convertToPdf = file => serverConvert(file, 'pdf');
