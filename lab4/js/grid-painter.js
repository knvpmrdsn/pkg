class GridPainter {
    constructor(board) {
        this.board = board;
        this.scale = 24;
        this.ox = 0;
        this.oy = 0;
    }

    toScreen(x, y) {
        return { left: this.ox + x * this.scale, top: this.oy - y * this.scale };
    }

    toGrid(left, top) {
        return {
            x: Math.round((left - this.ox) / this.scale),
            y: Math.round((this.oy - top) / this.scale)
        };
    }

    get maxScale() {
        return Math.max(80, Math.min(this.board.clientWidth, this.board.clientHeight) - 40);
    }

    fit({ x0, y0, x1, y1, r }, circle) {
        const w = this.board.clientWidth;
        const h = this.board.clientHeight;
        if (!w || !h) return;

        const cols = circle ? 2 * r + 1 : Math.abs(x1 - x0) + 1;
        const rows = circle ? 2 * r + 1 : Math.abs(y1 - y0) + 1;
        const verticalPadding = circle && r > 0 ? 20 : 44;
        const size = Math.min((w - 48) / cols, (h - 2 * verticalPadding) / rows);
        this.scale = size >= 12 ? Math.floor(size) : Math.floor(size * 100) / 100;
        this.scale = Math.max(0.5, this.scale);

        const cx = circle ? x0 : (x0 + x1) / 2;
        const cy = circle ? y0 : (y0 + y1) / 2;
        this.ox = Math.round(w / 2 - cx * this.scale);
        this.oy = Math.round(h / 2 + cy * this.scale);
    }

    zoom(direction, left, top) {
        const old = this.scale;
        const next = direction > 0 ? old * 1.16 : old / 1.16;
        const rounded = next < 12 ? Math.round(next * 100) / 100 : Math.round(next);
        this.scale = Math.min(this.maxScale, Math.max(0.5, rounded));
        this.ox = Math.round(left + (this.ox - left) * this.scale / old);
        this.oy = Math.round(top + (this.oy - top) * this.scale / old);
    }

    draw(grid, points) {
        const w = this.board.clientWidth;
        const h = this.board.clientHeight;
        const s = this.scale;
        const fragment = document.createDocumentFragment();

        function add(className, left, top, text = '') {
            const item = document.createElement('span');
            item.className = className;
            item.style.left = left + 'px';
            item.style.top = top + 'px';
            item.textContent = text;
            fragment.append(item);
            return item;
        }

        const bg = this.board.style;
        bg.backgroundImage = s < 6 ? 'none' :
            'linear-gradient(to right, var(--line) 1px, transparent 1px),' +
            'linear-gradient(to bottom, var(--line) 1px, transparent 1px)';
        bg.backgroundSize = s + 'px ' + s + 'px';
        bg.backgroundPosition = Math.floor(this.ox - s / 2) + 'px ' + Math.floor(this.oy - s / 2) + 'px';

        add('axis-x', 0, this.oy);
        add('axis-y', this.ox, 13);
        add('axis-name', w - 24, this.oy - 27, 'X');
        add('axis-name', this.ox + 10, 8, 'Y');

        const first = this.toGrid(0, 0);
        const last = this.toGrid(w, h);
        const interval = [1, 2, 5, 10, 20, 50, 100].find(n => n * s >= 44);
        const textY = Math.max(13, Math.min(h - 12, this.oy + 16));
        const textX = Math.max(17, Math.min(w - 18, this.ox - 18));

        for (let x = first.x; x <= last.x; x++) {
            const { left } = this.toScreen(x, 0);
            if (x !== 0 && x % interval === 0 && left > 16 && left < w - 17) {
                add('tick', left, textY, x);
            }
        }
        for (let y = last.y; y <= first.y; y++) {
            const { top } = this.toScreen(0, y);
            if (y !== 0 && y % interval === 0 && top > 12 && top < h - 12) {
                add('tick', textX, top, y);
            }
        }
        add('tick', this.ox - 13, this.oy + 15, '0');

        const size = s >= 6 ? s - 1 : Math.max(1, s);
        for (let y = Math.max(last.y, -grid.limit); y <= Math.min(first.y, grid.limit); y++) {
            for (let x = Math.max(first.x, -grid.limit); x <= Math.min(last.x, grid.limit); x++) {
                const alpha = grid.getPixel(x, y);
                if (alpha === 0) continue;
                const { left, top } = this.toScreen(x, y);
                const cell = add('pixel', Math.floor(left - size / 2 + 0.5), Math.floor(top - size / 2 + 0.5));
                cell.style.width = cell.style.height = size + 'px';
                cell.style.opacity = alpha;
            }
        }

        for (const point of points) {
            const { left, top } = this.toScreen(point.x, point.y);
            if (left < 0 || left >= w || top < 0 || top >= h) continue;
            const offset = Math.max(15, s / 2 + 6);
            const above = top > h - 48 - offset || (point.above && top > 37 + offset);
            const label = add('point-label', Math.max(62, Math.min(w - 62, left)),
                above ? top - offset : top + offset);
            label.style.transform = above ? 'translate(-50%, -100%)' : 'translateX(-50%)';
            const vertical = points.length === 2 && points[0].x === points[1].x;
            if (vertical && (left + offset + 120 <= w || left - offset >= 120)) {
                const right = left + offset;
                label.style.left = (right + 120 <= w ? right : left - offset - 120) + 'px';
                label.style.top = Math.max(18, Math.min(h - 18, top)) + 'px';
                label.style.transform = 'translateY(-50%)';
            }
            if (point.name === 'R') {
                const right = left + offset + 5;
                label.style.left = (right + 68 < w ? right : left - offset - 68) + 'px';
                label.style.transform = 'translateY(-50%)';
                label.style.top = Math.max(19, top - 26) + 'px';
            }
            if (point.name === 'C' && points.length > 1 && points[1].x - point.x < 2) {
                label.style.display = 'none';
            }
            const name = document.createElement('b');
            name.textContent = point.name;
            label.append(name, point.text);
            const handle = add('handle', left, top);
            handle.dataset.handle = point.name;
        }
        this.board.replaceChildren(fragment);
    }
}
