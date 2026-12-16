/**
 * Normalizes messy line breaks and repeated spaces while keeping paragraph structure intact.
 */
export function cleanDocumentText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\f\v]+/g, ' ')
    .replace(/ +/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function findBestSplitBoundary(text, start, tentativeEnd, minBreak) {
  const slice = text.slice(start, tentativeEnd);
  const minRelative = Math.max(0, minBreak - start);

  // Prefer paragraph break, then sentence end, then newline, then space
  const candidates = [
    slice.lastIndexOf('\n\n'),
    Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('? '),
      slice.lastIndexOf('! ')
    ),
    slice.lastIndexOf('\n'),
    slice.lastIndexOf(' '),
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const idx = candidates[i];
    if (idx >= minRelative) {
      // Include trailing punctuation for sentence endings
      const adjustment = i === 1 ? 1 : 0;
      return start + idx + adjustment;
    }
  }

  return tentativeEnd;
}

/**
 * Splits a string into overlapping chunks while respecting word/sentence boundaries.
 */
export function splitTextIntoChunks(
  rawText,
  { chunkSize = 800, overlap = 150 } = {}
) {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new Error('chunkSize must be a positive integer.');
  }
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
    throw new Error('overlap must be >= 0 and strictly less than chunkSize.');
  }

  const text = cleanDocumentText(rawText);
  if (!text) {
    return [];
  }

  if (text.length <= chunkSize) {
    return [text];
  }

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    const tentativeEnd = Math.min(start + chunkSize, text.length);
    let end = tentativeEnd;

    if (tentativeEnd < text.length) {
      const minBreak = start + Math.floor(chunkSize * 0.6);
      end = findBestSplitBoundary(text, start, tentativeEnd, minBreak);
    }

    const piece = text.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }

    if (end >= text.length) {
      break;
    }

    let nextStart = Math.max(start + 1, end - overlap);
    while (nextStart < text.length && /\s/.test(text[nextStart])) {
      nextStart += 1;
    }

    start = nextStart > start ? nextStart : end;
  }

  return chunks;
}

/**
 * Chunks an array of extracted { pageNumber, text } records and assigns sequential chunkIndex values.
 */
export function chunkDocumentPages(
  pages,
  { chunkSize = 800, overlap = 150 } = {}
) {
  const result = [];
  let chunkIndex = 0;

  for (const page of pages || []) {
    const pageChunks = splitTextIntoChunks(page.text, { chunkSize, overlap });
    for (const content of pageChunks) {
      result.push({
        chunkIndex,
        pageNumber: page.pageNumber ?? null,
        content,
      });
      chunkIndex += 1;
    }
  }

  return result;
}
