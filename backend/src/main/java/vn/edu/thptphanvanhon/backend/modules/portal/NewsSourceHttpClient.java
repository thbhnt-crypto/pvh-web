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
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.regex.Pattern;

public final class NewsSourceHttpClient {

    static final int MAX_BYTES = 1_800_000;
    private static final Duration SOURCE_TIMEOUT = Duration.ofMillis(7500);
    private static final Set<Integer> REDIRECTS = Set.of(301, 302, 303, 307, 308);
    private static final Pattern CHALLENGE = PortalMarkup.insensitive("Your support ID is:|<title>\\s*Just a moment");
    private static final String YOUTH_HOST = "doanthanhnien.vn";
    private final HttpClient http;
    private final PortalMemo.Loader<HttpClient> youthClientFactory;
    private HttpClient youthFallback;

    public NewsSourceHttpClient() {
        this(HttpClient.newBuilder().connectTimeout(SOURCE_TIMEOUT)
                .followRedirects(HttpClient.Redirect.NEVER).build());
    }

    NewsSourceHttpClient(HttpClient http) {
        this(http, YouthSourceTls::client);
    }

    NewsSourceHttpClient(HttpClient http, PortalMemo.Loader<HttpClient> youthClientFactory) {
        if (http.followRedirects() != HttpClient.Redirect.NEVER) {
            throw new IllegalArgumentException("Automatic redirects must be disabled");
        }
        this.http = http;
        this.youthClientFactory = youthClientFactory;
    }

    public boolean allows(URI url) {
        return https(url) && NewsSourceRegistry.sourceHosts().contains(url.getHost());
    }

    public String fetch(URI url) throws IOException, InterruptedException {
        return checkText(send(url, this::allows, true, SOURCE_TIMEOUT, "text/html, application/rss+xml, text/xml",
                NewsSourceHttpClient::body).content());
    }

    String page(URI url, Predicate<URI> permitted, Duration timeout, String accept) throws IOException, InterruptedException {
        return checkText(send(url, permitted, true, timeout, accept, NewsSourceHttpClient::body).content());
    }

    Transfer<byte[]> binary(URI url, Predicate<URI> permitted, Duration timeout, String accept, int limit)
            throws IOException, InterruptedException {
        return send(url, permitted, false, timeout, accept, response -> bounded(response, limit, data -> data));
    }

    record Transfer<T>(URI address, T content) {
    }

    static final class SourceStatusException extends IOException {
        private final int status;

        SourceStatusException(int status) {
            super("Nguồn trả HTTP " + status);
            this.status = status;
        }

        int status() {
            return status;
        }
    }

    private static boolean https(URI url) {
        return url != null && "https".equals(url.getScheme()) && url.getPort() == -1
                && url.getRawUserInfo() == null && url.getRawFragment() == null && url.getHost() != null;
    }

    private <T> Transfer<T> send(URI url, Predicate<URI> permitted, boolean sameHost, Duration timeout,
                                 String accept, HttpResponse.BodyHandler<T> handler)
            throws IOException, InterruptedException {
        if (!https(url) || !permitted.test(url)) {
            throw new IOException("Nguồn nằm ngoài danh sách được phép");
        }
        String originalHost = url.getHost();
        long started = System.nanoTime();
        for (int attempt = 0; attempt < 3; attempt++) {
            HttpResponse<T> response;
            try {
                response = request(http, url, started, timeout, accept, handler);
            } catch (IOException failure) {
                if (!YOUTH_HOST.equals(url.getHost()) || !NewsSyncFailure.isPkix(failure)) {
                    throw failure;
                }
                response = request(youthFallback(), url, started, timeout, accept, handler);
            }
            if (REDIRECTS.contains(response.statusCode())) {
                String location = response.headers().firstValue("Location").orElse(null);
                url = PortalMarkup.url(location, url, host -> !sameHost || originalHost.equals(host));
                if (!https(url) || !permitted.test(url)) {
                    throw new IOException("Chuyển hướng ngoài nguồn đã xác minh");
                }
                continue;
            }
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new SourceStatusException(response.statusCode());
            }
            return new Transfer<>(url, response.body());
        }
        throw new IOException("Nguồn chuyển hướng nhiều lần");
    }

    private synchronized HttpClient youthFallback() throws IOException, InterruptedException {
        if (youthFallback == null) {
            HttpClient candidate = youthClientFactory.load();
            if (candidate.followRedirects() != HttpClient.Redirect.NEVER) {
                throw new IOException("Yêu cầu TLS dự phòng không được tự chuyển hướng");
            }
            youthFallback = candidate;
        }
        return youthFallback;
    }

    private static <T> HttpResponse<T> request(HttpClient client, URI url, long started, Duration timeout,
                                               String accept, HttpResponse.BodyHandler<T> handler)
            throws IOException, InterruptedException {
        long remaining = remainingNanos(started, timeout);
        HttpRequest request = HttpRequest.newBuilder(url).timeout(Duration.ofNanos(remaining))
                .header("Accept", accept).GET().build();
        CompletableFuture<HttpResponse<T>> pending = client.sendAsync(request, handler);
        try {
            return pending.get(remainingNanos(started, timeout), TimeUnit.NANOSECONDS);
        } catch (TimeoutException | HttpTimeoutException exceeded) {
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
    }

    private static String checkText(String text) throws IOException {
        if (CHALLENGE.matcher(text).find()) {
            throw new IOException("Nguồn yêu cầu xác minh");
        }
        return text.startsWith("\ufeff") ? text.substring(1) : text;
    }

    private static long remainingNanos(long started, Duration timeout) throws HttpTimeoutException {
        long remaining = timeout.toNanos() - (System.nanoTime() - started);
        if (remaining <= 0) {
            throw new HttpTimeoutException("Nguồn vượt thời gian đọc");
        }
        return remaining;
    }

    static HttpResponse.BodySubscriber<String> body(HttpResponse.ResponseInfo response) {
        return bounded(response, MAX_BYTES, data -> new String(data, StandardCharsets.UTF_8));
    }

    private static <T> HttpResponse.BodySubscriber<T> bounded(HttpResponse.ResponseInfo response, int maximum,
                                                              Function<byte[], T> decoder) {
        int status = response.statusCode();
        if (status < 200 || status >= 300) {
            return new LimitedBody<>(false, null, maximum, decoder);
        }
        boolean oversized = response.headers().firstValueAsLong("Content-Length").orElse(0) > maximum;
        return new LimitedBody<>(!oversized, oversized ? tooLarge() : null, maximum, decoder);
    }

    private static IOException tooLarge() {
        return new IOException("Nguồn vượt dung lượng đọc");
    }

    private static class LimitedBody<T> implements HttpResponse.BodySubscriber<T> {
        private final CompletableFuture<T> result = new CompletableFuture<>();
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private final boolean readBody;
        private final IOException reject;
        private final int maximum;
        private final Function<byte[], T> decoder;
        private Flow.Subscription subscription;

        LimitedBody(boolean readBody, IOException reject, int maximum, Function<byte[], T> decoder) {
            this.readBody = readBody;
            this.reject = reject;
            this.maximum = maximum;
            this.decoder = decoder;
        }

        @Override
        public CompletionStage<T> getBody() {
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
                result.complete(decoder.apply(new byte[0]));
            } else {
                result.completeExceptionally(reject);
            }
            subscription.cancel();
        }

        @Override
        public void onNext(List<ByteBuffer> buffers) {
            for (ByteBuffer buffer : buffers) {
                if (buffer.remaining() > maximum - bytes.size()) {
                    result.completeExceptionally(tooLarge());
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
            result.complete(decoder.apply(bytes.toByteArray()));
        }
    }
}
