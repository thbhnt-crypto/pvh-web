package vn.edu.thptphanvanhon.backend;

import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionSynchronizationUtils;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.storage.MinioFileStorageService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFile;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FileStorageServiceTest {

    @Mock
    private StoredFileRepository storedFileRepository;

    @Mock
    private MinioClient minioClient;

    private MinioFileStorageService storageService;
    private final String bucket = "test-bucket";

    @BeforeEach
    void setUp() {
        storageService = new MinioFileStorageService(storedFileRepository, minioClient, bucket);
    }

    @AfterEach
    void tearDown() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    @DisplayName("Rejects path traversal in original file name")
    void testPathTraversalRejected() {
        InputStream stream = new ByteArrayInputStream("content".getBytes());
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                storageService.storeFile("../../etc/passwd", "application/pdf", 100, stream, "user1", false)
        );
        assertTrue(ex.getMessage().contains("path traversal"));
    }

    @Test
    @DisplayName("Rejects invalid MIME content type format")
    void testInvalidContentTypeRejected() {
        InputStream stream = new ByteArrayInputStream("content".getBytes());
        assertThrows(IllegalArgumentException.class, () ->
                storageService.storeFile("document.pdf", "invalid-content-type", 100, stream, "user1", false)
        );
    }

    @Test
    @DisplayName("Rejects file size exceeding 50MB foundation limit")
    void testOversizedFileRejected() {
        InputStream stream = new ByteArrayInputStream(new byte[0]);
        long oversized = 51L * 1024 * 1024;
        assertThrows(IllegalArgumentException.class, () ->
                storageService.storeFile("huge.zip", "application/zip", oversized, stream, "user1", false)
        );
    }

    @Test
    @DisplayName("Rejects negative or zero file size")
    void testZeroFileSizeRejected() {
        InputStream stream = new ByteArrayInputStream(new byte[0]);
        assertThrows(IllegalArgumentException.class, () ->
                storageService.storeFile("empty.txt", "text/plain", 0, stream, "user1", false)
        );
    }

    @Test
    @DisplayName("Rejects invalid presigned URL expiry range (<60s or >24h)")
    void testInvalidPresignedExpiryRangeRejected() {
        UUID fileId = UUID.randomUUID();
        assertThrows(IllegalArgumentException.class, () ->
                storageService.getPresignedDownloadUrl(fileId, 30) // Less than 60s
        );
        assertThrows(IllegalArgumentException.class, () ->
                storageService.getPresignedDownloadUrl(fileId, 100000) // More than 86400s
        );
    }

    @Test
    @DisplayName("Cleans up uploaded S3 object when DB metadata save throws immediate exception")
    void testOrphanCleanupOnDatabaseSaveFailure() throws Exception {
        InputStream stream = new ByteArrayInputStream("data".getBytes());
        when(storedFileRepository.save(any(StoredFile.class)))
                .thenThrow(new DataIntegrityViolationException("Database constraint violation"));

        AppException ex = assertThrows(AppException.class, () ->
                storageService.storeFile("report.pdf", "application/pdf", 4, stream, "teacher-1", false)
        );

        // Verify sanitized error message without leaking internal database exception
        assertEquals("FILE_METADATA_ERROR", ex.getErrorCode());
        assertEquals("Failed to record stored file metadata", ex.getMessage());

        // Verify minioClient.removeObject was called for cleanup
        verify(minioClient, times(1)).removeObject(any(RemoveObjectArgs.class));
    }

    @Test
    @DisplayName("Upload Transaction Rollback: cleans up S3 object when enclosing transaction is rolled back")
    void testStoreFileCleansUpS3OnTransactionRollback() throws Exception {
        TransactionSynchronizationManager.initSynchronization();

        InputStream stream = new ByteArrayInputStream("payload".getBytes());
        when(storedFileRepository.save(any(StoredFile.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        StoredFile stored = storageService.storeFile("homework.docx", "application/msword", 7, stream, "stu-01", false);
        assertNotNull(stored);

        // Before transaction rollback, removeObject has not been invoked
        verify(minioClient, never()).removeObject(any(RemoveObjectArgs.class));

        // Simulate transaction rollback triggering afterCompletion
        TransactionSynchronizationUtils.triggerAfterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);

        // Verify S3 object was cleaned up upon rollback completion
        verify(minioClient, times(1)).removeObject(any(RemoveObjectArgs.class));
    }

    @Test
    @DisplayName("Delete Transaction Ordering: defers S3 object deletion until AFTER transaction commit")
    void testDeleteFileDefersS3RemovalUntilAfterCommit() throws Exception {
        TransactionSynchronizationManager.initSynchronization();

        UUID fileId = UUID.randomUUID();
        StoredFile storedFile = StoredFile.builder()
                .id(fileId)
                .bucketName(bucket)
                .objectKey("private/" + fileId + ".pdf")
                .build();
        when(storedFileRepository.findById(fileId)).thenReturn(Optional.of(storedFile));

        storageService.deleteFile(fileId);

        // Verify database entity is marked deleted in the ongoing transaction
        verify(storedFileRepository, times(1)).delete(storedFile);

        // Verify S3 object has NOT been removed yet before commit occurs
        verify(minioClient, never()).removeObject(any(RemoveObjectArgs.class));

        // Simulate successful database transaction commit
        TransactionSynchronizationUtils.triggerAfterCommit();

        // Verify S3 object is safely removed after commit
        verify(minioClient, times(1)).removeObject(any(RemoveObjectArgs.class));
    }
}
