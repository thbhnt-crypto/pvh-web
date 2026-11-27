package vn.edu.thptphanvanhon.backend.modules.grading;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
class V28LegacyUpgradeIntegrationTest {

    @Test
    void upgradesV27DatabaseWithLegacyAssessmentsAndScoresToV30WithoutDataLoss() throws Exception {
        String jdbcUrl = AbstractIntegrationTest.getTestJdbcUrl();
        AbstractIntegrationTest.validateTestDatabaseSafety(jdbcUrl);
        String user = AbstractIntegrationTest.getTestDbUser();
        String password = AbstractIntegrationTest.getTestDbPassword();
        String schema = "upgrade_v27_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);

        DriverManagerDataSource ds = new DriverManagerDataSource(jdbcUrl, user, password);
        try (Connection conn = ds.getConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute("CREATE SCHEMA " + schema);
        }

        try {
            Flyway.configure()
                    .dataSource(ds)
                    .schemas(schema)
                    .defaultSchema(schema)
                    .locations("classpath:db/migration")
                    .target("27")
                    .load()
                    .migrate();

            long classId;
            long termId;
            long studentId;
            long teacherId;
            long reviewerId;

            try (Connection conn = ds.getConnection(); Statement stmt = conn.createStatement()) {
                stmt.execute("SET search_path TO " + schema + ", public");

                try (ResultSet rs = stmt.executeQuery(
                        "INSERT INTO users(username,email,password_hash,full_name) VALUES " +
                                "('u_stu','u_stu@demo.example.test','x','HS Cu')," +
                                "('u_tea','u_tea@demo.example.test','x','GV Cu')," +
                                "('u_rev','u_rev@demo.example.test','x','GVU Cu') RETURNING id")) {
                    rs.next();
                    studentId = rs.getLong(1);
                    rs.next();
                    teacherId = rs.getLong(1);
                    rs.next();
                    reviewerId = rs.getLong(1);
                }
                stmt.executeUpdate("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (" +
                        studentId + ",'HS-CU-01','2009-05-10','NAM',2024)");

                long yearId;
                try (ResultSet rs = stmt.executeQuery(
                        "INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES ('2025-2026','2025-09-05','2026-05-31',true) RETURNING id")) {
                    rs.next();
                    yearId = rs.getLong(1);
                }
                try (ResultSet rs = stmt.executeQuery(
                        "INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current) VALUES (" +
                                yearId + ",'HK1',1,'2025-09-05','2026-01-15',true) RETURNING id")) {
                    rs.next();
                    termId = rs.getLong(1);
                }
                try (ResultSet rs = stmt.executeQuery(
                        "INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (" +
                                yearId + ",'12A1',12," + teacherId + ") RETURNING id")) {
                    rs.next();
                    classId = rs.getLong(1);
                }
                stmt.executeUpdate("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (" +
                        studentId + "," + classId + "," + yearId + ",'STUDYING')");

                String[] legacyTypes = {"ORAL", "QUIZ15", "TEST1", "MIDTERM", "FINAL"};
                String[] legacyScores = {"8.0", "7.5", "8.5", "7.0", "9.0"};
                long firstScoreId = 0;
                for (int i = 0; i < legacyTypes.length; i++) {
                    long assessmentId;
                    try (ResultSet rs = stmt.executeQuery(
                            "INSERT INTO assessments(term_id,class_id,subject_id,title,assessment_type,is_published) VALUES (" +
                                    termId + "," + classId + ",'TOAN','Cot " + legacyTypes[i] + "','" + legacyTypes[i] + "',true) RETURNING id")) {
                        rs.next();
                        assessmentId = rs.getLong(1);
                    }
                    try (ResultSet rs = stmt.executeQuery(
                            "INSERT INTO scores(assessment_id,student_id,value) VALUES (" +
                                    assessmentId + "," + studentId + "," + legacyScores[i] + ") RETURNING id")) {
                        rs.next();
                        if (i == 0) {
                            firstScoreId = rs.getLong(1);
                        }
                    }
                }
                stmt.executeUpdate("INSERT INTO score_change_requests(score_id,score_version,old_value,new_value,reason,requester_id,status,reviewer_id,review_notes,reviewed_at) VALUES (" +
                        firstScoreId + ",0,8.0,8.5,'Cham phuc khao'," + teacherId + ",'APPROVED'," + reviewerId + ",'Dong y',now())");
            }

            Flyway.configure()
                    .dataSource(ds)
                    .schemas(schema)
                    .defaultSchema(schema)
                    .locations("classpath:db/migration")
                    .target("30")
                    .load()
                    .migrate();

            try (Connection conn = ds.getConnection(); Statement stmt = conn.createStatement()) {
                stmt.execute("SET search_path TO " + schema + ", public");

                List<String> mappedAssessments = new ArrayList<>();
                try (ResultSet rs = stmt.executeQuery(
                        "SELECT assessment_type, legacy_assessment_type, ordinal FROM assessments WHERE class_id=" + classId + " ORDER BY id")) {
                    while (rs.next()) {
                        mappedAssessments.add(rs.getString(1) + ":" + rs.getString(2) + ":" + rs.getInt(3));
                    }
                }
                assertThat(mappedAssessments).containsExactly(
                        "TX:ORAL:1",
                        "TX:QUIZ15:2",
                        "TX:TEST1:3",
                        "MIDTERM:MIDTERM:1",
                        "FINAL:FINAL:1"
                );

                try (ResultSet rs = stmt.executeQuery("SELECT status FROM gradebooks WHERE class_id=" + classId + " AND term_id=" + termId + " AND subject_id='TOAN'")) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getString(1)).isEqualTo("PUBLISHED");
                }

                try (ResultSet rs = stmt.executeQuery("SELECT count(*), min(attempt), max(attempt) FROM scores WHERE student_id=" + studentId)) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt(1)).isEqualTo(5);
                    assertThat(rs.getInt(2)).isEqualTo(1);
                    assertThat(rs.getInt(3)).isEqualTo(1);
                }

                try (ResultSet rs = stmt.executeQuery("SELECT old_value, new_value, old_comment_value, new_comment_value FROM score_change_requests")) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getBigDecimal(1)).isEqualTo(new BigDecimal("8.0"));
                    assertThat(rs.getBigDecimal(2)).isEqualTo(new BigDecimal("8.5"));
                    assertThat(rs.getString(3)).isNull();
                    assertThat(rs.getString(4)).isNull();
                }

                try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM subjects WHERE id IN ('HDTN_HN','GD_DIA_PHUONG','AM_NHAC','MI_THUAT','CHUYEN_DE')")) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt(1)).isEqualTo(5);
                }

                try (ResultSet rs = stmt.executeQuery("SELECT count(*) FROM timetable_periods")) {
                    assertThat(rs.next()).isTrue();
                    assertThat(rs.getInt(1)).isEqualTo(10);
                }
            }
        } finally {
            try (Connection conn = ds.getConnection(); Statement stmt = conn.createStatement()) {
                stmt.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
            }
        }
    }
}
