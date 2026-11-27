package vn.edu.thptphanvanhon.backend.modules.portal;

import java.io.IOException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.function.ToIntFunction;

final class PortalMemo<T> {

    private static final long TTL = Duration.ofMinutes(3).toNanos();
    private final LinkedHashMap<String, Entry<T>> entries = new LinkedHashMap<>();
    private final int maxEntries;
    private final int maxWeight;
    private final ToIntFunction<T> weight;

    PortalMemo(int maxEntries, int maxWeight, ToIntFunction<T> weight) {
        this.maxEntries = maxEntries;
        this.maxWeight = maxWeight;
        this.weight = weight;
    }

    PortalMemo(int maxEntries) {
        this(maxEntries, Integer.MAX_VALUE, ignored -> 0);
    }

    interface Loader<V> {
        V load() throws IOException, InterruptedException;
    }

    private record Entry<V>(V value, long storedAt, int weight) {
    }

    T get(String key, Loader<T> loader) throws IOException, InterruptedException {
        Entry<T> current;
        synchronized (entries) {
            current = entries.get(key);
            if (current != null && System.nanoTime() - current.storedAt() < TTL) {
                return current.value();
            }
        }
        T loaded = loader.load();
        synchronized (entries) {
            entries.put(key, new Entry<>(loaded, System.nanoTime(), weight.applyAsInt(loaded)));
            int bytes = entries.values().stream().mapToInt(Entry::weight).sum();
            while (entries.size() > maxEntries || bytes > maxWeight) {
                bytes -= entries.pollFirstEntry().getValue().weight();
            }
        }
        return loaded;
    }

    T previous(String key) {
        synchronized (entries) {
            Entry<T> entry = entries.get(key);
            return entry == null ? null : entry.value();
        }
    }
}
