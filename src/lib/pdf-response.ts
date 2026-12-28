/** Shown in the browser, never run by it, and never kept by a shared cache. */
export const pdfResponse = (bytes: Uint8Array<ArrayBuffer>, name: string) =>
  new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      // The plain name is for old browsers; the other keeps Hindi letters.
      "Content-Disposition": `inline; filename="lesson.pdf"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "Cache-Control": "private, no-store",
    },
  });
