import * as pdfjs from 'pdfjs-dist';

/** Renders a PDF into the root element: the first `preRender` pages immediately, the rest lazily while scrolling. */
let observer: IntersectionObserver | null = null;

export async function mountPdf(root: HTMLElement, base64: string, workerUri: string, preRender: number): Promise<void> {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUri;
  observer?.disconnect(); // a repeated load must not leak the previous observer
  root.innerHTML = '';
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  let doc: pdfjs.PDFDocumentProxy;
  try {
    doc = await pdfjs.getDocument({ data: bytes }).promise;
  } catch (e) {
    root.textContent = `This PDF could not be opened: ${(e as Error).message}`;
    return;
  }
  const draw = async (n: number, canvas: HTMLCanvasElement) => {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 1.4 });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
    canvas.style.height = 'auto'; // keep the page's real aspect ratio
  };
  const lazy = (observer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const c = e.target as HTMLCanvasElement;
      lazy.unobserve(c);
      void draw(Number(c.dataset.page), c);
    }
  }, { rootMargin: '600px' }));
  for (let n = 1; n <= doc.numPages; n++) {
    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-page';
    canvas.dataset.page = String(n);
    canvas.style.width = '100%';
    canvas.style.height = '800px';
    root.append(canvas);
    if (n <= preRender) await draw(n, canvas);
    else lazy.observe(canvas);
  }
}
