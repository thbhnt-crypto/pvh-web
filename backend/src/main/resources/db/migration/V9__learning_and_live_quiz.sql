CREATE TABLE class_assignments (
 id BIGSERIAL PRIMARY KEY, class_id BIGINT NOT NULL REFERENCES classes(id), term_id BIGINT NOT NULL REFERENCES terms(id), subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id), teacher_id BIGINT NOT NULL REFERENCES users(id),
 title VARCHAR(200) NOT NULL, instructions TEXT NOT NULL, due_at TIMESTAMPTZ NOT NULL, file_id UUID REFERENCES stored_files(id), cancelled BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE assignment_students (assignment_id BIGINT NOT NULL REFERENCES class_assignments(id), student_id BIGINT NOT NULL REFERENCES students(id), PRIMARY KEY(assignment_id,student_id));
CREATE TABLE student_submissions (
 id BIGSERIAL PRIMARY KEY, assignment_id BIGINT NOT NULL REFERENCES class_assignments(id), student_id BIGINT NOT NULL REFERENCES students(id),
 answer TEXT NOT NULL, file_id UUID REFERENCES stored_files(id), submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(), grade NUMERIC(3,1) CHECK(grade BETWEEN 0 AND 10), feedback VARCHAR(4000), graded_at TIMESTAMPTZ, grader_id BIGINT REFERENCES users(id), version BIGINT NOT NULL DEFAULT 0,
 UNIQUE(assignment_id,student_id)
);
CREATE TABLE teacher_comments (
 id BIGSERIAL PRIMARY KEY, student_id BIGINT NOT NULL REFERENCES students(id), class_id BIGINT NOT NULL REFERENCES classes(id), term_id BIGINT NOT NULL REFERENCES terms(id), author_id BIGINT NOT NULL REFERENCES users(id),
 category VARCHAR(24) NOT NULL CHECK(category IN ('ACADEMIC','CONDUCT','GENERAL')), content VARCHAR(4000) NOT NULL, visible_to_student BOOLEAN NOT NULL DEFAULT FALSE, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE question_bank (
 id BIGSERIAL PRIMARY KEY, author_id BIGINT NOT NULL REFERENCES users(id), subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
 question VARCHAR(4000) NOT NULL, options JSONB NOT NULL, correct_index INT NOT NULL CHECK(correct_index BETWEEN 0 AND 5), explanation VARCHAR(4000), version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE game_rooms (
 id BIGSERIAL PRIMARY KEY, pin VARCHAR(16) NOT NULL UNIQUE, host_id BIGINT NOT NULL REFERENCES users(id), class_id BIGINT NOT NULL REFERENCES classes(id), term_id BIGINT NOT NULL REFERENCES terms(id), subject_id VARCHAR(32) NOT NULL REFERENCES subjects(id),
 status VARCHAR(16) NOT NULL DEFAULT 'WAITING' CHECK(status IN ('WAITING','QUESTION','FINISHED','CANCELLED')), current_index INT NOT NULL DEFAULT -1,
 seconds_per_question INT NOT NULL CHECK(seconds_per_question BETWEEN 10 AND 300), closes_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE game_questions (
 id BIGSERIAL PRIMARY KEY, room_id BIGINT NOT NULL REFERENCES game_rooms(id), position INT NOT NULL,
 question VARCHAR(4000) NOT NULL, options JSONB NOT NULL, correct_index INT NOT NULL, explanation VARCHAR(4000), UNIQUE(room_id,position)
);
CREATE TABLE game_participants (room_id BIGINT NOT NULL REFERENCES game_rooms(id), student_id BIGINT NOT NULL REFERENCES students(id), joined_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(room_id,student_id));
CREATE TABLE game_responses (
 id BIGSERIAL PRIMARY KEY, room_id BIGINT NOT NULL REFERENCES game_rooms(id), student_id BIGINT NOT NULL REFERENCES students(id), question_index INT NOT NULL, answer_index INT NOT NULL,
 is_correct BOOLEAN NOT NULL, answered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(room_id,student_id) REFERENCES game_participants(room_id,student_id), UNIQUE(room_id,student_id,question_index)
);
CREATE INDEX assignments_class_due ON class_assignments(class_id,due_at);
CREATE INDEX submissions_assignment ON student_submissions(assignment_id);
