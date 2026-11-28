package vn.edu.thptphanvanhon.backend.modules.account;

import java.util.regex.Pattern;

/**
 * Utility for normalizing and validating Vietnamese mobile/contact phone numbers
 * used as real-school parent login identifiers (M13).
 */
public final class PhoneNormalizer {

    private static final Pattern VN_PHONE = Pattern.compile("^0[0-9]{9}$");

    private PhoneNormalizer() {}

    /**
     * Strips formatting characters (spaces, dots, hyphens, parentheses) and converts
     * leading +84 / 84 (11 digits) to 0. Returns null when input is null or blank.
     */
    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        String compact = trimmed.replaceAll("[\\s.\\-()]", "");
        if (compact.startsWith("+84") && compact.length() == 12 && compact.substring(3).matches("[0-9]{9}")) {
            return "0" + compact.substring(3);
        }
        if (compact.startsWith("84") && compact.length() == 11 && compact.substring(2).matches("[0-9]{9}")) {
            return "0" + compact.substring(2);
        }
        return compact;
    }

    public static boolean isValid(String normalized) {
        return normalized != null && VN_PHONE.matcher(normalized).matches();
    }

    /**
     * Returns true when raw input looks like a phone number attempt (digits, spaces, dots, +, -, parentheses)
     * so login lookup can match formatted phone numbers like "0900 033 701" or "+84900033701"
     * while leaving regular usernames/emails untouched.
     */
    public static String normalizeForLoginLookup(String rawIdentifier) {
        if (rawIdentifier == null) {
            return "";
        }
        String trimmed = rawIdentifier.trim();
        if (trimmed.matches("^[+0-9\\s.\\-()]{9,18}$")) {
            String norm = normalize(trimmed);
            if (isValid(norm)) {
                return norm;
            }
        }
        return trimmed;
    }
}
