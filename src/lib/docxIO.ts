import mammoth from 'mammoth';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

export async function importPaperFile(
  file: File
): Promise<{ title: string; content: string }> {
  const baseTitle = file.name.replace(/\.(docx|txt|md)$/i, '').trim() || 'Untitled Paper';
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const cleaned = result.value
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { title: baseTitle, content: cleaned };
  }

  const text = await file.text();
  return {
    title: baseTitle,
    content: text.replace(/\r\n/g, '\n').trim(),
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(title: string): string {
  return (title || 'research-paper')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 80);
}

export async function exportPaperDocx(title: string, content: string): Promise<void> {
  const blocks = content.split(/\n\s*\n/).filter((b) => b.trim().length > 0);
  const paragraphs: Paragraph[] = [];

  if (title.trim()) {
    paragraphs.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 280 },
        children: [
          new TextRun({
            text: title.trim(),
            font: 'Times New Roman',
            size: 32,
            bold: true,
          }),
        ],
      })
    );
  }

  for (const block of blocks) {
    const trimmed = block.trim();
    const isHeading =
      /^#{1,3}\s+/.test(trimmed) ||
      (trimmed.length < 70 &&
        !trimmed.endsWith('.') &&
        /^(Abstract|Introduction|Background|Related Work|Methodology|Methods|Materials and Methods|Results|Discussion|Conclusion|Conclusions|References|Acknowledgments|\d+(\.\d+)*\.?\s+[A-Z])/i.test(
          trimmed
        ));

    if (isHeading) {
      const cleanHeading = trimmed.replace(/^#{1,3}\s+/, '');
      paragraphs.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 260, after: 120 },
          children: [
            new TextRun({
              text: cleanHeading,
              font: 'Times New Roman',
              size: 26,
              bold: true,
            }),
          ],
        })
      );
    } else {
      const lines = trimmed.split('\n');
      const runs: TextRun[] = [];
      lines.forEach((line, idx) => {
        if (idx > 0) {
          runs.push(new TextRun({ break: 1 }));
        }
        runs.push(
          new TextRun({
            text: line,
            font: 'Times New Roman',
            size: 24,
          })
        );
      });

      paragraphs.push(
        new Paragraph({
          spacing: { after: 240, line: 480 },
          children: runs,
        })
      );
    }
  }

  // ATU University Thesis Guide specs (Sec. 1.3.4–1.3.7):
  // A4 (210mm x 297mm = 11906 x 16838 twips), Left margin 40mm (2268 twips),
  // Top/Right/Bottom margins 25mm (1417 twips), Times New Roman 12pt, double-spaced.
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1417, right: 1417, bottom: 1417, left: 2268 },
          },
        },
        children: paragraphs,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFilename(title)}.docx`);
}

export function exportPaperTxt(title: string, content: string): void {
  const blob = new Blob([`${title ? title + '\n\n' : ''}${content}`], {
    type: 'text/plain;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFilename(title)}.txt`);
}
