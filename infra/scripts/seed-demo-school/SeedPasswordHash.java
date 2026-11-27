import org.springframework.security.crypto.bcrypt.BCrypt;

class SeedPasswordHash {

    public static void main(String[] args) {
        String secret = System.getenv("PVH_DEMO_SCHOOL_PASSWORD");
        if (secret == null || secret.isBlank() || secret.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Set PVH_DEMO_SCHOOL_PASSWORD for the synthetic accounts.");
        }
        System.out.println(BCrypt.hashpw(secret, BCrypt.gensalt(12)));
    }
}
