package vn.edu.thptphanvanhon.backend.modules.profile;

import java.sql.Date;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

final class ProfileViews {

    private ProfileViews() {
    }

    static Map<String, Object> studentList(Map<String, Object> row) {
        return fields("id", row.get("id"), "studentCode", row.get("student_code"),
                "moetStudentId", row.get("moet_student_id"), "fullName", row.get("full_name"),
                "gender", gender(row.get("gender")), "dateOfBirth", date(row, "date_of_birth"),
                "className", row.get("class_name"), "classId", row.get("class_id"), "status", row.get("status"),
                "photoUrl", photo(row));
    }

    static Map<String, Object> student(Map<String, Object> row, ProfileAccess.StudentDetail permissions,
                                       List<Map<String, Object>> family, List<Map<String, Object>> history) {
        boolean basic = permissions.basicOnly();
        boolean edit = permissions.canEditContact();
        Map<String, Object> identity = fields(
                "lastName", row.get("last_name"), "middleName", row.get("middle_name"), "firstName", row.get("first_name"),
                "fullName", row.get("full_name"), "gender", gender(row.get("gender")), "dateOfBirth", date(row, "date_of_birth"),
                "birthPlace", basic ? null : row.get("birth_place"), "ethnicity", basic ? null : row.get("ethnicity"),
                "religion", basic ? null : row.get("religion"), "nationality", basic ? null : row.get("nationality"),
                "hometown", basic ? null : row.get("hometown"),
                "identityNumber", basic ? null : mask(row.get("identity_number"), edit, 4, 3), "photoUrl", photo(row));
        Object contact = basic ? null : fields(
                "permanentAddress", first(row, "permanent_address", "address"),
                "currentAddress", first(row, "current_address", "address"),
                "phone", mask(first(row, "phone", "user_phone"), edit, 2, 3), "personalEmail", row.get("personal_email"));
        Object classroom = row.get("class_id") == null ? null : fields("id", row.get("class_id"), "name", row.get("class_name"),
                "homeroomTeacher", row.get("homeroom_teacher"));
        Object schooling = fields("enrollmentYear", row.get("enrollment_year"), "currentClass", classroom,
                "combination", null, "previousSchool", basic ? null : row.get("previous_school"),
                "admissionScore", basic ? null : row.get("admission_year_score"),
                "admissionMethod", basic ? null : row.get("admission_method"),
                "youthUnionJoinedAt", basic ? null : date(row, "youth_union_joined_at"), "status", row.get("status"),
                "history", basic ? List.of() : history.stream().map(ProfileViews::studentHistory).toList());
        Object sensitive = permissions.canViewSensitive() ? fields("policyFlags", policyFlags(row),
                "healthInsuranceNo", mask(row.get("health_insurance_no"), edit, 3, 0),
                "notesPrivate", row.get("notes_private")) : null;
        return fields("id", row.get("id"), "studentCode", row.get("student_code"), "moetStudentId", row.get("moet_student_id"),
                "version", row.get("version"), "identity", identity, "contact", contact, "schooling", schooling,
                "family", family.stream().map(member -> family(member, edit)).toList(), "sensitive", sensitive,
                "permissions", fields("canEditContact", edit, "canEditSchooling", permissions.canEditSchooling(),
                        "canViewSensitive", permissions.canViewSensitive()));
    }

    static Map<String, Object> staffList(Map<String, Object> row) {
        return fields("userId", row.get("user_id"), "staffCode", row.get("staff_code"), "fullName", row.get("full_name"),
                "position", row.get("position"), "department", department(row, false), "mainSubject", row.get("main_subject"),
                "photoUrl", photo(row));
    }

    static Map<String, Object> staff(Map<String, Object> row, boolean edit, boolean viewSensitive,
                                      List<Map<String, Object>> workHistory, List<Map<String, Object>> rewards,
                                      List<Map<String, Object>> teaching) {
        return fields("userId", row.get("user_id"), "staffCode", row.get("staff_code"),
                "identity", fields("fullName", row.get("full_name"), "gender", gender(row.get("gender")),
                        "dateOfBirth", viewSensitive ? date(row, "date_of_birth") : null,
                        "ethnicity", viewSensitive ? row.get("ethnicity") : null,
                        "hometown", viewSensitive ? row.get("hometown") : null,
                        "identityNumber", mask(row.get("identity_number"), edit, 4, 3), "photoUrl", photo(row)),
                "contact", fields("phone", mask(first(row, "phone", "user_phone"), edit, 2, 3),
                        "email", row.get("email"), "currentAddress", viewSensitive ? row.get("current_address") : null),
                "job", fields("position", row.get("position"), "department", department(row, true), "mainSubject", row.get("main_subject"),
                        "employmentType", row.get("employment_type"), "professionalRank", row.get("professional_rank"),
                        "joinedSectorAt", date(row, "joined_sector_at"), "joinedSchoolAt", date(row, "joined_school_at")),
                "qualifications", fields("degree", row.get("degree"), "major", row.get("major"),
                        "trainingInstitution", row.get("training_institution"), "politicalTheory", viewSensitive ? row.get("political_theory") : null,
                        "partyJoinedAt", viewSensitive ? date(row, "party_joined_at") : null,
                        "foreignLanguageCert", row.get("foreign_language_cert"), "itCert", row.get("it_cert")),
                "workHistory", workHistory.stream().map(ProfileViews::workHistory).toList(),
                "rewards", rewards.stream().map(ProfileViews::reward).toList(),
                "teaching", teaching.stream().map(ProfileViews::teaching).toList(),
                "permissions", fields("canEdit", edit, "canViewSensitive", viewSensitive));
    }

    static String mask(Object value, boolean clear, int prefix, int suffix) {
        if (value == null) {
            return null;
        }
        String text = value.toString();
        if (clear || text.isBlank()) {
            return text;
        }
        if (text.length() <= prefix + suffix) {
            return "•".repeat(text.length());
        }
        return text.substring(0, prefix) + "•".repeat(text.length() - prefix - suffix)
                + text.substring(text.length() - suffix);
    }

    static Map<String, Object> fields(Object... arguments) {
        Map<String, Object> data = new LinkedHashMap<>();
        for (int i = 0; i < arguments.length; i += 2) {
            data.put((String) arguments[i], arguments[i + 1]);
        }
        return data;
    }

    private static Map<String, Object> family(Map<String, Object> member, boolean edit) {
        return fields("id", member.get("id"), "relation", member.get("relation"), "fullName", member.get("full_name"),
                "birthYear", member.get("birth_year"), "occupation", member.get("occupation"), "workplace", member.get("workplace"),
                "phone", mask(member.get("phone"), edit, 2, 3), "email", member.get("email"),
                "isPrimaryContact", member.get("is_primary_contact"), "hasAccount", member.get("guardian_user_id") != null);
    }

    private static Map<String, Object> studentHistory(Map<String, Object> row) {
        return fields("effectiveDate", date(row, "effective_date"), "fromStatus", row.get("from_status"),
                "toStatus", row.get("to_status"), "fromClass", row.get("from_class"), "toClass", row.get("to_class"),
                "decisionNo", row.get("decision_no"), "reason", row.get("reason"));
    }

    private static Object department(Map<String, Object> row, boolean detail) {
        if (row.get("department_id") == null) {
            return null;
        }
        Map<String, Object> result = fields("id", row.get("department_id"), "name", row.get("department_name"));
        if (detail) {
            result.put("roleInDept", row.get("role_in_dept"));
        }
        return result;
    }

    private static Map<String, Object> workHistory(Map<String, Object> row) {
        return fields("fromDate", date(row, "from_date"), "toDate", date(row, "to_date"), "unit", row.get("unit"),
                "position", row.get("position"));
    }

    private static Map<String, Object> reward(Map<String, Object> row) {
        return fields("year", row.get("year"), "title", row.get("title"), "level", row.get("level"),
                "decisionNo", row.get("decision_no"));
    }

    private static Map<String, Object> teaching(Map<String, Object> row) {
        return fields("className", row.get("class_name"), "subject", row.get("subject"), "termName", row.get("term_name"));
    }

    private static List<String> policyFlags(Map<String, Object> row) {
        return Arrays.stream(Objects.toString(row.get("policy_flags"), "").split(","))
                .map(String::strip).filter(value -> !value.isEmpty()).toList();
    }

    private static Object first(Map<String, Object> row, String key, String fallback) {
        Object value = row.get(key);
        return value == null ? row.get(fallback) : value;
    }

    private static String photo(Map<String, Object> row) {
        return row.get("photo_file_id") == null ? null : "/api/v1/files/" + row.get("photo_file_id");
    }

    private static Object date(Map<String, Object> row, String key) {
        Object value = row.get(key);
        return value instanceof Date sqlDate ? sqlDate.toLocalDate() : value;
    }

    private static String gender(Object value) {
        return switch (Objects.toString(value, "")) {
            case "MALE", "NAM" -> "MALE";
            case "FEMALE", "NU", "NỮ" -> "FEMALE";
            default -> null;
        };
    }
}
