/**
 * Trình đọc sách mở (GDL) chép từ `phan-van-hon-local/thu-vien-so/public/open-library.js` (hàm `read()`).
 *
 * Các chỉnh sửa tối thiểu để chạy sạch trong React (AGY-M1 phần C):
 * 1. Đóng gói thành hàm `mountOpenBookReader(target, options)` trả về hàm cleanup thay vì IIFE tự chạy.
 * 2. Nhận `apiPrefix` (mặc định `/thu-vien-so/api`) và tìm phần tử con theo `target.querySelector(...)`.
 * 3. Tạm bỏ lời gọi `/loans` và `/loans/:id/progress` (tài khoản SQLite cũ), thay bằng lưu trang đang đọc
 *    trong `localStorage` (`pvh-open-book-page:<bookId>`) cho tới khi nối backend Java.
 * 4. Dùng `AbortController` để hủy fetch và gỡ toàn bộ listener khi component React unmount.
 * 5. Giữ nguyên cách dựng trang: khối chữ `.reading-text`, ảnh `<figure><img>` có fallback lỗi,
 *    âm thanh `<audio class="reading-audio" controls preload="none">` có fallback lỗi, phím mũi tên trái/phải.
 */
import type { LibraryBookDetailResponse } from '../api';
import { schoolLibraryApi } from '../physicalApi';

export interface OpenBookReaderOptions {
  bookId: number;
  apiPrefix: string;
  syncServerProgress?: boolean;
  onLoaded?: (data: LibraryBookDetailResponse) => void;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

export function mountOpenBookReader(
  target: HTMLElement,
  options: OpenBookReaderOptions,
): () => void {
  const { bookId, apiPrefix, syncServerProgress = false, onLoaded } = options;
  const status = target.querySelector<HTMLElement>('#read-status');
  const next = target.querySelector<HTMLButtonElement>('#read-next');
  const previous = target.querySelector<HTMLButtonElement>('#read-prev');
  const select = target.querySelector<HTMLSelectElement>('#read-page');
  const sheet = target.querySelector<HTMLElement>('#read-sheet');
  const count = target.querySelector<HTMLElement>('#read-count');

  if (!status || !next || !previous || !select || !sheet || !count) {
    return () => {};
  }

  const controller = new AbortController();
  const storageKey = `pvh-open-book-page:${bookId}`;
  let disposed = false;

  const cleanups: Array<() => void> = [];
  const listen = <T extends EventTarget>(
    el: T,
    type: string,
    handler: EventListener,
  ) => {
    el.addEventListener(type, handler);
    cleanups.push(() => el.removeEventListener(type, handler));
  };

  void (async () => {
    try {
      const response = await fetch(`${apiPrefix}/library/books/${bookId}/content`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => ({}))) as Partial<LibraryBookDetailResponse> & {
        error?: string;
      };
      if (!response.ok || !Array.isArray(payload.pages)) {
        throw new Error(payload.error || 'Chưa tải được nội dung sách. Hãy thử lại.');
      }
      if (disposed) return;

      const data = payload as LibraryBookDetailResponse;
      onLoaded?.(data);

      const pages = data.pages;
      let position = 0;
      try {
        const saved = Number(localStorage.getItem(storageKey));
        if (Number.isFinite(saved)) {
          position = Math.max(0, Math.min(Math.floor(saved), pages.length - 1));
        }
      } catch {
        // Ignore storage errors in restricted environments
      }

      if (syncServerProgress) {
        try {
          const remoteProgress = await schoolLibraryApi.getReadingProgress(String(bookId));
          if (!disposed && remoteProgress && Number.isFinite(remoteProgress.pageIndex)) {
            position = Math.max(
              0,
              Math.min(Math.floor(remoteProgress.pageIndex), pages.length - 1),
            );
            try {
              localStorage.setItem(storageKey, String(position));
            } catch {
              // Ignore local cache write error
            }
          }
        } catch {
          // Keep local position if unauthenticated or offline
        }
      }
      if (disposed) return;

      select.replaceChildren();
      pages.forEach((_, index) => {
        const option = make('option', '', `Trang ${index + 1}`);
        option.value = String(index);
        select.append(option);
      });

      const controls = () => {
        previous.disabled = position === 0;
        next.disabled = position === pages.length - 1;
        select.disabled = false;
      };

      const paint = () => {
        const currentPage = pages[position];
        const content = currentPage.blocks.map(block => {
          if (block.type === 'text') {
            return make('div', 'reading-text', block.value || '');
          }
          if (block.type === 'audio') {
            const player = make('audio', 'reading-audio');
            player.controls = true;
            player.preload = 'none';
            player.src = block.src || '';
            player.setAttribute('aria-label', 'Âm thanh của trang sách');
            const wrapper = make('div', 'reading-audio-block');
            const unavailable = make(
              'p',
              'open-result-count',
              'Tệp âm thanh ở nguồn hiện chưa truy cập được. Bạn vẫn có thể đọc chữ và xem hình trên trang này.',
            );
            unavailable.hidden = true;
            player.addEventListener('error', () => {
              player.hidden = true;
              unavailable.hidden = false;
            });
            wrapper.append(player, unavailable);
            return wrapper;
          }
          const figure = make('figure');
          const image = make('img');
          image.src = block.src || '';
          image.alt = block.alt || 'Minh họa trong sách';
          image.referrerPolicy = 'no-referrer';
          const missing = make(
            'p',
            'open-result-count',
            'Hình minh họa đang tải lại từ nguồn.',
          );
          missing.hidden = true;
          image.addEventListener('error', () => {
            image.hidden = true;
            missing.hidden = false;
          });
          figure.append(image, missing);
          return figure;
        });

        sheet.replaceChildren(...content);
        select.value = String(position);
        count.textContent = `${position + 1} / ${pages.length}`;
        controls();
      };

      const flip = (value: number) => {
        if (value < 0 || value >= pages.length || value === position) return;
        position = value;
        paint();
        try {
          localStorage.setItem(storageKey, String(position));
        } catch {
          // Ignore local storage errors
        }
        if (syncServerProgress) {
          status.textContent = `Đang đồng bộ vị trí trang ${position + 1} vào tài khoản trường…`;
          void schoolLibraryApi
            .saveReadingProgress(String(bookId), {
              pageIndex: position,
              totalPages: pages.length,
              location: `page:${position + 1}`,
            })
            .then(() => {
              if (!disposed) {
                status.textContent = `Đã lưu trang ${position + 1} / ${pages.length} theo tài khoản trường.`;
              }
            })
            .catch(() => {
              if (!disposed) {
                status.textContent = `Đã lưu tạm trang ${position + 1} trên trình duyệt này.`;
              }
            });
        } else {
          status.textContent = `Đã lưu tạm trang ${position + 1} trên trình duyệt này.`;
        }
      };

      listen(previous, 'click', () => flip(position - 1));
      listen(next, 'click', () => flip(position + 1));
      listen(select, 'change', () => flip(Number(select.value)));
      listen(target, 'keydown', event => {
        const keyEvent = event as KeyboardEvent;
        if (
          keyEvent.target === select ||
          !['ArrowLeft', 'ArrowRight'].includes(keyEvent.key)
        ) {
          return;
        }
        keyEvent.preventDefault();
        flip(position + (keyEvent.key === 'ArrowRight' ? 1 : -1));
      });

      status.textContent =
        (data.cached ? 'Đang đọc bản đã lưu. ' : '') +
        (syncServerProgress
          ? `Đang mở tại trang ${position + 1} / ${pages.length} (đồng bộ tài khoản trường).`
          : 'Vị trí đọc được lưu tạm trên trình duyệt này.');
      paint();
    } catch (error) {
      if (disposed || (error instanceof Error && error.name === 'AbortError')) return;
      status.textContent =
        error instanceof Error ? error.message : 'Chưa tải được nội dung sách.';
      next.disabled = true;
      previous.disabled = true;
      select.disabled = true;
    }
  })();

  return () => {
    disposed = true;
    controller.abort();
    cleanups.forEach(fn => fn());
  };
}
