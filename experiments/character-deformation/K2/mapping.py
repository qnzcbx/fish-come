"""用有向半边传播 Head→Body 的一一映射，验证所有四边面和表情基。"""

from lab import *
from scipy.spatial import cKDTree
from collections import deque


def graph(q):
    return {
        (int(a), int(b)): int(c)
        for a, b, c in zip(q.flatten(), np.roll(q, -1, 1).flatten(), np.roll(q, -2, 1).flatten())
    }


def correspond(g, h):
    i = g.vertex_group_indices("head")
    body = g.quads[np.all(np.isin(g.quads, i), 1)]
    a, b = graph(h.quads), graph(body)
    hv = h.template_vertex_positions
    bv = g.template_vertex_positions
    offset = bv[g.vertex_group_indices("nose_region")].mean(0) - hv[
        h.vertex_group_indices("nose_region")
    ].mean(0)
    dist, ids = cKDTree(bv[i]).query(hv + offset)
    m = np.full(len(hv), -1, np.int32)
    seen = set()
    seeds = []
    for u, w in sorted(a, key=lambda k: dist[k[0]] + dist[k[1]]):
        if m[u] >= 0:
            continue
        p, q = map(int, i[ids[[u, w]]])
        assert (p, q) in b
        queue = deque([(u, w, p, q)])
        seeds.append([u, w, p, q])
        while queue:
            x, y, j, k = queue.popleft()
            if (x, y) in seen:
                continue
            seen.add((x, y))
            assert m[x] in (-1, j) and m[y] in (-1, k)
            m[x] = j
            m[y] = k
            if (y, x) in a:
                queue.append((y, x, k, j))
            z = a[x, y]
            l = b[j, k]
            queue.append((y, z, k, l))
    assert np.array_equal(np.sort(m), i)
    err = max(
        float(np.max(np.abs(g.expression_basis[e, m] - h.expression_basis[e])))
        for e in range(g.expression_dim)
    )
    from collections import Counter

    assert Counter(tuple(sorted(x)) for x in m[h.quads]) == Counter(tuple(sorted(x)) for x in body)
    save(
        "checks/correspondence.json",
        dict(
            seeds=seeds,
            matched_quads=len(body),
            ordered_equal=int((m == i).sum()),
            total=len(m),
            expression_max_error=err,
            mean_offset_m=offset,
            raw_error_mm=np.linalg.norm(bv[i] - hv - offset, axis=1).mean() * 1000,
        ),
    )
    np.save("data/head-to-body.npy", m)
    print(Path("checks/correspondence.json").read_text())


if __name__ == "__main__":
    correspond(model(), model("head"))
