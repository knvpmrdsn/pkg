class RasterEngine {
    static stepLine(x0, y0, x1, y1, grid) {
        const dx = x1 - x0;
        const dy = y1 - y0;

        if (dx === 0 && dy === 0) {
            grid.setPixel(x0, y0, 1);
            return;
        }

        if (Math.abs(dx) >= Math.abs(dy)) {
            for (let i = 0; i <= Math.abs(dx); i++) {
                const x = x0 + i * Math.sign(dx);
                const y = y0 + dy * (x - x0) / dx;
                grid.setPixel(x, Math.round(y), 1);
            }
        } else {
            for (let i = 0; i <= Math.abs(dy); i++) {
                const y = y0 + i * Math.sign(dy);
                const x = x0 + dx * (y - y0) / dy;
                grid.setPixel(Math.round(x), y, 1);
            }
        }
    }

    static ddaLine(x0, y0, x1, y1, grid) {
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        if (steps === 0) {
            grid.setPixel(x0, y0, 1);
            return;
        }

        const dx = (x1 - x0) / steps;
        const dy = (y1 - y0) / steps;
        let x = x0;
        let y = y0;

        for (let i = 0; i <= steps; i++) {
            grid.setPixel(Math.round(x + 1e-9), Math.round(y + 1e-9), 1);
            x += dx;
            y += dy;
        }
    }

    static bresenhamLine(x, y, x1, y1, grid) {
        const dx = Math.abs(x1 - x);
        const dy = Math.abs(y1 - y);
        const sx = Math.sign(x1 - x);
        const sy = Math.sign(y1 - y);
        let error = dx - dy;

        while (true) {
            grid.setPixel(x, y, 1);
            if (x === x1 && y === y1) break;

            const twice = 2 * error;
            if (twice >= -dy) {
                error -= dy;
                x += sx;
            }
            if (twice <= dx) {
                error += dx;
                y += sy;
            }
        }
    }

    static bresenhamCircle(cx, cy, radius, grid) {
        let x = 0;
        let y = radius;
        let d = 3 - 2 * radius;

        while (x <= y) {
            grid.setPixel(cx + x, cy + y, 1);
            grid.setPixel(cx - x, cy + y, 1);
            grid.setPixel(cx + x, cy - y, 1);
            grid.setPixel(cx - x, cy - y, 1);
            grid.setPixel(cx + y, cy + x, 1);
            grid.setPixel(cx - y, cy + x, 1);
            grid.setPixel(cx + y, cy - x, 1);
            grid.setPixel(cx - y, cy - x, 1);

            if (d < 0) {
                d += 4 * x + 6;
            } else {
                d += 4 * (x - y) + 10;
                y--;
            }
            x++;
        }
    }

    static wuLine(x0, y0, x1, y1, grid) {
        if (x0 === x1 && y0 === y1) {
            grid.setPixel(x0, y0, 1);
            return;
        }

        const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
        if (steep) {
            [x0, y0] = [y0, x0];
            [x1, y1] = [y1, x1];
        }
        if (x0 > x1) {
            [x0, x1] = [x1, x0];
            [y0, y1] = [y1, y0];
        }

        const dx = x1 - x0;
        const dy = y1 - y0;
        for (let x = x0; x <= x1; x++) {
            const y = y0 + dy * (x - x0) / dx;
            const lower = Math.floor(y);
            const fraction = y - lower;
            const coverage = (x === x0 || x === x1) ? 0.5 : 1;
            const a = (1 - fraction) * coverage;
            const b = fraction * coverage;
            if (steep) {
                grid.setPixel(lower, x, a);
                grid.setPixel(lower + 1, x, b);
            } else {
                grid.setPixel(x, lower, a);
                grid.setPixel(x, lower + 1, b);
            }
        }
    }
}
