"use strict";
const rad = (a) => (a * Math.PI) / 180;
const sub = (a, b) => a.slice(0, 3).map((x, i) => x - b[i]);
const add = (a, b) => a.slice(0, 3).map((x, i) => x + b[i]);
const scale = (a, k) => a.map((x) => x * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const unit = (a) => scale(a, 1 / Math.hypot(...a));
const vector = (A, v) => A.map((row) => row.reduce((s, x, i) => s + x * v[i], 0));
const product = (...matrices) =>
    matrices.reduce((A, B) =>
        A.map((row) => row.map((_, j) => row.reduce((s, x, k) => s + x * B[k][j], 0))),
    );
function translation([x, y, z]) {
    return [
        [1, 0, 0, x],
        [0, 1, 0, y],
        [0, 0, 1, z],
        [0, 0, 0, 1],
    ];
}
function scaling([x, y, z]) {
    return [
        [x, 0, 0, 0],
        [0, y, 0, 0],
        [0, 0, z, 0],
        [0, 0, 0, 1],
    ];
}
function rotation([x, y, z], degrees) {
    const c = Math.cos(rad(degrees)),
        s = Math.sin(rad(degrees)),
        t = 1 - c;
    return [
        [c + x * x * t, x * y * t - z * s, x * z * t + y * s, 0],
        [y * x * t + z * s, c + y * y * t, y * z * t - x * s, 0],
        [z * x * t - y * s, z * y * t + x * s, c + z * z * t, 0],
        [0, 0, 0, 1],
    ];
}
function model({ offset, size, angles: [x, y, z], p1, p2, turn }) {
    const u = unit(sub(p2, p1));
    return product(
        translation(p1),
        rotation(u, turn),
        translation(scale(p1, -1)),
        translation(offset),
        rotation([0, 0, 1], z),
        rotation([0, 1, 0], y),
        rotation([1, 0, 0], x),
        scaling(size),
    );
}
function lookAt(eye, target, up) {
    const z = unit(sub(eye, target)),
        x = unit(cross(up, z)),
        y = cross(z, x);
    return [...[x, y, z].map((v) => [...v, -dot(v, eye)]), [0, 0, 0, 1]];
}
function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(rad(fov) / 2);
    return [
        [f / aspect, 0, 0, 0],
        [0, f, 0, 0],
        [0, 0, (far + near) / (near - far), (2 * far * near) / (near - far)],
        [0, 0, -1, 0],
    ];
}
