package vn.edu.thptphanvanhon.backend.modules.library;

public class DigitalLibraryException extends RuntimeException {
    private final int status;

    public DigitalLibraryException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int status() {
        return status;
    }
}
