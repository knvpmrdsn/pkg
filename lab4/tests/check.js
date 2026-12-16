const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const file of ['virtual-grid', 'raster-engine']) {
    const source = fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8');
    vm.runInThisContext(source);
}

const grid = new VirtualGrid(300);
const engine = RasterEngine;
const methods = [engine.stepLine, engine.ddaLine, engine.bresenhamLine];

// Проверяем все направления из точки (3, -2), в том числе нулевой отрезок.
function checkLine(dx, dy) {
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    for (const method of methods) {
        const points = [];
        method(3, -2, 3 + dx, -2 + dy, {
            setPixel(x, y, a) {
                assert(Number.isInteger(x) && Number.isInteger(y) && a === 1);
                const i = points.length;
                const actualX = 3 + i * dx / (n || 1);
                const actualY = -2 + i * dy / (n || 1);
                assert(Math.abs(x - actualX) <= 0.500000001);
                assert(Math.abs(y - actualY) <= 0.500000001);
                if (method !== engine.bresenhamLine) {
                    assert(x === Math.round(actualX) && y === Math.round(actualY));
                }
                points.push([x, y]);
            }
        });
        assert.equal(points.length, n + 1);
        assert.deepEqual(points[0], [3, -2]);
        assert.deepEqual(points[n], [3 + dx, -2 + dy]);
    }

    // Ву. Сумма весов в каждом внутреннем столбце (или строке) равна 1.
    const steep = Math.abs(dy) > Math.abs(dx);
    const sums = new Map();
    engine.wuLine(3, -2, 3 + dx, -2 + dy, {
        setPixel(x, y, a) {
            assert(a >= 0 && a <= 1);
            const i = Math.abs(steep ? y + 2 : x - 3);
            sums.set(i, (sums.get(i) || 0) + a);
            const distance = steep ? Math.abs(x - 3 - dx * i / n) : Math.abs(y + 2 - dy * i / n);
            const weight = i === 0 || i === n ? 0.5 : 1;
            if (n > 0) assert(Math.abs(a - weight * (1 - distance)) < 1e-8);
        }
    });
    assert.equal(sums.size, n + 1);
    for (let i = 0; i <= n; i++) {
        const expected = n > 0 && (i === 0 || i === n) ? 0.5 : 1;
        assert(Math.abs(sums.get(i) - expected) < 1e-8);
    }
}

for (let dx = -30; dx <= 30; dx++) {
    for (let dy = -30; dy <= 30; dy++) checkLine(dx, dy);
}

// Точки окружности должны лежать в пределах половины пикселя от заданного радиуса.
for (let r = 0; r <= 150; r++) {
    grid.clear();
    engine.bresenhamCircle(-4, 3, r, grid);
    const unique = new Set();
    for (let x = 0; x <= r; x++) {
        const y = Math.round(Math.sqrt(r * r - x * x));
        if (x > y) break;
        for (const sx of [-1, 1]) {
            for (const sy of [-1, 1]) {
                for (const [a, b] of [[x, y], [y, x]]) {
                    assert.equal(grid.getPixel(-4 + sx * a, 3 + sy * b), 1);
                    unique.add([sx * a, sy * b].join(','));
                }
            }
        }
    }
    let actual = 0;
    for (const row of grid.cells) {
        for (const value of row) if (value > 0) actual++;
    }
    assert.equal(actual, unique.size);
}

grid.clear();
engine.wuLine(0, 0, 4, 1, grid);
assert.equal(grid.getPixel(1, 0), 0.75);
assert.equal(grid.getPixel(1, 1), 0.25);
assert.equal(grid.getPixel(4, 1), 0.5);
console.log('Проверено 3721 направление и смещение для каждого метода, 151 радиус и веса Ву.');
