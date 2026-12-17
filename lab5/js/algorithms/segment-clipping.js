function outcode(p, w) {
    let c = 0;

    if (p.x < w.xmin - EPS) {
        c |= 1;
    } else if (p.x > w.xmax + EPS) {
        c |= 2;
    }

    if (p.y < w.ymin - EPS) {
        c |= 4;
    } else if (p.y > w.ymax + EPS) {
        c |= 8;
    }

    return c;
}

function aabbMask(seg, w) {
    const minX = Math.min(seg.a.x, seg.b.x);
    const maxX = Math.max(seg.a.x, seg.b.x);
    const minY = Math.min(seg.a.y, seg.b.y);
    const maxY = Math.max(seg.a.y, seg.b.y);

    let mask = 0;

    if (maxX < w.xmin - EPS) {
        mask |= 1;
    }

    if (minX > w.xmax + EPS) {
        mask |= 2;
    }

    if (maxY < w.ymin - EPS) {
        mask |= 4;
    }

    if (minY > w.ymax + EPS) {
        mask |= 8;
    }

    return mask;
}

function cohenSutherland(a0, b0, w) {
    let a = { ...a0 };
    let b = { ...b0 };

    let ca = outcode(a, w);
    let cb = outcode(b, w);

    let mul = 0;
    let div = 0;
    let iterations = 0;

    const A = a0.y - b0.y;
    const B = b0.x - a0.x;
    const C = a0.x * b0.y - b0.x * a0.y;

    mul += 2;

    while (true) {
        if (!(ca | cb)) {
            return {
                accepted: true,
                a,
                b,
                ops: { mul, div }
            };
        }

        if (ca & cb) {
            return {
                accepted: false,
                ops: { mul, div }
            };
        }

        if (++iterations > 16) {
            return {
                accepted: false,
                ops: { mul, div }
            };
        }

        const co = ca || cb;

        let x = 0;
        let y = 0;

        if (co & 8) {
            if (Math.abs(A) < EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            mul++;
            div++;

            x = -(B * w.ymax + C) / A;
            y = w.ymax;

        } else if (co & 4) {
            if (Math.abs(A) < EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            mul++;
            div++;

            x = -(B * w.ymin + C) / A;
            y = w.ymin;

        } else if (co & 2) {
            if (Math.abs(B) < EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            mul++;
            div++;

            y = -(A * w.xmax + C) / B;
            x = w.xmax;

        } else {
            if (Math.abs(B) < EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            mul++;
            div++;

            y = -(A * w.xmin + C) / B;
            x = w.xmin;
        }

        if (co === ca) {
            a = { x, y };
            ca = outcode(a, w);
        } else {
            b = { x, y };
            cb = outcode(b, w);
        }
    }
}

function liangBarsky(a, b, w) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const p = [-dx, dx, -dy, dy];

    const q = [
        a.x - w.xmin,
        w.xmax - a.x,
        a.y - w.ymin,
        w.ymax - a.y
    ];

    let t0 = 0;
    let t1 = 1;

    let mul = 0;
    let div = 0;

    for (let i = 0; i < 4; i++) {
        if (Math.abs(p[i]) < EPS) {
            if (q[i] < -EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            continue;
        }

        div++;

        const r = q[i] / p[i];

        if (p[i] < 0) {
            if (r > t1 + EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            if (r > t0) {
                t0 = r;
            }

        } else {
            if (r < t0 - EPS) {
                return {
                    accepted: false,
                    ops: { mul, div }
                };
            }

            if (r < t1) {
                t1 = r;
            }
        }
    }

    mul += 4;

    return {
        accepted: true,

        a: {
            x: a.x + t0 * dx,
            y: a.y + t0 * dy
        },

        b: {
            x: a.x + t1 * dx,
            y: a.y + t1 * dy
        },

        ops: { mul, div }
    };
}