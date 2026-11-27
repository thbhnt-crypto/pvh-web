package vn.edu.thptphanvanhon.backend.modules.portal;

import javax.net.ssl.CertPathTrustManagerParameters;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertStore;
import java.security.cert.CertificateFactory;
import java.security.cert.CollectionCertStoreParameters;
import java.security.cert.PKIXBuilderParameters;
import java.security.cert.TrustAnchor;
import java.security.cert.X509CertSelector;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

final class YouthSourceTls {
    private static final String INTERMEDIATE = "/portal/tls/sectigo-dv-r36.pem";

    private YouthSourceTls() {
    }

    static HttpClient client() throws IOException {
        SSLParameters https = new SSLParameters();
        https.setEndpointIdentificationAlgorithm("HTTPS");
        return HttpClient.newBuilder().connectTimeout(Duration.ofMillis(7500))
                .sslContext(context()).sslParameters(https).followRedirects(HttpClient.Redirect.NEVER).build();
    }

    private static SSLContext context() throws IOException {
        try (InputStream input = YouthSourceTls.class.getResourceAsStream(INTERMEDIATE)) {
            if (input == null) {
                throw new IOException("Thiếu chứng chỉ trung gian của nguồn tin");
            }
            var intermediate = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(input);
            var defaults = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            defaults.init((KeyStore) null);
            Set<TrustAnchor> anchors = Arrays.stream(defaults.getTrustManagers())
                    .filter(X509TrustManager.class::isInstance).map(X509TrustManager.class::cast)
                    .flatMap(manager -> Arrays.stream(manager.getAcceptedIssuers()))
                    .map(certificate -> new TrustAnchor(certificate, null)).collect(Collectors.toUnmodifiableSet());

            // The extra certificate is a candidate intermediate. Only the standard trust store supplies anchors.
            var pkix = new PKIXBuilderParameters(anchors, new X509CertSelector());
            pkix.setRevocationEnabled(Boolean.getBoolean("com.sun.net.ssl.checkRevocation"));
            pkix.addCertStore(CertStore.getInstance("Collection", new CollectionCertStoreParameters(List.of(intermediate))));
            var supplemented = TrustManagerFactory.getInstance("PKIX");
            supplemented.init(new CertPathTrustManagerParameters(pkix));

            SSLContext context = SSLContext.getInstance("TLS");
            context.init(null, supplemented.getTrustManagers(), null);
            return context;
        } catch (GeneralSecurityException failure) {
            throw new IOException("Không cấu hình được chuỗi chứng chỉ của nguồn tin", failure);
        }
    }
}
