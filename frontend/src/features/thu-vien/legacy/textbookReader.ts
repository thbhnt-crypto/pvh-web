/**
 * Trình đọc SGK theo từng trang chép từ `phan-van-hon-local/thu-vien-so/public/textbooks.js` (khối `reader`).
 *
 * Các chỉnh sửa tối thiểu để chạy sạch trong React (AGY-M1 phần C):
 * 1. Đóng gói thành hàm `mountTextbookReader(root, options)` trả về hàm cleanup thay vì IIFE tự chạy.
 * 2. Nhận `apiPrefix` (`/thu-vien-so/api`) và tìm phần tử DOM trong phạm vi `root`.
 * 3. Dùng `AbortController` để hủy fetch và gỡ toàn bộ listener khi component React unmount.
 * 4. Giữ nguyên cách đọc gốc: chỉ tải ảnh trang đang xem, zoom 70%–180% (±15%), phím mũi tên trái/phải,
 *    nút tải lại khi lỗi trang, lưu vị trí trong `localStorage` (`pvh-textbook-page:<bookId>`).
 */
import type { TextbookContentResponse } from '../api';
import { schoolLibraryApi } from '../physicalApi';

export interface TextbookReaderOptions {
  bookId: string;
  apiPrefix: string;
  syncServerProgress?: boolean;
  onLoaded?: (data: TextbookContentResponse) => void;
}

export function mountTextbookReader(
  root: HTMLElement,
  options: TextbookReaderOptions,
): () => void {
  const { bookId, apiPrefix, syncServerProgress = false, onLoaded } = options;

  const titleEl = root.querySelector<HTMLElement>('#textbook-reader-title');
  const status = root.querySelector<HTMLElement>('#textbook-reader-status');
  const image = root.querySelector<HTMLImageElement>('#textbook-page-image');
  const errorBox = root.querySelector<HTMLElement>('#textbook-page-error');
  const previous = root.querySelector<HTMLButtonElement>('#textbook-prev');
  const next = root.querySelector<HTMLButtonElement>('#textbook-next');
  const input = root.querySelector<HTMLInputElement>('#textbook-page');
  const totalEl = root.querySelector<HTMLElement>('#textbook-total');
  const stage = root.querySelector<HTMLElement>('#textbook-page-stage');
  const retryBtn = root.querySelector<HTMLButtonElement>('#textbook-retry');
  const zoomInBtn = root.querySelector<HTMLButtonElement>('#textbook-zoom-in');
  const zoomOutBtn = root.querySelector<HTMLButtonElement>('#textbook-zoom-out');
  const zoomValueEl = root.querySelector<HTMLElement>('#textbook-zoom-value');
  const sourceNote = root.querySelector<HTMLElement>('#textbook-reader-source');

  if (
    !titleEl ||
    !status ||
    !image ||
    !errorBox ||
    !previous ||
    !next ||
    !input ||
    !totalEl ||
    !stage ||
    !retryBtn ||
    !zoomInBtn ||
    !zoomOutBtn ||
    !zoomValueEl ||
    !sourceNote
  ) {
    return () => {};
  }

  const controller = new AbortController();
  const storageKey = `pvh-textbook-page:${bookId}`;
  let disposed = false;
  let current = 0;
  let pages: string[] = [];
  let zoom = 100;
  let loadId = 0;

  const cleanups: Array<() => void> = [];
  const listen = <T extends EventTarget>(
    el: T,
    type: string,
    handler: EventListener,
  ) => {
    el.addEventListener(type, handler);
    cleanups.push(() => el.removeEventListener(type, handler));
  };

  const paint = () => {
    if (!pages.length) return;
    const ticket = ++loadId;
    image.hidden = true;
    errorBox.hidden = true;
    status.textContent = `Đang tải trang ${current + 1}…`;
    image.alt = `Trang ${current + 1} của ${titleEl.textContent || 'sách giáo khoa'}`;
    image.onload = () => {
      if (disposed || ticket !== loadId) return;
      image.hidden = false;
      status.textContent = `Trang ${current + 1} / ${pages.length}`;
      try {
        localStorage.setItem(storageKey, String(current));
      } catch {
        // Ignore storage errors
      }
    };
    image.onerror = () => {
      if (disposed || ticket !== loadId) return;
      image.hidden = true;
      errorBox.hidden = false;
      status.textContent = `Chưa tải được trang ${current + 1}. Bạn có thể thử lại hoặc mở tại nguồn.`;
    };
    image.src = pages[current];
    input.value = String(current + 1);
    previous.disabled = current === 0;
    next.disabled = current === pages.length - 1;
    input.disabled = false;
    stage.scrollLeft = 0;
  };

  const move = (position: number) => {
    if (!Number.isFinite(position) || !pages.length) return;
    current = Math.max(0, Math.min(pages.length - 1, Math.floor(position)));
    paint();
    if (syncServerProgress) {
      void schoolLibraryApi
        .saveReadingProgress(`sgk:${bookId}`, {
          pageIndex: current,
          totalPages: pages.length,
          location: `page:${current + 1}`,
        })
        .catch(() => {});
    }
  };

  const setZoom = (value: number) => {
    zoom = Math.max(70, Math.min(180, value));
    image.style.width = `${zoom}%`;
    zoomValueEl.textContent = `${zoom}%`;
  };

  listen(previous, 'click', () => move(current - 1));
  listen(next, 'click', () => move(current + 1));
  listen(input, 'change', () => move(Number(input.value) - 1));
  listen(retryBtn, 'click', paint);
  listen(zoomInBtn, 'click', () => setZoom(zoom + 15));
  listen(zoomOutBtn, 'click', () => setZoom(zoom - 15));
  listen(root, 'keydown', event => {
    const keyEvent = event as KeyboardEvent;
    const tagName = (keyEvent.target as HTMLElement | null)?.tagName || '';
    if (['INPUT', 'BUTTON', 'A'].includes(tagName)) return;
    if (keyEvent.key === 'ArrowRight') {
      keyEvent.preventDefault();
      move(current + 1);
    } else if (keyEvent.key === 'ArrowLeft') {
      keyEvent.preventDefault();
      move(current - 1);
    }
  });

  void (async () => {
    try {
      const response = await fetch(
        `${apiPrefix}/textbooks/books/${encodeURIComponent(bookId)}/content`,
        {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        },
      );
      const payload = (await response.json().catch(() => ({}))) as Partial<TextbookContentResponse> & {
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.pages) || !payload.book) {
        throw new Error(payload.error || 'Nguồn sách đang gián đoạn.');
      }
      if (disposed) return;

      const data = payload as TextbookContentResponse;
      onLoaded?.(data);
      pages = data.pages;
      titleEl.textContent = data.book.title;
      totalEl.textContent = ` / ${pages.length}`;
      input.max = String(pages.length);

      const extLink = document.createElement('a');
      extLink.href = data.source;
      extLink.target = '_blank';
      extLink.rel = 'noopener noreferrer';
      extLink.textContent = 'Nguồn NXB Giáo dục Việt Nam';
      sourceNote.replaceChildren(extLink, document.createTextNode(` · ${data.usage}`));

      try {
        const saved = Number(localStorage.getItem(storageKey));
        if (Number.isFinite(saved)) {
          current = Math.max(0, Math.min(pages.length - 1, Math.floor(saved)));
        }
      } catch {
        // Ignore storage errors
      }
      if (syncServerProgress) {
        try {
          const remoteProgress = await schoolLibraryApi.getReadingProgress(`sgk:${bookId}`);
          if (!disposed && remoteProgress && Number.isFinite(remoteProgress.pageIndex)) {
            current = Math.max(
              0,
              Math.min(pages.length - 1, Math.floor(remoteProgress.pageIndex)),
            );
          }
        } catch {
          // Ignore server progress lookup errors
        }
      }
      if (disposed) return;
      paint();
    } catch (error) {
      if (disposed || (error instanceof Error && error.name === 'AbortError')) return;
      status.textContent =
        error instanceof Error ? error.message : 'Chưa mở được nội dung tại nguồn NXB.';
    }
  })();

  return () => {
    disposed = true;
    controller.abort();
    image.onload = null;
    image.onerror = null;
    cleanups.forEach(fn => fn());
  };
}
