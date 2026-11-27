package vn.edu.thptphanvanhon.backend.core.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import lombok.extern.slf4j.Slf4j;
import java.io.*;
import java.nio.file.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Slf4j
@Service
@ConditionalOnProperty(name="app.storage.provider", havingValue="local", matchIfMissing=true)
public class LocalFileStorageService implements FileStorageService {
 private final StoredFileRepository files;
 private final Path root;

 public LocalFileStorageService(StoredFileRepository files,@Value("${app.storage.local-root:./data/uploads}") String root) {
  this.files=files;
  this.root=Path.of(root).toAbsolutePath().normalize();
  try {
   checkRoot();
   Files.createDirectories(this.root);
   checkRoot();
  } catch(IOException e) { throw storageError(); }
 }

 private void checkRoot() throws IOException {
  for(Path path=root;path!=null;path=path.getParent()) {
   if(Files.exists(path,LinkOption.NOFOLLOW_LINKS) && (Files.isSymbolicLink(path)||!path.toRealPath().equals(path))) throw new IOException("Linked storage path");
  }
 }

 private Path path(StoredFile file) throws IOException {
  checkRoot();
  if(!"local".equals(file.getBucketName()) || !file.getId().toString().equals(file.getObjectKey())) throw new IOException("Invalid local object key");
  return root.resolve(file.getId().toString());
 }

 private StoredFile required(UUID id) {
  return files.findById(id).orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND,"FILE_NOT_FOUND","Không tìm thấy tệp"));
 }

 private static AppException storageError() {
  return new AppException(HttpStatus.INTERNAL_SERVER_ERROR,"FILE_STORAGE_ERROR","Không đọc hoặc lưu được tệp. Vui lòng thử lại.");
 }

 private void cleanup(Path path) {
  try { checkRoot(); Files.deleteIfExists(path); }
  catch(IOException e) { log.error("Could not clean up local object {}",path.getFileName(),e); }
 }

 @Override @Transactional
 public StoredFile storeFile(String originalName,String contentType,long size,InputStream contentStream,String uploadedBy,boolean isPublic) {
  if(originalName==null||originalName.isBlank()||originalName.length()>255||originalName.contains("..")||originalName.contains("/")||originalName.contains("\\")||originalName.chars().anyMatch(Character::isISOControl)) throw new IllegalArgumentException("Invalid file name");
  if(contentType==null||contentType.length()>128||!contentType.matches("^[a-zA-Z0-9!#$&^_.+-]+/[a-zA-Z0-9!#$&^_.+-]+$")) throw new IllegalArgumentException("Invalid content type");
  if(size<=0||size>50L*1024*1024||contentStream==null) throw new IllegalArgumentException("Invalid file size or stream");
  UUID id=UUID.randomUUID();
  Path target=root.resolve(id.toString());
  boolean created=false;
  try {
   checkRoot();
   try(var output=Files.newOutputStream(target,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE,LinkOption.NOFOLLOW_LINKS)) {
    created=true;
    byte[] buffer=new byte[8192]; long total=0; int count;
    while((count=contentStream.read(buffer))!=-1) {
     total+=count; if(total>size) throw new IOException("Stream exceeds declared size");
     output.write(buffer,0,count);
    }
    if(total!=size) throw new IOException("Truncated stream");
   }
   if(TransactionSynchronizationManager.isSynchronizationActive()) {
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
     @Override public void afterCompletion(int status) { if(status==STATUS_ROLLED_BACK) cleanup(target); }
    });
   }
   return files.save(StoredFile.builder().id(id).createdAt(OffsetDateTime.now()).fileName(id.toString()).originalName(originalName)
     .contentType(contentType).fileSize(size).bucketName("local").objectKey(id.toString()).uploadedBy(uploadedBy).isPublic(isPublic).build());
  } catch(Exception e) {
   if(created) cleanup(target);
   throw storageError();
  }
 }

 @Override @Transactional(readOnly=true)
 public InputStream getFileContent(UUID id) {
  StoredFile file=required(id);
  try {
   Path target=path(file);
   if(!Files.isRegularFile(target,LinkOption.NOFOLLOW_LINKS)||Files.size(target)!=file.getFileSize()) throw new IOException("Missing or altered object");
   return Files.newInputStream(target,LinkOption.NOFOLLOW_LINKS);
  } catch(IOException e) { throw storageError(); }
 }

 @Override public String getPresignedDownloadUrl(UUID id,int expirySeconds) {
  if(expirySeconds<60||expirySeconds>86400) throw new IllegalArgumentException("Expiry must be between 60 and 86400 seconds");
  required(id);
  // Local downloads always pass through the controller's current user/scope checks.
  return "/api/v1/files/"+id;
 }

 @Override @Transactional
 public void deleteFile(UUID id) {
  StoredFile file=required(id); final Path target;
  try { target=path(file); } catch(IOException e) { throw storageError(); }
  files.delete(file);
  // A crash after commit may leave an unreferenced object; reconciliation can remove it later.
  if(TransactionSynchronizationManager.isSynchronizationActive()) {
   TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
    @Override public void afterCommit() { cleanup(target); }
   });
  } else cleanup(target);
 }
}
