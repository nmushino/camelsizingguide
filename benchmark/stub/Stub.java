import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.concurrent.Executors;

/** Echo backend that waits before answering. Run: java Stub.java (PORT, ?delay=ms or DELAY_MS). */
public class Stub {
    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "9000"));
        long defaultDelay = Long.parseLong(System.getenv().getOrDefault("DELAY_MS", "10"));
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 1024);
        server.createContext("/", exchange -> {
            try (exchange) {
                String query = exchange.getRequestURI().getQuery();
                long delay = query != null && query.startsWith("delay=") ? Long.parseLong(query.substring(6)) : defaultDelay;
                byte[] body = exchange.getRequestBody().readAllBytes();
                Thread.sleep(delay);
                String type = exchange.getRequestHeaders().getFirst("Content-Type");
                if (type != null) exchange.getResponseHeaders().set("Content-Type", type);
                exchange.sendResponseHeaders(200, body.length == 0 ? -1 : body.length);
                if (body.length > 0) exchange.getResponseBody().write(body);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.start();
        System.out.println("stub on " + port + ", delay " + defaultDelay + " ms");
    }
}
