const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const src = ["math", "mesh"]
    .map((name) => fs.readFileSync(path.join(__dirname, "../js/" + name + ".js"), "utf8"))
    .join("\n");
const { generate, transform, vector, sub, model } = vm.runInNewContext(
    src + "\n;({generate,transform,vector,sub,model})",
);
const approx = (a, b) => assert(Math.abs(a - b) < 1e-7, a + " ≠ " + b);
const options = {
    size: [1, 1, 1],
    angles: [0, 0, 0],
    offset: [0, 0, 0],
    p1: [-105, -65, -46],
    p2: [100, 45, 103],
    turn: 0,
};
const cases = new Set();
for (let seed = 0; seed < 10000; seed++) {
    const m = generate(seed);
    assert(m.valid);
    assert.equal(m.vertices.length, 2 * (2 * m.N + m.M));
    assert.equal(m.vertices.length, new Set(m.vertices.map((v) => v.join(","))).size);
    assert.equal(m.edges.length, 3 * m.vertices.length);
    assert.equal(m.triangles.length, 2 * m.vertices.length);
    assert(m.hole < 0.6 * m.inner && m.hole + Math.hypot(m.dx, m.dy) < m.inner);
    cases.add(m.N + "/" + m.M);
    const cap = m.triangles.slice(0, m.caps).filter((_, i) => !(i % 2));
    const area = cap.reduce((s, f) => {
        const [a, b, c] = f.map((i) => m.vertices[i]);
        const z = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        assert(z < 0);
        return s - z / 2;
    }, 0);
    approx(
        area,
        m.N * m.outer * m.inner * Math.sin(Math.PI / m.N) -
            (m.M * m.hole ** 2 * Math.sin((2 * Math.PI) / m.M)) / 2,
    );
}
assert.equal(cases.size, 16);
const mesh = generate(13);
assert.deepEqual(mesh, generate(13));
const scene = transform(mesh, options);
for (const point of [options.p1, options.p2]) {
    const out = vector(model({ ...options, turn: 79 }), [...point, 1]);
    approx(Math.hypot(...sub(out, point)), 0);
}
const mirror = transform(mesh, { ...options, size: [-1, 1, 1] });
approx(scene.area, mirror.area);
scene.faces.forEach((f, i) =>
    f.normal.forEach((v, j) => approx(mirror.faces[i].normal[j], j ? v : -v)),
);
approx(transform(mesh, { ...options, size: [2, 2, 2] }).area, scene.area * 4);
approx(
    transform(mesh, { ...options, angles: [22, -17, 20], offset: [12, 12, 10], turn: 83 }).area,
    scene.area,
);
console.log("OK: 10000 Seed, 16 комбинаций N и M, ось, отражение и площадь.");
console.log("Seed 13:", scene.center, scene.area);
