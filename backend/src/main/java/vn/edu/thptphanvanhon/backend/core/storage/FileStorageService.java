package vn.edu.thptphanvanhon.backend.core.storage;

import java.io.InputStream;
import java.util.UUID;

public interface FileStorageService {

    StoredFile storeFile(String originalName, String contentType, long size,
                          InputStream contentStream, String uploadedBy, boolean isPublic);

    InputStream getFileContent(UUID fileId);

    String getPresignedDownloadUrl(UUID fileId, int expirySeconds);

    void deleteFile(UUID fileId);
}
