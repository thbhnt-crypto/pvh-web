package vn.edu.thptphanvanhon.backend.modules.portal;

final class PortalFailure extends RuntimeException {
    private final int status;

    PortalFailure(int status, String message) {
        super(message);
        this.status = status;
    }

    int status() {
        return status;
    }
}
