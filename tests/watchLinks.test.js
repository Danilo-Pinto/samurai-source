const test = require("node:test");
const assert = require("node:assert/strict");
const { withWatchLinks } = require("../src/watchLinks");

test("adds a ready-to-open watch URL to each episode with a slug", () => {
    const episodes = [
        { name: "Golden Time Episodio 1", slug: "golden-time-episodio-1" },
        { name: "Psyren Episodio 7", slug: "psyren-episodio-7" },
    ];
    assert.deepEqual(withWatchLinks(episodes, "http://localhost:3333"), [
        {
            name: "Golden Time Episodio 1",
            slug: "golden-time-episodio-1",
            watch: "http://localhost:3333/video/golden-time-episodio-1/watch",
        },
        {
            name: "Psyren Episodio 7",
            slug: "psyren-episodio-7",
            watch: "http://localhost:3333/video/psyren-episodio-7/watch",
        },
    ]);
});

test("watch URL follows the base it was given (LAN IP, demo host)", () => {
    const [episode] = withWatchLinks(
        [{ slug: "golden-time-episodio-1" }],
        "http://192.168.0.10:3333"
    );
    assert.equal(episode.watch, "http://192.168.0.10:3333/video/golden-time-episodio-1/watch");
});

test("episodes without a slug are left unchanged", () => {
    const episodes = [{ name: "Sem link", slug: null }];
    assert.deepEqual(withWatchLinks(episodes, "http://localhost:3333"), episodes);
});

test("does not mutate the cached episode list", () => {
    const episodes = [{ name: "Golden Time Episodio 1", slug: "golden-time-episodio-1" }];
    withWatchLinks(episodes, "http://localhost:3333");
    assert.deepEqual(episodes, [{ name: "Golden Time Episodio 1", slug: "golden-time-episodio-1" }]);
});
