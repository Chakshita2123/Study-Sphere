import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  MAX_MATERIAL_BYTES,
  prepareStudyMaterialFromUpload,
} from '../services/aiMaterial.service';

async function buildDocxBuffer(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  const body = paragraphs
    .map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`)
    .join('');
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function buildPptxBuffer(slides: Array<{ id: number; text: string }>): Promise<Buffer> {
  const zip = new JSZip();

  const sldIds = slides
    .map((s) => `<p:sldId id="${255 + s.id}" r:id="rId${s.id}"/>`)
    .join('');
  zip.file(
    'ppt/presentation.xml',
    `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst>${sldIds}</p:sldIdLst></p:presentation>`,
  );

  const rels = slides
    .map(
      (s) =>
        `<Relationship Id="rId${s.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${s.id}.xml"/>`,
    )
    .join('');
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`,
  );

  for (const s of slides) {
    zip.file(
      `ppt/slides/slide${s.id}.xml`,
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${s.text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
    );
  }

  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('aiMaterial.service validation and extraction', () => {
  it('validates PDF, PNG, JPEG, WEBP, and TXT by magic bytes', async () => {
    const pdf = await prepareStudyMaterialFromUpload({
      buffer: Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'),
      originalName: 'notes.pdf',
    });
    expect(pdf.kind).toBe('pdf');
    expect('base64Data' in pdf && pdf.mimeType).toBe('application/pdf');

    const png = await prepareStudyMaterialFromUpload({
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]),
      originalName: 'diagram.png',
    });
    expect(png.kind).toBe('image');
    expect('base64Data' in png && png.mimeType).toBe('image/png');

    const jpeg = await prepareStudyMaterialFromUpload({
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]),
      originalName: 'board.jpg',
    });
    expect(jpeg.kind).toBe('image');
    expect('base64Data' in jpeg && jpeg.mimeType).toBe('image/jpeg');

    const webp = await prepareStudyMaterialFromUpload({
      buffer: Buffer.concat([
        Buffer.from('RIFF'),
        Buffer.from([0x24, 0x00, 0x00, 0x00]),
        Buffer.from('WEBP'),
        Buffer.from('VP8 '),
      ]),
      originalName: 'photo.webp',
    });
    expect(webp.kind).toBe('image');
    expect('base64Data' in webp && webp.mimeType).toBe('image/webp');

    const txt = await prepareStudyMaterialFromUpload({
      buffer: Buffer.from(
        'Bankers algorithm checks whether granting a resource request leaves the system in a safe state.',
      ),
      originalName: 'deadlock.txt',
    });
    expect(txt.kind).toBe('txt');
    expect('extractedText' in txt && txt.extractedText).toContain('Bankers algorithm');
  });

  it('rejects spoofed extensions, empty files, encrypted PDFs, and files exceeding 10 MB', async () => {
    // Executable MZ header disguised as .pdf
    await expect(
      prepareStudyMaterialFromUpload({
        buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]),
        originalName: 'fake.pdf',
      }),
    ).rejects.toMatchObject({ code: 'MATERIAL_UNSUPPORTED' });

    // Random binary bytes disguised as .txt
    await expect(
      prepareStudyMaterialFromUpload({
        buffer: Buffer.from([0x00, 0x01, 0x02, 0x41, 0x42]),
        originalName: 'binary.txt',
      }),
    ).rejects.toMatchObject({ code: 'MATERIAL_UNSUPPORTED' });

    await expect(
      prepareStudyMaterialFromUpload({
        buffer: Buffer.alloc(0),
        originalName: 'empty.pdf',
      }),
    ).rejects.toMatchObject({ code: 'MATERIAL_EMPTY' });

    await expect(
      prepareStudyMaterialFromUpload({
        buffer: Buffer.alloc(MAX_MATERIAL_BYTES + 1, 0x41),
        originalName: 'huge.txt',
      }),
    ).rejects.toMatchObject({ code: 'MATERIAL_TOO_LARGE' });

    await expect(
      prepareStudyMaterialFromUpload({
        buffer: Buffer.from('%PDF-1.7\n1 0 obj\n<< /Encrypt 2 0 R >>\nendobj'),
        originalName: 'locked.pdf',
      }),
    ).rejects.toMatchObject({ code: 'MATERIAL_ENCRYPTED' });
  });

  it('extracts DOCX text and PPTX text with preserved slide numbers', async () => {
    const docxBuf = await buildDocxBuffer([
      'Database Normalization & Functional Dependencies',
      'Boyce-Codd Normal Form requires every determinant to be a candidate key.',
    ]);
    const docx = await prepareStudyMaterialFromUpload({
      buffer: docxBuf,
      originalName: 'dbms-notes.docx',
    });
    expect(docx.kind).toBe('docx');
    if ('extractedText' in docx) {
      expect(docx.extractedText).toContain('Database Normalization');
      expect(docx.extractedText).toContain('Boyce-Codd Normal Form');
    }

    const pptxBuf = await buildPptxBuffer([
      { id: 1, text: 'TCP Congestion Control Overview & Slow Start' },
      { id: 2, text: 'AIMD and Fast Recovery threshold halving rules' },
    ]);
    const pptx = await prepareStudyMaterialFromUpload({
      buffer: pptxBuf,
      originalName: 'cn-lecture.pptx',
    });
    expect(pptx.kind).toBe('pptx');
    if ('extractedText' in pptx) {
      expect(pptx.extractedText).toContain('[Slide 1]\nTCP Congestion Control');
      expect(pptx.extractedText).toContain('[Slide 2]\nAIMD and Fast Recovery');
    }
  });

  it('rejects image-only PPTX/DOCX files with a clear "no text found" message and encrypted OOXML archives', async () => {
    const imageOnlyPptx = await buildPptxBuffer([
      { id: 1, text: '' },
      { id: 2, text: '   ' },
    ]);

    await expect(
      prepareStudyMaterialFromUpload({
        buffer: imageOnlyPptx,
        originalName: 'scanned-slides.pptx',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'MATERIAL_NO_TEXT',
    });

    const encryptedZip = new JSZip();
    encryptedZip.file('EncryptedPackage', 'encrypted-bytes');
    const encryptedBuf = await encryptedZip.generateAsync({ type: 'nodebuffer' });

    await expect(
      prepareStudyMaterialFromUpload({
        buffer: encryptedBuf,
        originalName: 'protected.docx',
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'MATERIAL_ENCRYPTED',
    });
  });
});
