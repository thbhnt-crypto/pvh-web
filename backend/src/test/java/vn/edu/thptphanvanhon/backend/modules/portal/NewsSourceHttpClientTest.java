package vn.edu.thptphanvanhon.backend.modules.portal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import javax.net.ssl.SSLHandshakeException;
import java.io.IOException;
import java.net.http.HttpTimeoutException;
import java.security.cert.CertPathBuilderException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Flow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class NewsSourceHttpClientTest {

    private static final URI SCHOOL = NewsSourceRegistry.SCHOOL;
    private HttpClient http;
    private NewsSourceHttpClient client;

    @BeforeEach
    void setUp() {
        http = mock(HttpClient.class);
        when(http.followRedirects()).thenReturn(HttpClient.Redirect.NEVER);
        client = new NewsSourceHttpClient(http);
    }

    @Test
    void onlyFetchesExactRegisteredHttpsHostsOnDefaultPort() {
        assertThat(client.allows(SCHOOL)).isTrue();
        assertThat(client.allows(NewsSourceRegistry.Source.YOUTH_CITY.url())).isTrue();
        for (String value : List.of("http://hssv.hcm.edu.vn/", "https://hssv.hcm.edu.vn:8443/",
                "https://user@hssv.hcm.edu.vn/", "https://hssv.hcm.edu.vn/#jump",
                "https://another-school.hcm.edu.vn/", "https://hssv.hcm.edu.vn.example.org/",
                "https://127.0.0.1/")) {
            URI invalid = URI.create(value);
            assertThatThrownBy(() -> client.fetch(invalid)).isInstanceOf(IOException.class)
                    .hasMessageContaining("danh sách");
        }
        verify(http, never()).sendAsync(any(HttpRequest.class), any());
    }

    @Test
    void manuallyResolvesRelativeRedirectAndSendsBoundedRequests() throws Exception {
        var redirect = response(302, Map.of("Location", List.of("/feeds/news.xml#jump")), "");
        var feed = response(200, Map.of(), "\ufeff<rss/>");
        when(http.<String>sendAsync(any(HttpRequest.class), any())).thenReturn(redirect).thenReturn(feed);
        assertThat(client.fetch(SCHOOL)).isEqualTo("<rss/>");
        ArgumentCaptor<HttpRequest> requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http, times(2)).sendAsync(requests.capture(), any());
        assertThat(requests.getAllValues()).extracting(HttpRequest::uri)
                .containsExactly(SCHOOL, SCHOOL.resolve("/feeds/news.xml"));
        for (HttpRequest request : requests.getAllValues()) {
            assertThat(request.timeout()).hasValueSatisfying(timeout ->
                    assertThat(timeout).isPositive().isLessThanOrEqualTo(Duration.ofMillis(7500)));
        }
    }

    @Test
    void rejectsCrossHostRedirectEvenToAnotherRegisteredSource() {
        var reply = response(307, Map.of("Location", List.of("https://hssv.hcm.edu.vn/")), "");
        when(http.<String>sendAsync(any(HttpRequest.class), any())).thenReturn(reply);
        assertThatThrownBy(() -> client.fetch(SCHOOL)).isInstanceOf(IOException.class).hasMessageContaining("Chuyển hướng");
        verify(http).sendAsync(any(HttpRequest.class), any());
    }

    @Test
    void stopsAtThreeHopsAndRejectsChallengeMarkup() {
        var reply = response(303, Map.of("Location", List.of("/again")), "");
        when(http.<String>sendAsync(any(HttpRequest.class), any())).thenReturn(reply);
        assertThatThrownBy(() -> client.fetch(SCHOOL)).isInstanceOf(IOException.class).hasMessageContaining("nhiều lần");
        verify(http, times(3)).sendAsync(any(HttpRequest.class), any());

        var challenge = response(200, Map.of(), "<title>Just a moment</title>");
        when(http.<String>sendAsync(any(HttpRequest.class), any())).thenReturn(challenge);
        assertThatThrownBy(() -> client.fetch(SCHOOL)).isInstanceOf(IOException.class).hasMessageContaining("xác minh");
    }

    @Test
    void limitsBothDeclaredAndActualByteCountAndCancelsSubscription() {
        var declared = NewsSourceHttpClient.body(info(200,
                Map.of("Content-Length", List.of(Integer.toString(NewsSourceHttpClient.MAX_BYTES + 1)))));
        var streamed = NewsSourceHttpClient.body(info(200, Map.of()));
        var declaredSubscription = mock(Flow.Subscription.class);
        var streamedSubscription = mock(Flow.Subscription.class);
        declared.onSubscribe(declaredSubscription);
        streamed.onSubscribe(streamedSubscription);
        streamed.onNext(List.of(ByteBuffer.allocate(NewsSourceHttpClient.MAX_BYTES)));
        streamed.onNext(List.of(ByteBuffer.wrap(new byte[]{'!'})));

        for (var subscriber : List.of(declared, streamed)) {
            assertThatThrownBy(() -> subscriber.getBody().toCompletableFuture().join())
                    .hasCauseInstanceOf(IOException.class).hasRootCauseMessage("Nguồn vượt dung lượng đọc");
        }
        verify(declaredSubscription).cancel();
        verify(streamedSubscription).cancel();
    }

    @Test
    void decodesUtf8AcrossBodyChunksAndDiscardsRedirectBody() {
        var normal = NewsSourceHttpClient.body(info(200, Map.of()));
        normal.onSubscribe(mock(Flow.Subscription.class));
        byte[] utf8 = "Hớn".getBytes(StandardCharsets.UTF_8);
        normal.onNext(List.of(ByteBuffer.wrap(utf8, 0, 2)));
        normal.onNext(List.of(ByteBuffer.wrap(utf8, 2, utf8.length - 2)));
        normal.onComplete();
        assertThat(normal.getBody().toCompletableFuture().join()).isEqualTo("Hớn");

        var redirect = NewsSourceHttpClient.body(info(301, Map.of()));
        var subscription = mock(Flow.Subscription.class);
        redirect.onSubscribe(subscription);
        verify(subscription).cancel();
        assertThat(redirect.getBody().toCompletableFuture().join()).isEmpty();
    }

    @Test
    void retriesOnlyVerifiedYouthHostWithStandardChainSupplement() throws Exception {
        var missingChain = new SSLHandshakeException("TLS certificate could not be validated");
        missingChain.initCause(new CertPathBuilderException("Missing issuer"));
        var failed = CompletableFuture.<HttpResponse<String>>failedFuture(missingChain);
        when(http.<String>sendAsync(any(HttpRequest.class), any())).thenReturn(failed);

        HttpClient fallback = mock(HttpClient.class);
        when(fallback.followRedirects()).thenReturn(HttpClient.Redirect.NEVER);
        var youth = NewsSourceRegistry.Source.YOUTH.url();
        var reply = response(200, Map.of(), "<html>source</html>");
        when(fallback.<String>sendAsync(any(HttpRequest.class), any())).thenReturn(reply);

        var policy = new NewsSourceHttpClient(http, () -> fallback);
        assertThat(policy.fetch(youth)).isEqualTo("<html>source</html>");
        assertThatThrownBy(() -> policy.fetch(SCHOOL)).isInstanceOf(SSLHandshakeException.class);
        ArgumentCaptor<HttpRequest> requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(fallback).sendAsync(requests.capture(), any());
        assertThat(requests.getValue().uri()).isEqualTo(youth);
        assertThat(NewsSyncFailure.label(missingChain)).startsWith("TLS:").contains("PKIX");
        assertThat(NewsSyncFailure.label(new HttpTimeoutException("test"))).contains("Timeout");
        assertThat(NewsSyncFailure.label(new NewsSourceHttpClient.SourceStatusException(403))).isEqualTo("HTTP 403");
    }

    @SuppressWarnings("unchecked")
    private static CompletableFuture<HttpResponse<String>> response(int code, Map<String, List<String>> fields, String body) {
        HttpResponse<String> result = mock(HttpResponse.class);
        when(result.statusCode()).thenReturn(code);
        when(result.headers()).thenReturn(headers(fields));
        when(result.body()).thenReturn(body);
        return CompletableFuture.completedFuture(result);
    }

    private static HttpResponse.ResponseInfo info(int code, Map<String, List<String>> fields) {
        var result = mock(HttpResponse.ResponseInfo.class);
        when(result.statusCode()).thenReturn(code);
        when(result.headers()).thenReturn(headers(fields));
        return result;
    }

    private static HttpHeaders headers(Map<String, List<String>> fields) {
        return HttpHeaders.of(fields, (key, value) -> true);
    }
}
