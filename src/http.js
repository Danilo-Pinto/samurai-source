// Shared upstream HTTP behavior for every scraper.
//
// The origin site blocks requests with a bare Node fetch user agent, so we
// always ask as a regular browser. Every HTML fetch also gets a timeout
// (a slow origin must not hang the client for minutes) and a status check
// (a 403/500/challenge page parsed as if it were the real page would look
// like "anime not found" and hide an IP block).

const USER_AGENT =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const BROWSER_HEADERS = {
    "user-agent": USER_AGENT,
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "accept-language": "en-US,en;q=0.9",
};

const HTML_TIMEOUT_MS = 10_000;

// Identifiable upstream failure: the error middleware turns it into a 502
// instead of a misleading 404 or a crashed process.
class UpstreamError extends Error {
    constructor(message, { status, cause } = {}) {
        super(message, cause ? { cause } : undefined);
        this.name = "UpstreamError";
        this.upstream = true;
        if (status !== undefined) this.status = status;
    }
}

async function fetchHtml(url, { timeoutMs = HTML_TIMEOUT_MS, headers } = {}) {
    let response;
    try {
        response = await fetch(url, {
            headers: { ...BROWSER_HEADERS, ...headers },
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (err) {
        throw new UpstreamError(`origin request failed: ${err.message}`, { cause: err });
    }
    if (!response.ok) {
        // Drain the body so the connection can be reused/closed cleanly.
        if (response.body && typeof response.body.cancel === "function") {
            try { await response.body.cancel(); } catch { /* already closed */ }
        }
        throw new UpstreamError(`origin answered ${response.status}`, { status: response.status });
    }
    return response.text();
}

// Fetch for the video stream: the timeout covers only waiting for the
// response headers. Once headers arrive the timer is cleared so a long
// download is never aborted by it, while an external signal (the client
// disconnecting) still aborts the transfer at any point.
async function fetchStream(url, { headers, signal, timeoutMs = HTML_TIMEOUT_MS } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(
        () => controller.abort(new DOMException("upstream headers timed out", "TimeoutError")),
        timeoutMs
    );
    if (signal) {
        if (signal.aborted) controller.abort(signal.reason);
        else signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
    }
    try {
        return await fetch(url, { headers, signal: controller.signal });
    } catch (err) {
        // A client disconnect is not an upstream failure; let it through
        // untouched so the caller can just stop quietly.
        if (signal && signal.aborted) throw err;
        throw new UpstreamError(`origin request failed: ${err.message}`, { cause: err });
    } finally {
        clearTimeout(timer);
    }
}

module.exports = { USER_AGENT, BROWSER_HEADERS, UpstreamError, fetchHtml, fetchStream };
