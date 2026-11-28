import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { libraryPath } from '../constants';

interface SlideItem {
  id: string;
  eyebrow: string;
  headingLines: [string, string];
  intro: string;
  ctaLabel: string;
  ctaTo: string;
  themeClass: string;
}

const SLIDES: SlideItem[] = [
  {
    id: 'students',
    eyebrow: 'Không gian đọc của học sinh THPT',
    headingLines: ['Mỗi trang sách,', 'một chân trời mới.'],
    intro: 'Tìm cuốn sách tiếp theo, đọc trực tuyến và lưu lại hành trình đọc của bạn.',
    ctaLabel: 'Khám phá kho sách',
    ctaTo: libraryPath('sach-giao-khoa'),
    themeClass: 'slide-students',
  },
  {
    id: 'books',
    eyebrow: 'Thư viện số Trường THPT Phan Văn Hớn',
    headingLines: ['Chủ động đọc.', 'Tự tin khám phá.'],
    intro: 'Một cuốn sách hay có thể mở đầu cho một câu hỏi mới, một ý tưởng mới.',
    ctaLabel: 'Giới thiệu thư viện',
    ctaTo: libraryPath('gioi-thieu'),
    themeClass: 'slide-books',
  },
  {
    id: 'shelves',
    eyebrow: 'Kết nối tri thức',
    headingLines: ['Đọc hôm nay,', 'hiểu thêm ngày mai.'],
    intro: 'Theo dõi thông tin giáo dục, hoạt động học tập và tin tức dành cho bậc THPT.',
    ctaLabel: 'Xem tin giáo dục',
    ctaTo: libraryPath('danh-muc/tin-tuc-su-kien'),
    themeClass: 'slide-shelves',
  },
  {
    id: 'study',
    eyebrow: 'Không gian tự học',
    headingLines: ['Tập trung học tập,', 'nuôi dưỡng ý tưởng.'],
    intro: 'Khám phá sách giáo khoa và học liệu tham khảo, học theo nhịp riêng của bạn.',
    ctaLabel: 'Xem học liệu THPT',
    ctaTo: libraryPath('tai-lieu-thpt'),
    themeClass: 'slide-study',
  },
  {
    id: 'window',
    eyebrow: 'Thói quen đọc bền lâu',
    headingLines: ['Chậm lại một chút,', 'đọc sâu hơn mỗi ngày.'],
    intro: 'Chọn sách yêu thích, đánh dấu vị trí và quay lại hành trình đọc bất cứ khi nào.',
    ctaLabel: 'Bắt đầu đọc sách',
    ctaTo: libraryPath('tra-cuu-truc-tuyen'),
    themeClass: 'slide-window',
  },
];

export const HeroSlideshow: React.FC = () => {
  const [selected, setSelected] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  const goTo = useCallback((index: number) => {
    setSelected((index + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused || interacting) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSelected(prev => (prev + 1) % SLIDES.length);
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [paused, interacting]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(selected + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(selected - 1);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('a,button')) return;
    pointerStartRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    if (event.pointerType === 'mouse' && sectionRef.current?.setPointerCapture) {
      try {
        sectionRef.current.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture failures on synthetic pointer events
      }
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      goTo(selected + (dx < 0 ? 1 : -1));
    }
    pointerStartRef.current = null;
  };

  return (
    <section
      ref={sectionRef}
      className="school-slideshow"
      aria-label="Thông điệp thư viện"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setInteracting(false);
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerStartRef.current = null;
      }}
    >
      {SLIDES.map((slide, index) => {
        const active = index === selected;
        return (
          <article
            key={slide.id}
            className={`school-slide ${slide.themeClass}${active ? ' active' : ''}`}
            data-slide={index}
            aria-hidden={!active}
          >
            <div className="tv-container">
              <div className="school-slide-copy">
                <p className="school-eyebrow">{slide.eyebrow}</p>
                <h1>
                  {slide.headingLines[0]}
                  <br />
                  {slide.headingLines[1]}
                </h1>
                <p className="school-slide-intro">{slide.intro}</p>
                <Link
                  className="school-hero-button"
                  to={slide.ctaTo}
                  tabIndex={active ? 0 : -1}
                >
                  {slide.ctaLabel}
                </Link>
              </div>
            </div>
          </article>
        );
      })}

      <div className="school-slide-controls">
        <button
          type="button"
          className="slide-step"
          aria-label="Banner trước"
          onClick={() => goTo(selected - 1)}
        >
          ‹
        </button>

        {SLIDES.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            data-slide-to={index}
            aria-label={`Banner ${index + 1}`}
            aria-pressed={index === selected}
            onClick={() => goTo(index)}
          />
        ))}

        <button
          type="button"
          className="slide-step"
          aria-label="Banner sau"
          onClick={() => goTo(selected + 1)}
        >
          ›
        </button>

        <button
          type="button"
          className="slide-pause"
          aria-pressed={paused}
          onClick={() => setPaused(prev => !prev)}
        >
          {paused ? 'Tiếp tục' : 'Tạm dừng'}
        </button>
      </div>
    </section>
  );
};
