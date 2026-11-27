import React, { useEffect } from 'react';
import { ABOUT_ROWS, SCHOOL_DISPLAY_NAME } from '../data/schoolContent';

export const LibraryAboutPage: React.FC = () => {
  useEffect(() => {
    document.title = `Giới thiệu | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  return (
    <>
      <div className="school-intro-top">
        <h1>Giới thiệu thư viện</h1>
      </div>

      <div className="tv-container">
        {ABOUT_ROWS.map((row, index) => (
          <section
            key={row.heading}
            className={`school-about-row${index % 2 === 1 ? ' is-reversed' : ''}`}
          >
            <div className="school-about-copy">
              <h2>{row.heading}</h2>
              <p>{row.p1}</p>
              <p>{row.p2}</p>
            </div>
            <div>
              <img
                src={row.image}
                alt="Ảnh cảnh thư viện và bàn tự học"
                loading="lazy"
              />
            </div>
          </section>
        ))}

        <p className="school-source-note">
          Nguồn sách ·{' '}
          <a
            href="https://taphuan.nxbgd.vn/tap-huan"
            target="_blank"
            rel="noopener noreferrer"
          >
            NXB Giáo dục Việt Nam
          </a>{' '}
          ·{' '}
          <a
            href="https://content.digitallibrary.io/api/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Global Digital Library
          </a>{' '}
          ·{' '}
          <a
            href="https://openstax.org/k12/"
            target="_blank"
            rel="noopener noreferrer"
          >
            OpenStax
          </a>
          . Ảnh cảnh trang trí từ Unsplash, không phải ảnh cơ sở vật chất của trường.{' '}
          <a href="/thu-vien/photo-sources.json" target="_blank" rel="noopener noreferrer">
            Nguồn ảnh
          </a>
          .
        </p>
      </div>
    </>
  );
};
