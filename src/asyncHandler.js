// Express 4 does not catch rejected promises from async route handlers:
// an unhandled rejection (e.g. the origin site being unreachable) would
// crash the whole process and the client would never get an answer.
// Wrapping every handler forwards failures to the error middleware below.

function asyncHandler(handler) {
    return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

// Failures talking to the origin site (network error, timeout, non-2xx
// answer flagged by src/http.js) are not this API's fault: answer 502.
// Anything else is a bug here: answer a plain 500 without leaking the
// stack trace or internal messages to the client.
function isUpstreamError(err) {
    return Boolean(err) && (
        err.upstream === true ||
        err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        // undici reports connection failures as TypeError: fetch failed
        (err instanceof TypeError && /fetch failed/i.test(err.message))
    );
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        // The answer already started (e.g. mid-stream): nothing sane can
        // be sent anymore, just close it.
        res.end();
        return;
    }
    if (isUpstreamError(err)) {
        return res.status(502).json({ error: "origin site unavailable" });
    }
    console.error(err);
    return res.status(500).json({ error: "internal server error" });
}

module.exports = { asyncHandler, errorHandler, isUpstreamError };
