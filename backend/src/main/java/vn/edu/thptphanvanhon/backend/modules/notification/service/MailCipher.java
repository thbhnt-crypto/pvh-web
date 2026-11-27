package vn.edu.thptphanvanhon.backend.modules.notification.service;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
@Component
public class MailCipher {
 private final SecretKeySpec key; private final SecureRandom random=new SecureRandom();
 public MailCipher(@Value("${app.mail.encryption-key:${app.security.service-jwt-secret}}") String secret) {
  if(secret.length()<32) throw new IllegalArgumentException("Mail encryption key requires at least 32 characters");
  try { key=new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(("mail-v1:"+secret).getBytes(StandardCharsets.UTF_8)),"AES"); } catch(GeneralSecurityException e) { throw new IllegalStateException(e); }
 }
 public String encrypt(String text) { try { byte[] nonce=new byte[12]; random.nextBytes(nonce); var cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE,key,new GCMParameterSpec(128,nonce)); byte[] encrypted=cipher.doFinal(text.getBytes(StandardCharsets.UTF_8)); byte[] result=new byte[nonce.length+encrypted.length]; System.arraycopy(nonce,0,result,0,nonce.length); System.arraycopy(encrypted,0,result,nonce.length,encrypted.length); return Base64.getEncoder().encodeToString(result); } catch(GeneralSecurityException e) { throw new IllegalStateException("Cannot encrypt queued email",e); } }
 public String decrypt(String text) { try { byte[] data=Base64.getDecoder().decode(text); if(data.length<28) throw new GeneralSecurityException("Invalid encrypted email"); var cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOf(data,12))); return new String(cipher.doFinal(Arrays.copyOfRange(data,12,data.length)),StandardCharsets.UTF_8); } catch(GeneralSecurityException|IllegalArgumentException e) { throw new IllegalStateException("Cannot decrypt queued email",e); } }
}
