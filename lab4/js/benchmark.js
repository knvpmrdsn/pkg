function runBenchmark(progress) {
    const grid = new VirtualGrid(128);
    const lines = {
        step: RasterEngine.stepLine,
        dda: RasterEngine.ddaLine,
        line: RasterEngine.bresenhamLine,
        wu: RasterEngine.wuLine
    };
    const lengths = [20, 40, 60, 80, 100, 120];
    const byCount = {};
    const byLength = {};
    let seed = 41;

    function random() {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
    }

    function rays(count, length) {
        const points = [];
        for (let i = 0; i < count; i++) {
            const angle = (i % 8 + random()) * Math.PI / 4;
            const size = length || 20 + random() * 100;
            points.push({
                x: Math.round(size * Math.cos(angle)),
                y: Math.round(size * Math.sin(angle))
            });
        }
        return points;
    }

    const fan = rays(100000);
    const radii = Array.from({ length: 50000 }, () => 5 + Math.floor(random() * 56));
    const groups = lengths.map(length => rays(10000, length));

    function batch(method, data, start, end) {
        const before = performance.now();
        if (method === RasterEngine.bresenhamCircle) {
            for (let i = start; i < end; i++) {
                method(0, 0, data[i], grid);
            }
        } else {
            for (let i = start; i < end; i++) {
                method(0, 0, data[i].x, data[i].y, grid);
            }
        }
        return performance.now() - before;
    }

    function measure(method, data) {
        const runs = [];
        for (let repeat = 0; repeat < 3; repeat++) {
            grid.clear();
            let total = 0;
            const times = [];
            for (let i = 0; i < data.length; i += 10000) {
                total += batch(method, data, i, i + 10000);
                times.push(total);
            }
            runs.push(times);
        }

        runs.sort((a, b) => a[a.length - 1] - b[b.length - 1]);
        return runs[1];
    }

    for (const method of Object.values(lines)) batch(method, fan, 0, 5000);
    batch(RasterEngine.bresenhamCircle, radii, 0, 5000);

    let completed = 0;
    const series = 4 * (1 + lengths.length) + 1;
    for (const [key, method] of Object.entries(lines)) {
        byCount[key] = measure(method, fan);
        progress(++completed / series);

        byLength[key] = [];
        for (const group of groups) {
            byLength[key].push(measure(method, group)[0]);
            progress(++completed / series);
        }
    }
    byCount.circle = measure(RasterEngine.bresenhamCircle, radii);
    progress(1);
    return { byCount, byLength, lengths };
}
