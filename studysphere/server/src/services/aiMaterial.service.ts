import JSZip from 'jszip';
import { ApiError } from '../utils/ApiError';

export const MAX_MATERIAL_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_EXTRACTED_TEXT_CHARS = 45_000;
export const MIN_MEANINGFUL_TEXT_CHARS = 30;
export const MAX_PDF_PAGES = 60;

export type MaterialKind = 'pdf' | 'image' | 'pptx' | 'docx' | 'txt';

export type PreparedStudyMaterial =
  | {
      kind: 'pdf' | 'image';
      mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
      base64Data: string;
      fileName: string;
    }
  | {
      kind: 'pptx' | 'docx' | 'txt';
      extractedText: string;
      fileName: string;
    };

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function xmlToPlainText(xml: string, paragraphCloseTag: string): string {
  const withBreaks = xml
    .replace(/<w:tab\b[^>]*\/>/gi, ' ')
    .replace(/<w:br\b[^>]*\/>/gi, '\n')
    .replace(/<a:br\b[^>]*\/>/gi, '\n')
    .replace(new RegExp(`<\\/${paragraphCloseTag}>`, 'gi'), '\n');

  const stripped = withBreaks.replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(stripped)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function hasPdfMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

function hasPngMagicBytes(buffer: Buffer): boolean {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return buffer.length >= sig.length && sig.every((byte, idx) => buffer[idx] === byte);
}

function hasJpegMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

function hasWebpMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  return (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function hasZipMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06))
  );
}

function looksLikePlainUtf8Text(buffer: Buffer, originalName: string): boolean {
  if (!originalName.toLowerCase().endsWith('.txt')) {
    return false;
  }
  const sampleLen = Math.min(buffer.length, 8192);
  let controlBytes = 0;
  for (let i = 0; i < sampleLen; i += 1) {
    const byte = buffer[i]!;
    if (byte === 0x00) return false; // Binary / NUL byte
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) {
      controlBytes += 1;
    }
  }
  return controlBytes / Math.max(1, sampleLen) < 0.02;
}

function countMeaningfulChars(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]/gu);
  return matches ? matches.length : 0;
}

function estimatePdfPageCount(buffer: Buffer): number {
  const latin1 = buffer.toString('latin1');
  const matches = latin1.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

function isPdfEncrypted(buffer: Buffer): boolean {
  const latin1 = buffer.toString('latin1');
  return /\/Encrypt\b/.test(latin1);
}

async function extractDocxText(zip: JSZip): Promise<string> {
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw ApiError.badRequest(
      'This DOCX file appears corrupted or unreadable.',
      undefined,
      'MATERIAL_UNREADABLE',
    );
  }
  const docXml = await docFile.async('string');
  const parts = [xmlToPlainText(docXml, 'w:p')];

  const footnotesFile = zip.file('word/footnotes.xml');
  if (footnotesFile) {
    const fnXml = await footnotesFile.async('string');
    const fnText = xmlToPlainText(fnXml, 'w:p');
    if (fnText) parts.push(fnText);
  }

  return parts.filter(Boolean).join('\n\n');
}

async function getOrderedPptxSlidePaths(zip: JSZip): Promise<string[]> {
  const allSlidePaths = Object.keys(zip.files).filter((name) =>
    /^ppt\/slides\/slide\d+\.xml$/i.test(name),
  );

  const presFile = zip.file('ppt/presentation.xml');
  const relsFile = zip.file('ppt/_rels/presentation.xml.rels');

  if (presFile && relsFile) {
    try {
      const [presXml, relsXml] = await Promise.all([
        presFile.async('string'),
        relsFile.async('string'),
      ]);

      const relMap = new Map<string, string>();
      const relRegex = /<Relationship\b[^>]*>/gi;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const tag = relMatch[0];
        const idMatch = /\bId="([^"]+)"/i.exec(tag);
        const targetMatch = /\bTarget="([^"]+)"/i.exec(tag);
        if (idMatch?.[1] && targetMatch?.[1]) {
          const cleanTarget = targetMatch[1].replace(/^\/+/, '');
          const normalized = cleanTarget.startsWith('ppt/')
            ? cleanTarget
            : `ppt/${cleanTarget.replace(/^\.\.\//, '')}`;
          relMap.set(idMatch[1], normalized);
        }
      }

      const ordered: string[] = [];
      const sldRegex = /<p:sldId\b[^>]*r:id="([^"]+)"[^>]*\/?>/gi;
      let sldMatch: RegExpExecArray | null;
      while ((sldMatch = sldRegex.exec(presXml)) !== null) {
        const relId = sldMatch[1];
        const path = relId ? relMap.get(relId) : undefined;
        if (path && zip.file(path)) {
          ordered.push(path);
        }
      }

      if (ordered.length > 0) {
        return ordered;
      }
    } catch {
      // Fall back to numeric slide order
    }
  }

  return allSlidePaths.sort((a, b) => {
    const na = Number(/\d+/.exec(a)?.[0] ?? 0);
    const nb = Number(/\d+/.exec(b)?.[0] ?? 0);
    return na - nb;
  });
}

async function extractPptxText(zip: JSZip): Promise<string> {
  const slidePaths = await getOrderedPptxSlidePaths(zip);
  if (slidePaths.length === 0) {
    throw ApiError.badRequest(
      'This PPTX file does not contain readable slides.',
      undefined,
      'MATERIAL_UNREADABLE',
    );
  }

  const sections: string[] = [];
  for (let idx = 0; idx < slidePaths.length; idx += 1) {
    const slidePath = slidePaths[idx]!;
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    const slideXml = await slideFile.async('string');
    const slideText = xmlToPlainText(slideXml, 'a:p');

    const slideNumMatch = /slide(\d+)\.xml$/i.exec(slidePath);
    const notesPath = slideNumMatch?.[1]
      ? `ppt/notesSlides/notesSlide${slideNumMatch[1]}.xml`
      : null;
    const notesFile = notesPath ? zip.file(notesPath) : null;
    const notesText = notesFile ? xmlToPlainText(await notesFile.async('string'), 'a:p') : '';

    const combined = [slideText, notesText ? `Notes: ${notesText}` : ''].filter(Boolean).join('\n');
    if (combined) {
      sections.push(`[Slide ${idx + 1}]\n${combined}`);
    }
  }

  return sections.join('\n\n');
}

/**
 * Validates an uploaded study-material buffer strictly by magic bytes & container structure,
 * extracts text in-memory for PPTX/DOCX/TXT, or encodes PDF/image inline data for Gemini.
 */
export async function prepareStudyMaterialFromUpload(params: {
  buffer: Buffer;
  originalName: string;
}): Promise<PreparedStudyMaterial> {
  const { buffer, originalName } = params;
  const safeName = originalName.slice(0, 120) || 'uploaded-material';

  if (!buffer || buffer.length === 0) {
    throw ApiError.badRequest('The uploaded file is empty.', undefined, 'MATERIAL_EMPTY');
  }

  if (buffer.length > MAX_MATERIAL_BYTES) {
    throw ApiError.badRequest(
      'Uploaded file exceeds the 10 MB size limit.',
      undefined,
      'MATERIAL_TOO_LARGE',
    );
  }

  if (hasPdfMagicBytes(buffer)) {
    if (isPdfEncrypted(buffer)) {
      throw new ApiError(
        422,
        'This PDF appears to be password-protected or encrypted. Please remove the password and try again.',
        'MATERIAL_ENCRYPTED',
      );
    }
    const pageCount = estimatePdfPageCount(buffer);
    if (pageCount > MAX_PDF_PAGES) {
      throw ApiError.badRequest(
        `PDF exceeds the ${MAX_PDF_PAGES}-page limit (detected ${pageCount} pages). Please upload a smaller chapter or section.`,
        undefined,
        'MATERIAL_TOO_MANY_PAGES',
      );
    }
    return {
      kind: 'pdf',
      mimeType: 'application/pdf',
      base64Data: buffer.toString('base64'),
      fileName: safeName,
    };
  }

  if (hasPngMagicBytes(buffer)) {
    return {
      kind: 'image',
      mimeType: 'image/png',
      base64Data: buffer.toString('base64'),
      fileName: safeName,
    };
  }

  if (hasJpegMagicBytes(buffer)) {
    return {
      kind: 'image',
      mimeType: 'image/jpeg',
      base64Data: buffer.toString('base64'),
      fileName: safeName,
    };
  }

  if (hasWebpMagicBytes(buffer)) {
    return {
      kind: 'image',
      mimeType: 'image/webp',
      base64Data: buffer.toString('base64'),
      fileName: safeName,
    };
  }

  if (hasZipMagicBytes(buffer)) {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(buffer);
    } catch {
      throw ApiError.badRequest(
        'Could not open this document archive. The file may be corrupted.',
        undefined,
        'MATERIAL_UNREADABLE',
      );
    }

    if (zip.file('EncryptedPackage') || zip.file('EncryptionInfo')) {
      throw new ApiError(
        422,
        'This Office file is password-protected. Please remove the password and try again.',
        'MATERIAL_ENCRYPTED',
      );
    }

    const isDocx = Boolean(zip.file('word/document.xml'));
    const isPptx =
      Boolean(zip.file('ppt/presentation.xml')) ||
      Object.keys(zip.files).some((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k));

    if (!isDocx && !isPptx) {
      throw ApiError.badRequest(
        'Unsupported file type. Please upload a PDF, PNG, JPG, WEBP, PPTX, DOCX, or TXT file.',
        undefined,
        'MATERIAL_UNSUPPORTED',
      );
    }

    const kind = isPptx ? 'pptx' : 'docx';
    const extracted = isPptx ? await extractPptxText(zip) : await extractDocxText(zip);

    if (countMeaningfulChars(extracted) < MIN_MEANINGFUL_TEXT_CHARS) {
      throw new ApiError(
        422,
        'Almost no readable text was found in this file—it appears to contain mostly images or scanned slides. Try exporting it as a PDF or uploading images instead.',
        'MATERIAL_NO_TEXT',
      );
    }

    if (extracted.length > MAX_EXTRACTED_TEXT_CHARS) {
      throw ApiError.badRequest(
        `Extracted document text exceeds the ${MAX_EXTRACTED_TEXT_CHARS.toLocaleString()} character limit. Upload a shorter chapter or fewer slides.`,
        undefined,
        'MATERIAL_TOO_LONG',
      );
    }

    return {
      kind,
      extractedText: extracted,
      fileName: safeName,
    };
  }

  if (looksLikePlainUtf8Text(buffer, safeName)) {
    const text = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
    if (countMeaningfulChars(text) < MIN_MEANINGFUL_TEXT_CHARS) {
      throw new ApiError(
        422,
        'This text file does not contain enough readable study content.',
        'MATERIAL_NO_TEXT',
      );
    }
    if (text.length > MAX_EXTRACTED_TEXT_CHARS) {
      throw ApiError.badRequest(
        `Text file exceeds the ${MAX_EXTRACTED_TEXT_CHARS.toLocaleString()} character limit.`,
        undefined,
        'MATERIAL_TOO_LONG',
      );
    }
    return {
      kind: 'txt',
      extractedText: text,
      fileName: safeName,
    };
  }

  throw ApiError.badRequest(
    'Unsupported file type. Please upload a PDF, PNG, JPG, WEBP, PPTX, DOCX, or TXT file.',
    undefined,
    'MATERIAL_UNSUPPORTED',
  );
}
