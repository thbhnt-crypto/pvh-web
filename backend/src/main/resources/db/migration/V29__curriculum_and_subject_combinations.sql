ALTER TABLE subjects ADD COLUMN evaluation_mode VARCHAR(8) NOT NULL DEFAULT 'SCORE'
        CHECK(evaluation_mode IN ('SCORE','COMMENT')),
    ADD COLUMN periods_per_year INTEGER CHECK(periods_per_year>0),
    ADD COLUMN periods_per_week INTEGER CHECK(periods_per_week>0),
    ADD COLUMN is_compulsory BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN subject_group VARCHAR(20) NOT NULL DEFAULT 'ELECTIVE'
        CHECK(subject_group IN ('COMPULSORY','ELECTIVE','SPECIALIZATION'));

UPDATE subjects SET periods_per_year=weekly_periods*35, periods_per_week=weekly_periods
WHERE weekly_periods>0;

WITH curriculum(id,name,mode,year_periods,week_periods,required,category) AS (
    VALUES
    ('TOAN','Toán','SCORE',105,3,TRUE,'COMPULSORY'),
    ('VAN','Ngữ văn','SCORE',105,3,TRUE,'COMPULSORY'),
    ('ANH','Ngoại ngữ 1','SCORE',105,3,TRUE,'COMPULSORY'),
    ('SU','Lịch sử','SCORE',52,2,TRUE,'COMPULSORY'),
    ('THE_DUC','Giáo dục thể chất','COMMENT',70,2,TRUE,'COMPULSORY'),
    ('QPAN','Giáo dục quốc phòng và an ninh','SCORE',35,1,TRUE,'COMPULSORY'),
    ('LY','Vật lí','SCORE',70,2,FALSE,'ELECTIVE'),
    ('HOA','Hoá học','SCORE',70,2,FALSE,'ELECTIVE'),
    ('SINH','Sinh học','SCORE',70,2,FALSE,'ELECTIVE'),
    ('DIA','Địa lí','SCORE',70,2,FALSE,'ELECTIVE'),
    ('GDCD','Giáo dục kinh tế và pháp luật','SCORE',70,2,FALSE,'ELECTIVE'),
    ('TIN_HOC','Tin học','SCORE',70,2,FALSE,'ELECTIVE'),
    ('CONG_NGHE','Công nghệ','SCORE',70,2,FALSE,'ELECTIVE'),
    ('HDTN_HN','Hoạt động trải nghiệm, hướng nghiệp','COMMENT',105,3,TRUE,'COMPULSORY'),
    ('GD_DIA_PHUONG','Nội dung giáo dục của địa phương','COMMENT',35,1,TRUE,'COMPULSORY'),
    ('AM_NHAC','Âm nhạc','COMMENT',70,2,FALSE,'ELECTIVE'),
    ('MI_THUAT','Mĩ thuật','COMMENT',70,2,FALSE,'ELECTIVE'),
    ('CHUYEN_DE','Chuyên đề học tập','SCORE',105,3,FALSE,'SPECIALIZATION')
)
INSERT INTO subjects(id,name,weekly_periods,evaluation_mode,periods_per_year,periods_per_week,is_compulsory,subject_group)
SELECT id,name,week_periods,mode,year_periods,week_periods,required,category FROM curriculum
ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,weekly_periods=EXCLUDED.weekly_periods,evaluation_mode=EXCLUDED.evaluation_mode,
    periods_per_year=EXCLUDED.periods_per_year,periods_per_week=EXCLUDED.periods_per_week,
    is_compulsory=EXCLUDED.is_compulsory,subject_group=EXCLUDED.subject_group;

CREATE TABLE subject_combinations (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(24) NOT NULL,
    name VARCHAR(128) NOT NULL,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    UNIQUE(academic_year_id,code),
    UNIQUE(id,academic_year_id)
);
CREATE TABLE subject_combination_items (
    combination_id BIGINT NOT NULL REFERENCES subject_combinations(id) ON DELETE CASCADE,
    subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
    PRIMARY KEY(combination_id,subject_id)
);
ALTER TABLE classes ADD COLUMN combination_id BIGINT,
    ADD COLUMN session VARCHAR(10) NOT NULL DEFAULT 'MORNING' CHECK(session IN ('MORNING','AFTERNOON')),
    ADD COLUMN room_id BIGINT,
    ADD CONSTRAINT fk_class_combination_year FOREIGN KEY(combination_id,academic_year_id)
        REFERENCES subject_combinations(id,academic_year_id);
CREATE TABLE student_subject_choices (
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    combination_id BIGINT NOT NULL,
    PRIMARY KEY(student_id,academic_year_id),
    FOREIGN KEY(combination_id,academic_year_id) REFERENCES subject_combinations(id,academic_year_id)
);
