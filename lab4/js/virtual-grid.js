class VirtualGrid {
    constructor(limit) {
        this.limit = limit;
        const size = 2 * limit + 1;
        this.cells = Array.from({ length: size }, () => new Float32Array(size));
    }

    clear() {
        for (const row of this.cells) row.fill(0);
    }

    setPixel(x, y, intensity) {
        if (intensity <= 0 || Math.abs(x) > this.limit || Math.abs(y) > this.limit) return;

        const row = this.cells[this.limit - y];
        const col = this.limit + x;
        row[col] = Math.max(row[col], intensity);
    }

    getPixel(x, y) {
        return this.cells[this.limit - y]?.[this.limit + x] ?? 0;
    }
}
