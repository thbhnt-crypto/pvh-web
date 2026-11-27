package vn.edu.thptphanvanhon.backend.core.storage;

import io.minio.*;
import io.minio.http.Method;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.edu.thptphanvanhon.backend.core.error.AppException;

import java.io.InputStream;
import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Shared MinIO S3 Object Storage Service.
 * Implements input validation, defensive orphan cleanup on DB failure/rollback,
 * deferred S3 deletion on DB commit, and sanitized client error messages.
 *
 * Consistency Boundary &amp; Failure Model:
 * Relational DB transactions and MinIO S3 object storage span two distinct storage backends
 * without distributed two-phase commit (2PC).
 * - Uploads: S3 object is streamed first; if DB metadata persistence fails or the caller's transaction
 *   rolls back, TransactionSynchronization cleans up the uploaded S3 object (afterCompletion STATUS_ROLLED_BACK).
 * - Deletions: Database metadata is deleted first within the transaction; S3 object deletion is deferred
 *   until AFTER the database transaction commits (afterCommit). If DB transaction rolls back, the S3 object is preserved.
 * - Boundary Limitation: If a process crash occurs in the exact microsecond window after DB commit but before
 *   the S3 delete call completes, an unreferenced S3 object may remain in storage. Periodic storage audit
 *   reconciliation handles this in M10/M13.
 */
@Slf4j
@Service
@ConditionalOnProperty(name="app.storage.provider", havingValue="minio")
public class MinioFileStorageService implements FileStorageService {

    public static final long MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB foundation limit
    public static final int MIN_EXPIRY_SECONDS = 60;
    public static final int MAX_EXPIRY_SECONDS = 86400; // 24 hours
    private static final Pattern MIME_TYPE_PATTERN = Pattern.compile("^[a-zA-Z0-9!#$&^_.+-]+/[a-zA-Z0-9!#$&^_.+-]+$");

    private final StoredFileRepository storedFileRepository;
    private final MinioClient minioClient;
    private final String bucketName;

    @Autowired
    public MinioFileStorageService(
            StoredFileRepository storedFileRepository,
            @Value("${app.storage.minio.endpoint:http://localhost:9000}") String endpoint,
            @Value("${app.storage.minio.access-key:minioadmin}") String accessKey,
            @Value("${app.storage.minio.secret-key:minioadmin}") String secretKey,
            @Value("${app.storage.minio.bucket-name:school-assets}") String bucketName) {
        this.storedFileRepository = storedFileRepository;
        this.bucketName = bucketName;
        this.minioClient = MinioClient.builder()
                .endpoint(endpoint)
                .credentials(accessKey, secretKey)
                .build();
    }

    // Visible for testing / mock injection
    public MinioFileStorageService(StoredFileRepository storedFileRepository, MinioClient minioClient, String bucketName) {
        this.storedFileRepository = storedFileRepository;
        this.minioClient = minioClient;
        this.bucketName = bucketName;
    }

    private void validateStoreInputs(String originalName, String contentType, long size) {
        if (originalName == null || originalName.isBlank()) {
            throw new IllegalArgumentException("Original file name must not be blank");
        }
        if (originalName.length() > 255) {
            throw new IllegalArgumentException("Original file name exceeds maximum 255 characters");
        }
        if (originalName.contains("..") || originalName.contains("/") || originalName.contains("\\")) {
            throw new IllegalArgumentException("Invalid file name: path traversal characters are forbidden");
        }
        if (contentType == null || contentType.isBlank() || !MIME_TYPE_PATTERN.matcher(contentType.trim()).matches()) {
            throw new IllegalArgumentException("Invalid content type format: " + contentType);
        }
        if (size <= 0) {
            throw new IllegalArgumentException("File size must be strictly positive");
        }
        if (size > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("File size exceeds maximum allowed foundation limit of " + (MAX_FILE_SIZE_BYTES / (1024 * 1024)) + "MB");
        }
    }

    private void ensureBucketExists() {
        try {
            boolean exists = minioClient.bucketExists(BucketExistsArgs.builder().bucket(bucketName).build());
            if (!exists) {
                minioClient.makeBucket(MakeBucketArgs.builder().bucket(bucketName).build());
            }
        } catch (Exception e) {
            log.warn("Could not verify or create MinIO bucket {}: {}", bucketName, e.getMessage());
        }
    }

    @Override
    @Transactional
    public StoredFile storeFile(String originalName, String contentType, long size,
                                 InputStream contentStream, String uploadedBy, boolean isPublic) {
        validateStoreInputs(originalName, contentType, size);

        UUID fileId = UUID.randomUUID();
        String extension = "";
        int dotIndex = originalName.lastIndexOf('.');
        if (dotIndex > 0) {
            extension = originalName.substring(dotIndex).toLowerCase();
        }
        String objectKey = (isPublic ? "public/" : "private/") + fileId + extension;

        try {
            ensureBucketExists();
            minioClient.putObject(
                    PutObjectArgs.builder()
                            .bucket(bucketName)
                            .object(objectKey)
                            .stream(contentStream, size, -1)
                            .contentType(contentType)
                            .build()
            );
        } catch (Exception e) {
            log.error("Failed to stream file to MinIO: {}", e.getMessage(), e);
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "FILE_STORAGE_ERROR", "Failed to store file content in object storage backend");
        }

        // Register transaction synchronization: if the enclosing transaction rolls back, clean up S3 object
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status == STATUS_ROLLED_BACK) {
                        log.info("Enclosing transaction rolled back for fileId {}. Cleaning up S3 object {}", fileId, objectKey);
                        try {
                            minioClient.removeObject(RemoveObjectArgs.builder().bucket(bucketName).object(objectKey).build());
                        } catch (Exception ex) {
                            log.error("Failed to remove S3 object {} on transaction rollback: {}", objectKey, ex.getMessage(), ex);
                        }
                    }
                }
            });
        }

        // Persist metadata to database
        try {
            StoredFile storedFile = StoredFile.builder()
                    .id(fileId)
                    .createdAt(OffsetDateTime.now())
                    .fileName(fileId + extension)
                    .originalName(originalName)
                    .contentType(contentType)
                    .fileSize(size)
                    .bucketName(bucketName)
                    .objectKey(objectKey)
                    .uploadedBy(uploadedBy)
                    .isPublic(isPublic)
                    .build();

            return storedFileRepository.save(storedFile);
        } catch (Exception dbEx) {
            log.error("Failed to persist file metadata to database for objectKey {}. Initiating immediate cleanup.", objectKey, dbEx);
            try {
                minioClient.removeObject(
                        RemoveObjectArgs.builder().bucket(bucketName).object(objectKey).build()
                );
            } catch (Exception cleanupEx) {
                log.error("Failed to clean up orphaned S3 object {}: {}", objectKey, cleanupEx.getMessage(), cleanupEx);
            }
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "FILE_METADATA_ERROR", "Failed to record stored file metadata");
        }
    }

    @Override
    @Transactional(readOnly = true)
    public InputStream getFileContent(UUID fileId) {
        StoredFile storedFile = storedFileRepository.findById(fileId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "FILE_NOT_FOUND", "Stored file not found: " + fileId));

        try {
            return minioClient.getObject(
                    GetObjectArgs.builder()
                            .bucket(storedFile.getBucketName())
                            .object(storedFile.getObjectKey())
                            .build()
            );
        } catch (Exception e) {
            log.error("Failed to retrieve file content from MinIO: {}", e.getMessage(), e);
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "FILE_RETRIEVAL_ERROR", "Failed to retrieve file content from storage backend");
        }
    }

    @Override
    public String getPresignedDownloadUrl(UUID fileId, int expirySeconds) {
        if (expirySeconds < MIN_EXPIRY_SECONDS || expirySeconds > MAX_EXPIRY_SECONDS) {
            throw new IllegalArgumentException("Expiry seconds must be between " + MIN_EXPIRY_SECONDS + " and " + MAX_EXPIRY_SECONDS);
        }

        StoredFile storedFile = storedFileRepository.findById(fileId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "FILE_NOT_FOUND", "Stored file not found: " + fileId));

        try {
            return minioClient.getPresignedObjectUrl(
                    GetPresignedObjectUrlArgs.builder()
                            .method(Method.GET)
                            .bucket(storedFile.getBucketName())
                            .object(storedFile.getObjectKey())
                            .expiry(expirySeconds, TimeUnit.SECONDS)
                            .build()
            );
        } catch (Exception e) {
            log.error("Failed to generate presigned URL: {}", e.getMessage(), e);
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "PRESIGNED_URL_ERROR", "Failed to generate presigned download URL");
        }
    }

    @Override
    @Transactional
    public void deleteFile(UUID fileId) {
        StoredFile storedFile = storedFileRepository.findById(fileId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "FILE_NOT_FOUND", "Stored file not found: " + fileId));

        String targetBucket = storedFile.getBucketName();
        String targetObjectKey = storedFile.getObjectKey();

        // 1. Delete database entity within transaction
        storedFileRepository.delete(storedFile);

        // 2. Defer S3 object deletion until AFTER transaction commit to avoid deleting storage if DB rolls back
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    log.info("Transaction committed. Deleting S3 object {} for fileId {}", targetObjectKey, fileId);
                    try {
                        minioClient.removeObject(
                                RemoveObjectArgs.builder().bucket(targetBucket).object(targetObjectKey).build()
                        );
                    } catch (Exception e) {
                        log.error("Failed to delete S3 object {} after DB commit: {}", targetObjectKey, e.getMessage(), e);
                    }
                }
            });
        } else {
            // Non-transactional execution: remove object directly
            try {
                minioClient.removeObject(
                        RemoveObjectArgs.builder().bucket(targetBucket).object(targetObjectKey).build()
                );
            } catch (Exception e) {
                log.error("Failed to delete object from MinIO: {}", e.getMessage(), e);
                throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "FILE_DELETE_ERROR", "Failed to remove object from storage backend");
            }
        }
    }
}
