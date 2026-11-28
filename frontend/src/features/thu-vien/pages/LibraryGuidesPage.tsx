import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { libraryPath } from '../constants';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  FileDown,
  LifeBuoy,
  MessageSquare,
  Quote,
  Search,
  Shield,
} from 'lucide-react';
import { foldVietnamese } from '../api';
import {
  GUIDE_ARTICLES,
  GUIDE_STEPS,
  GUIDE_TOPICS,
  LIBRARY_FAQ,
  LIBRARY_RULES,
  SCHOOL_DISPLAY_NAME,
  type GuideIconName,
} from '../data/schoolContent';
import '../styles/library-guides.css';

const GuideIcon: React.FC<{ name: GuideIconName; size?: number }> = ({ name, size = 20 }) => {
  switch (name) {
    case 'search':
      return <Search size={size} aria-hidden="true" />;
    case 'book':
      return <BookOpen size={size} aria-hidden="true" />;
    case 'download':
      return <FileDown size={size} aria-hidden="true" />;
    case 'shield':
      return <Shield size={size} aria-hidden="true" />;
    case 'quote':
      return <Quote size={size} aria-hidden="true" />;
    case 'clipboard':
      return <ClipboardCheck size={size} aria-hidden="true" />;
    case 'comments':
      return <MessageSquare size={size} aria-hidden="true" />;
  }
};

const GuideHubView: React.FC = () => {
  const [selectedStep, setSelectedStep] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    document.title = `Hướng dẫn | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  const selectStep = (index: number, shouldFocus = false) => {
    const next = (index + GUIDE_STEPS.length) % GUIDE_STEPS.length;
    setSelectedStep(next);
    if (shouldFocus) {
      tabRefs.current[next]?.focus();
    }
  };

  const handleTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      selectStep(index + 1, true);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      selectStep(index - 1, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectStep(0, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectStep(GUIDE_STEPS.length - 1, true);
    }
  };

  const filteredTopics = useMemo(() => {
    const words = foldVietnamese(searchTerm).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return GUIDE_TOPICS;
    return GUIDE_TOPICS.filter(topic => {
      const haystack = foldVietnamese(`${topic.shortTitle} ${topic.description}`);
      return words.every(word => haystack.includes(word));
    });
  }, [searchTerm]);

  const featuredFaq = [LIBRARY_FAQ[0], LIBRARY_FAQ[2], LIBRARY_FAQ[3], LIBRARY_FAQ[6]];
  const currentStep = GUIDE_STEPS[selectedStep];

  return (
    <div className="library-guide-hub tv-container">
      <header className="guide-hero">
        <div className="guide-hero-copy">
          <p className="guide-eyebrow">THƯ VIỆN SỐ · HƯỚNG DẪN SỬ DỤNG</p>
          <h1>
            Hướng dẫn sử dụng
            <br />
            thư viện số
          </h1>
          <p>
            Tra cứu, mượn sách, lưu vị trí đọc và tải tài liệu. Chọn chủ đề bạn cần hoặc bắt đầu
            với bốn bước bên dưới.
          </p>
          <a className="tv-btn-primary" href="#bat-dau-doc">
            Bắt đầu với 4 bước
          </a>
          <Link className="guide-hero-secondary" to={libraryPath('huong-dan/cau-hoi-thuong-gap')}>
            Xem câu hỏi thường gặp
          </Link>
        </div>

        <div className="guide-hero-art">
          <img
            src="/thu-vien/reading-lights.jpg"
            alt="Ảnh cảnh kệ sách và không gian đọc"
          />
          <div className="guide-hero-note">
            <BookOpen size={26} aria-hidden="true" />
            <span>
              Chọn sách. Mở trang mới.
              <small>Học theo nhịp của bạn.</small>
            </span>
          </div>
        </div>
      </header>

      <section className="guide-start" id="bat-dau-doc">
        <div className="guide-section-heading">
          <div>
            <p className="guide-eyebrow">LẦN ĐẦU SỬ DỤNG?</p>
            <h2>Hành trình đọc trong 4 bước</h2>
          </div>
          <p>Bấm từng bước để xem cách thao tác.</p>
        </div>

        <div className="guide-walkthrough">
          <div className="guide-step-tabs" role="tablist" aria-label="Các bước đọc sách">
            {GUIDE_STEPS.map((step, index) => (
              <button
                key={step.label}
                ref={el => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`guide-tab-${index}`}
                aria-controls={`guide-panel-${index}`}
                aria-selected={index === selectedStep}
                tabIndex={index === selectedStep ? 0 : -1}
                onClick={() => selectStep(index)}
                onKeyDown={event => handleTabKeyDown(event, index)}
              >
                <span className="guide-step-number">0{index + 1}</span>
                <span>{step.label}</span>
              </button>
            ))}
          </div>

          <div className="guide-step-panels">
            <section
              role="tabpanel"
              id={`guide-panel-${selectedStep}`}
              aria-labelledby={`guide-tab-${selectedStep}`}
              className="guide-step-panel"
            >
              <div className="guide-step-copy">
                <p className="guide-eyebrow">BƯỚC 0{selectedStep + 1}</p>
                <h3>{currentStep.title}</h3>
                <p>{currentStep.description}</p>
                <ul>
                  {currentStep.bullets.map(bullet => (
                    <li key={bullet}>
                      <Check size={14} aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
                <Link className="tv-btn-primary" to={currentStep.actionPath}>
                  {currentStep.actionLabel}
                </Link>
                <Link
                  className="guide-text-link"
                  to={libraryPath(`huong-dan/${currentStep.articleKey}`)}
                >
                  Xem hướng dẫn chi tiết
                </Link>
              </div>
              <figure className="guide-step-screen">
                <img
                  src={`/thu-vien/guides/${currentStep.image}.jpg`}
                  alt={`Giao diện thật: ${currentStep.label}`}
                  loading="lazy"
                />
                <figcaption>Giao diện minh họa trên thư viện</figcaption>
              </figure>
            </section>
          </div>
        </div>
      </section>

      <section className="guide-topics-section" id="chu-de">
        <div className="guide-section-heading">
          <div>
            <p className="guide-eyebrow">TRA CỨU NHANH</p>
            <h2>Bạn cần hỗ trợ việc gì?</h2>
          </div>
          <label className="guide-topic-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              id="guide-search"
              placeholder="Tìm mượn sách, mật khẩu, PDF…"
              aria-label="Tìm hướng dẫn"
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
            />
          </label>
        </div>

        <p className="open-result-count" role="status" aria-live="polite">
          {filteredTopics.length} chủ đề phù hợp
        </p>

        {filteredTopics.length > 0 ? (
          <div className="guide-topic-grid">
            {filteredTopics.map(topic => (
              <Link
                key={topic.key}
                className="guide-topic"
                to={libraryPath(`huong-dan/${topic.key}`)}
              >
                <span className={`guide-topic-icon tone-${topic.tone}`}>
                  <GuideIcon name={topic.icon} />
                </span>
                <div>
                  <h3>{topic.shortTitle}</h3>
                  <p>{topic.description}</p>
                  <span className="guide-card-action">Xem hướng dẫn ↗</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="guide-empty">
            Chưa có chủ đề phù hợp. Thử từ khóa “mật khẩu”, “đọc” hoặc “PDF”.
          </p>
        )}
      </section>

      <section className="guide-common">
        <div className="guide-section-heading">
          <div>
            <p className="guide-eyebrow">GIẢI ĐÁP NHANH</p>
            <h2>Những điều bạn thường hỏi</h2>
          </div>
          <Link className="guide-text-link" to={libraryPath('huong-dan/cau-hoi-thuong-gap')}>
            Xem tất cả câu hỏi
          </Link>
        </div>
        {featuredFaq.map(([question, answer]) => (
          <details key={question} className="guide-faq">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>

      <aside className="guide-help-strip">
        <span className="guide-topic-icon tone-blue">
          <LifeBuoy size={20} aria-hidden="true" />
        </span>
        <div>
          <h2>Cần hỗ trợ thêm?</h2>
          <p>Đọc phần hỏi đáp hoặc sử dụng các kênh liên hệ trên cổng trường.</p>
        </div>
        <a className="tv-btn-outline" href="/lienhe">
          Liên hệ cổng trường
        </a>
      </aside>
    </div>
  );
};

const GuideArticleView: React.FC<{ slug: string }> = ({ slug }) => {
  const isFaq = slug === 'cau-hoi-thuong-gap';
  const topic = GUIDE_TOPICS.find(item => item.key === slug) || GUIDE_TOPICS[0];

  const title = isFaq
    ? 'Câu hỏi thường gặp'
    : topic.key === 'noi-quy'
      ? 'Nội quy sử dụng thư viện số'
      : GUIDE_ARTICLES[topic.key]?.title || topic.shortTitle;

  const description = isFaq
    ? 'Giải đáp về tài khoản, lượt mượn, nguồn sách và tài liệu học tập.'
    : topic.description;

  const iconName: GuideIconName = isFaq ? 'comments' : topic.icon;
  const sections = isFaq
    ? []
    : topic.key === 'noi-quy'
      ? LIBRARY_RULES
      : GUIDE_ARTICLES[topic.key]?.sections || [];

  const artwork = isFaq ? '' : topic.image;
  const activeKey = isFaq ? 'cau-hoi-thuong-gap' : topic.key;

  useEffect(() => {
    document.title = `${title} | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, [title]);

  return (
    <div className="tv-container library-guide-article">
      <nav className="school-breadcrumb" aria-label="Đường dẫn trang">
        <Link to={libraryPath('/')}>Trang chủ</Link>
        <span>›</span>
        <Link to={libraryPath('huong-dan')}>Hướng dẫn</Link>
        <span>›</span>
        <span>{title}</span>
      </nav>

      <div className="guide-article-layout">
        <aside className="guide-article-sidebar">
          <Link className="guide-back" to={libraryPath('huong-dan')}>
            ← Tất cả hướng dẫn
          </Link>

          <p className="guide-sidebar-label">TRONG BÀI NÀY</p>
          <nav aria-label="Mục lục hướng dẫn">
            {isFaq ? (
              <a href="#noi-dung-huong-dan">Các câu hỏi và câu trả lời</a>
            ) : (
              sections.map(([heading], index) => (
                <a key={heading} href={`#muc-${index + 1}`}>
                  <span className="toc-idx">0{index + 1}</span>
                  <span>{heading}</span>
                </a>
              ))
            )}
          </nav>

          <p className="guide-sidebar-label">CHỦ ĐỀ KHÁC</p>
          <nav aria-label="Chủ đề hướng dẫn">
            {GUIDE_TOPICS.map(item => (
              <Link
                key={item.key}
                to={libraryPath(`huong-dan/${item.key}`)}
                aria-current={item.key === activeKey ? 'page' : undefined}
              >
                <GuideIcon name={item.icon} size={14} />
                <span>{item.shortTitle}</span>
              </Link>
            ))}
            <Link
              to={libraryPath('huong-dan/cau-hoi-thuong-gap')}
              aria-current={activeKey === 'cau-hoi-thuong-gap' ? 'page' : undefined}
            >
              <GuideIcon name="comments" size={14} />
              <span>Câu hỏi thường gặp</span>
            </Link>
          </nav>
        </aside>

        <article className="guide-article-main" id="noi-dung-huong-dan">
          <header>
            <span className="guide-topic-icon tone-blue">
              <GuideIcon name={iconName} size={20} />
            </span>
            <p className="guide-eyebrow">HƯỚNG DẪN THƯ VIỆN SỐ</p>
            <h1>{title}</h1>
            <p className="guide-article-intro">{description}</p>
          </header>

          {artwork && (
            <figure className="guide-article-image">
              <img
                src={`/thu-vien/guides/${artwork}.jpg`}
                alt={`Minh họa giao diện: ${title}`}
              />
              <figcaption>
                Ảnh giao diện thật trên thư viện; bạn có thể thực hiện bằng nút bên dưới.
              </figcaption>
            </figure>
          )}

          {isFaq ? (
            <div>
              {LIBRARY_FAQ.map(([question, answer]) => (
                <details key={question} className="guide-faq">
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          ) : (
            sections.map(([heading, body], index) => (
              <section
                key={heading}
                className="guide-article-section"
                id={`muc-${index + 1}`}
              >
                <span className="guide-section-number">0{index + 1}</span>
                <div>
                  <h2>{heading}</h2>
                  <p>{body}</p>
                </div>
              </section>
            ))
          )}

          <div className="guide-article-actions">
            {isFaq ? (
              <>
                <Link className="tv-btn-primary" to={libraryPath('tra-cuu-truc-tuyen')}>
                  Tra cứu sách
                </Link>
                <Link className="tv-btn-outline" to="/quen-mat-khau">
                  Khôi phục mật khẩu
                </Link>
              </>
            ) : (
              <>
                <Link className="tv-btn-primary" to={topic.actionPath}>
                  {topic.actionLabel}
                </Link>
                <Link className="tv-btn-outline" to={libraryPath('huong-dan')}>
                  Tất cả hướng dẫn
                </Link>
              </>
            )}
          </div>
        </article>
      </div>
    </div>
  );
};

export const LibraryGuidesPage: React.FC = () => {
  const { slug } = useParams<{ slug?: string }>();
  if (!slug) {
    return <GuideHubView />;
  }
  return <GuideArticleView slug={slug} />;
};
