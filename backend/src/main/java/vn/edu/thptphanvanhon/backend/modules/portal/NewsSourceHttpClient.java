package vn.edu.thptphanvanhon.backend.modules.portal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;

public final class NewsSourceHttpClient {

    static final int MAX_BYTES = 1_800_000;
    private static final long TIMEOUT_NANOS = Duration.ofMillis(7500).toNanos();
    private static final Set<Integer> REDIRECTS = Set.of(301, 302, 303, 307, 308);
    private static final Pattern CHALLENGE = PortalMarkup.insensitive("Your support ID is:|<title>\\s*Just a moment");
    private final HttpClient http;

    public NewsSourceHttpClient() {
        this(HttpClient.newBuilder().connectTimeout(Duration.ofMillis(7500))
                .followRedirects(HttpClient.Redirect.NEVER).build());
    }

    NewsSourceHttpClient(HttpClient http) {
        if (http.followRedirects() != HttpClient.Redirect.NEVER) {
            throw new IllegalArgumentException("Automatic redirects must be disabled");
        }
        this.http = http;
    }

    public boolean allows(URI url) {
        return url != null && "https".equals(url.getScheme()) && url.getPort() == -1
                && url.getRawUserInfo() == null && url.getRawFragment() == null
                && url.getHost() != null && NewsSourceRegistry.sourceHosts().contains(url.getHost());
    }

    public String fetch(URI url) throws IOException, InterruptedException {
        if (!allows(url)) {
            throw new IOException("Nguồn nằm ngoài danh sách được phép");
        }
        String originalHost = url.getHost();
        long started = System.nanoTime();
        for (int attempt = 0; attempt < 3; attempt++) {
            long remaining = remainingNanos(started);
            HttpRequest request = HttpRequest.newBuilder(url).timeout(Duration.ofNanos(remaining))
                    .header("Accept", "text/html, application/rss+xml, text/xml").GET().build();
            CompletableFuture<HttpResponse<String>> pending = http.sendAsync(request, NewsSourceHttpClient::body);
            HttpResponse<String> response;
            try {
                response = pending.get(remainingNanos(started), TimeUnit.NANOSECONDS);
            } catch (TimeoutException | HttpTimeoutException timeout) {
                pending.cancel(true);
                throw new HttpTimeoutException("Nguồn vượt thời gian đọc");
            } catch (InterruptedException interrupted) {
                pending.cancel(true);
                throw interrupted;
            } catch (ExecutionException failed) {
                if (failed.getCause() instanceof IOException io) {
                    throw io;
                }
                throw new IOException("Không đọc được nội dung nguồn", failed.getCause());
            }
            if (REDIRECTS.contains(response.statusCode())) {
                String location = response.headers().firstValue("Location").orElse(null);
                url = PortalMarkup.url(location, url, originalHost::equals);
                if (!allows(url)) {
                    throw new IOException("Chuyển hướng ngoài nguồn đã xác minh");
                }
                continue;
            }
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new IOException("Nguồn trả HTTP " + response.statusCode());
            }
            String text = response.body();
            if (CHALLENGE.matcher(text).find()) {
                throw new IOException("Nguồn yêu cầu xác minh");
            }
            return text.startsWith("\ufeff") ? text.substring(1) : text;
        }
        throw new IOException("Nguồn chuyển hướng nhiều lần");
    }

    private static long remainingNanos(long started) throws HttpTimeoutException {
        long remaining = TIMEOUT_NANOS - (System.nanoTime() - started);
        if (remaining <= 0) {
            throw new HttpTimeoutException("Nguồn vượt thời gian đọc");
        }
        return remaining;
    }

    static HttpResponse.BodySubscriber<String> body(HttpResponse.ResponseInfo response) {
        int status = response.statusCode();
        if (status < 200 || status >= 300) {
            return new LimitedBody(false, null);
        }
        boolean oversized = response.headers().firstValueAsLong("Content-Length").orElse(0) > MAX_BYTES;
        return new LimitedBody(!oversized, oversized ? new IOException("Nguồn vượt dung lượng đọc") : null);
    }

    private static class LimitedBody implements HttpResponse.BodySubscriber<String> {
        private final CompletableFuture<String> result = new CompletableFuture<>();
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private final boolean readBody;
        private final IOException reject;
        private Flow.Subscription subscription;

        LimitedBody(boolean readBody, IOException reject) {
            this.readBody = readBody;
            this.reject = reject;
        }

        @Override
        public CompletionStage<String> getBody() {
            return result;
        }

        @Override
        public void onSubscribe(Flow.Subscription subscription) {
            this.subscription = subscription;
            if (readBody) {
                subscription.request(1);
                return;
            }
            if (reject == null) {
                result.complete("");
            } else {
                result.completeExceptionally(reject);
            }
            subscription.cancel();
        }

        @Override
        public void onNext(List<ByteBuffer> buffers) {
            for (ByteBuffer buffer : buffers) {
                if (buffer.remaining() > MAX_BYTES - bytes.size()) {
                    result.completeExceptionally(new IOException("Nguồn vượt dung lượng đọc"));
                    subscription.cancel();
                    return;
                }
                byte[] chunk = new byte[buffer.remaining()];
                buffer.get(chunk);
                bytes.writeBytes(chunk);
            }
            subscription.request(1);
        }

        @Override
        public void onError(Throwable error) {
            result.completeExceptionally(error);
        }

        @Override
        public void onComplete() {
            result.complete(bytes.toString(StandardCharsets.UTF_8));
        }
    }
}
