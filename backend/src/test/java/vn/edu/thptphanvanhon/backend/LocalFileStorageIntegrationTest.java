package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.edu.thptphanvanhon.backend.core.storage.*;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfSystemProperty(named="liveIntegration",matches="true")
@SpringBootTest
class LocalFileStorageIntegrationTest extends AbstractIntegrationTest {
 static final Path ROOT;
 static { try { ROOT=Files.createTempDirectory("pvh-local-storage-test-").toRealPath(); } catch(IOException e) { throw new ExceptionInInitializerError(e); } }
 @DynamicPropertySource static void storage(DynamicPropertyRegistry registry) {
  registry.add("app.storage.provider",() -> "local");
  registry.add("app.storage.local-root",() -> ROOT.toString());
 }
 @Autowired FileStorageService storage;
 @Autowired StoredFileRepository files;
 @Autowired PlatformTransactionManager transactions;
 final Set<UUID> ids=new HashSet<>();
 static final byte[] PDF="%PDF-1.7\nLocal test".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
 TransactionTemplate tx() { return new TransactionTemplate(transactions); }
 StoredFile upload() { var file=storage.storeFile("policy.pdf","application/pdf",PDF.length,new ByteArrayInputStream(PDF),"1",false); ids.add(file.getId()); return file; }
 long objectCount() throws IOException { try(var entries=Files.list(ROOT)) { return entries.count(); } }
 @AfterEach void cleanup() throws IOException {
  for(UUID id:ids) { files.deleteById(id); Files.deleteIfExists(ROOT.resolve(id.toString())); }
  assertEquals(0,objectCount());
 }
 @AfterAll static void removeRoot() throws IOException { Files.delete(ROOT); }

 @Test void commitAndServiceReconstructionPreserveBytesAndMetadata() throws Exception {
  var file=upload();
  assertTrue(files.existsById(file.getId()));
  assertInstanceOf(LocalFileStorageService.class,storage);
  var restarted=new LocalFileStorageService(files,ROOT.toString());
  try(var input=restarted.getFileContent(file.getId())) { assertArrayEquals(PDF,input.readAllBytes()); }
  assertEquals("/api/v1/files/"+file.getId(),storage.getPresignedDownloadUrl(file.getId(),60));
  storage.deleteFile(file.getId());
  assertFalse(files.existsById(file.getId()));
  assertFalse(Files.exists(ROOT.resolve(file.getId().toString())));
 }

 @Test void uploadRollbackRemovesObjectAndMetadata() throws Exception {
  UUID id=tx().execute(status -> { var file=upload(); status.setRollbackOnly(); return file.getId(); });
  assertFalse(files.existsById(id));
  assertEquals(0,objectCount());
 }

 @Test void deleteRollbackPreservesObjectAndMetadata() throws Exception {
  var file=upload();
  tx().executeWithoutResult(status -> { storage.deleteFile(file.getId()); status.setRollbackOnly(); });
  assertTrue(files.existsById(file.getId()));
  try(var input=storage.getFileContent(file.getId())) { assertArrayEquals(PDF,input.readAllBytes()); }
 }

 @Test void metadataCommitFailureRemovesUploadedObject() throws Exception {
  assertThrows(RuntimeException.class,() -> storage.storeFile("policy.pdf","application/pdf",PDF.length,new ByteArrayInputStream(PDF),"x".repeat(100),false));
  assertEquals(0,objectCount());
 }

 @Test void rejectsTraversalAndMismatchedStreamLengths() throws Exception {
  assertThrows(IllegalArgumentException.class,() -> storage.storeFile("../escape.pdf","application/pdf",PDF.length,new ByteArrayInputStream(PDF),"1",false));
  for(long size:new long[]{1,PDF.length+1}) assertThrows(AppException.class,() -> storage.storeFile("file.pdf","application/pdf",size,new ByteArrayInputStream(PDF),"1",false));
  assertEquals(0,objectCount());
 }

 @Test void tamperedMetadataCannotReadOutsideRoot() {
  var file=upload();
  file.setObjectKey("../outside"); files.saveAndFlush(file);
  assertThrows(AppException.class,() -> storage.getFileContent(file.getId()));
 }

 @Test void mimeAndFoundationSizeLimitsAreEnforced() {
  assertThrows(IllegalArgumentException.class,() -> storage.storeFile("file.pdf","text/html;bad",1,new ByteArrayInputStream(PDF),"1",false));
  assertThrows(IllegalArgumentException.class,() -> storage.storeFile("file.pdf","application/pdf",50L*1024*1024+1,new ByteArrayInputStream(PDF),"1",false));
 }

 @Test void linkedStorageDirectoryIsRejected() throws Exception {
  Path outside=Files.createTempDirectory("pvh-storage-outside-test-").toRealPath();
  Path link=ROOT.resolve("linked");
  try {
   if(System.getProperty("os.name").startsWith("Windows")) {
    Process process=new ProcessBuilder("cmd.exe","/c","mklink","/J",link.toString(),outside.toString()).redirectErrorStream(true).start();
    String result=new String(process.getInputStream().readAllBytes());
    assertEquals(0,process.waitFor(),result);
   } else Files.createSymbolicLink(link,outside);
   assertThrows(AppException.class,() -> new LocalFileStorageService(files,link.toString()));
   assertTrue(Files.isDirectory(outside));
  } finally { Files.deleteIfExists(link); Files.delete(outside); }
 }
}
