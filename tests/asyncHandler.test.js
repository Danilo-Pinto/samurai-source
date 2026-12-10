const test = require("node:test");
const assert = require("node:assert/strict");
const { asyncHandler, errorHandler } = require("../src/asyncHandler");

function fakeRes() {
    return {
        headersSent: false,
        statusCode: undefined,
        body: undefined,
        ended: false,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
        end() { this.ended = true; },
    };
}

test("asyncHandler forwards a rejected handler to next instead of crashing", async () => {
    const failure = new TypeError("fetch failed");
    const handler = asyncHandler(async () => { throw failure; });
    const forwarded = await new Promise((resolve) => handler({}, fakeRes(), resolve));
    assert.equal(forwarded, failure);
});

test("errorHandler answers 502 when the origin site is unreachable", () => {
    const res = fakeRes();
    errorHandler(new TypeError("fetch failed"), {}, res, () => {});
    assert.equal(res.statusCode, 502);
    assert.deepEqual(res.body, { error: "origin site unavailable" });
});

test("errorHandler answers 502 for upstream timeouts and flagged errors", () => {
    for (const err of [
        Object.assign(new Error("timed out"), { name: "TimeoutError" }),
        Object.assign(new Error("origin answered 403"), { upstream: true }),
    ]) {
        const res = fakeRes();
        errorHandler(err, {}, res, () => {});
        assert.equal(res.statusCode, 502);
    }
});

test("errorHandler answers a plain 500 without leaking internals", () => {
    const res = fakeRes();
    const originalError = console.error;
    console.error = () => {};
    try {
        errorHandler(new Error("secret stack detail"), {}, res, () => {});
    } finally {
        console.error = originalError;
    }
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { error: "internal server error" });
});

test("errorHandler just closes the response when headers were already sent", () => {
    const res = fakeRes();
    res.headersSent = true;
    errorHandler(new Error("mid-stream failure"), {}, res, () => {});
    assert.equal(res.ended, true);
    assert.equal(res.statusCode, undefined);
});
