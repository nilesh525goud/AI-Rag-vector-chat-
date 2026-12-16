/**
 * Stateful SSE parser safe against split TCP chunks and CRLF line endings.
 */
export function createSseParser(onEvent) {
  let buffer = '';

  const processLine = (rawLine) => {
    const line = rawLine.trim();
    if (!line || line.startsWith(':')) {
      return;
    }
    if (!line.startsWith('data:')) {
      return;
    }

    const jsonText = line.slice(5).trim();
    if (!jsonText || jsonText === '[DONE]') {
      return;
    }

    const parsed = JSON.parse(jsonText);
    onEvent(parsed);
  };

  return {
    feed(chunkText) {
      buffer += String(chunkText || '').replace(/\r\n/g, '\n');

      let boundaryIndex = buffer.indexOf('\n');
      while (boundaryIndex !== -1) {
        const line = buffer.slice(0, boundaryIndex);
        buffer = buffer.slice(boundaryIndex + 1);
        processLine(line);
        boundaryIndex = buffer.indexOf('\n');
      }
    },
    flush() {
      if (buffer.trim()) {
        processLine(buffer);
      }
      buffer = '';
    },
  };
}
