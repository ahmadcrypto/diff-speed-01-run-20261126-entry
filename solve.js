// diff-speed entry: a faster drop-in for makefun-diff 1.0.0.
// Same exact rule (Myers greedy search, deletion preferred on ties, prefix/suffix
// trim, same patch format), implemented with a trace Myers over interned line ids:
// the forward search stores one Int32Array of x-positions per edit depth d and the
// path is rebuilt by walking the trace backwards. No dependencies, no network.
const KEEP = 0, DELETE = 1, INSERT = 2;

function tokenize(text) {
  const parts = text.split('\n');
  const lines = [];
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines.push(parts[i] + '\n');
  if (parts[last] !== '') lines.push(parts[last]);
  return lines;
}

// Intern the lines of a and b (one shared map, so equal lines share one id).
// Returns [ia, ib] Int32Arrays; id equality is exactly line equality.
function intern(a, b) {
  const map = new Map();
  let next = 0;
  const ia = new Int32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const s = a[i];
    let id = map.get(s);
    if (id === undefined) { id = next++; map.set(s, id); }
    ia[i] = id;
  }
  const ib = new Int32Array(b.length);
  for (let j = 0; j < b.length; j++) {
    const s = b[j];
    let id = map.get(s);
    if (id === undefined) { id = next++; map.set(s, id); }
    ib[j] = id;
  }
  return [ia, ib];
}

// Edit runs of id-array a into id-array b. Exact makefun-diff tie-break:
// deletion preferred when both candidates reach the same point.
function editRuns(a, b) {
  const N = a.length, M = b.length;
  if (N === 0) return M === 0 ? [] : [[INSERT, M]];
  if (M === 0) return [[DELETE, N]];
  const trace = [];
  let v0 = new Int32Array(1);
  let x = 0;
  while (x < N && x < M && a[x] === b[x]) x++;
  v0[0] = x;
  trace.push(v0);
  if (x >= N && x >= M) return [[KEEP, x]];
  let D = -1, kEnd = 0;
  const maxD = N + M;
  outer:
  for (let d = 1; d <= maxD; d++) {
    const vd = new Int32Array(2 * d + 1);
    const vp = trace[d - 1];
    const lo = d - 1;
    // k = -d: only the insertion candidate (diagonal k+1 = -(d-1)) exists.
    {
      const k = -d;
      const rightPrev = vp[0];
      if (rightPrev >= 0 && rightPrev - k <= M) {
        let nx = rightPrev;
        let ny = nx - k;
        while (nx < N && ny < M && a[nx] === b[ny]) { nx++; ny++; }
        vd[0] = nx;
        if (nx >= N && ny >= M) { D = d; kEnd = k; break outer; }
      } else vd[0] = -1;
    }
    // Middle diagonals: both predecessor indices are in range.
    for (let k = -d + 2; k <= d - 2; k += 2) {
      const downPrev = vp[k - 1 + lo];
      const rightPrev = vp[k + 1 + lo];
      const canDel = downPrev >= 0 && downPrev < N;
      const canIns = rightPrev >= 0 && rightPrev - k <= M;
      if (!canDel && !canIns) { vd[k + d] = -1; continue; }
      const delX = canDel ? downPrev + 1 : -1;
      const insX = canIns ? rightPrev : -1;
      let nx = delX >= insX ? delX : insX;
      let ny = nx - k;
      while (nx < N && ny < M && a[nx] === b[ny]) { nx++; ny++; }
      vd[k + d] = nx;
      if (nx >= N && ny >= M) { D = d; kEnd = k; break outer; }
    }
    // k = d: only the deletion candidate (diagonal k-1 = d-1) exists.
    {
      const k = d;
      const downPrev = vp[2 * lo];
      if (downPrev >= 0 && downPrev < N) {
        let nx = downPrev + 1;
        let ny = nx - k;
        while (nx < N && ny < M && a[nx] === b[ny]) { nx++; ny++; }
        vd[2 * d] = nx;
        if (nx >= N && ny >= M) { D = d; kEnd = k; break outer; }
      } else vd[2 * d] = -1;
    }
    trace.push(vd);
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  const segs = [];
  let cx = N, cy = M, ck = kEnd;
  for (let d = D; d >= 1; d--) {
    const vp = trace[d - 1];
    const lo = d - 1;
    const km1 = ck - 1, kp1 = ck + 1;
    const downPrev = (km1 >= -lo && km1 <= lo) ? vp[km1 + lo] : -1;
    const rightPrev = (kp1 >= -lo && kp1 <= lo) ? vp[kp1 + lo] : -1;
    const canDel = downPrev >= 0 && downPrev < N;
    const canIns = rightPrev >= 0 && rightPrev - ck <= M;
    const delX = canDel ? downPrev + 1 : -1;
    const insX = canIns ? rightPrev : -1;
    let move, px, pk;
    if (delX >= insX) { move = DELETE; px = downPrev; pk = km1; }
    else { move = INSERT; px = rightPrev; pk = kp1; }
    const py = px - pk;
    const moveX = move === DELETE ? px + 1 : px;
    const snake = cx - moveX;
    if (snake > 0) segs.push([KEEP, snake]);
    segs.push([move, 1]);
    cx = px; cy = py; ck = pk;
  }
  if (cx > 0) segs.push([KEEP, cx]);
  segs.reverse();
  const runs = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const last = runs[runs.length - 1];
    if (last && last[0] === s[0]) last[1] += s[1];
    else runs.push([s[0], s[1]]);
  }
  return runs;
}

const CONTEXT = 3;
const FORMAT = 'makefun-diff/1';

function written(op, line) {
  return line.endsWith('\n') ? op + line : op + line + '\n%\n';
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;
  const [ia, ib] = intern(a, b);
  let prefix = 0;
  while (prefix < n && prefix < m && ia[prefix] === ib[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && ia[n - 1 - suffix] === ib[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push([KEEP, prefix]);
  const mid = editRuns(
    ia.subarray(prefix, n - suffix),
    ib.subarray(prefix, m - suffix),
  );
  for (let i = 0; i < mid.length; i++) runs.push(mid[i]);
  if (suffix > 0) runs.push([KEEP, suffix]);

  const changes = [];
  let o = 0, p = 0, deleted = 0, inserted = 0;
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    if (r[0] === KEEP) { o += r[1]; p += r[1]; continue; }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r[0] === DELETE) { c.dels += r[1]; o += r[1]; deleted += r[1]; }
    else { c.ins += r[1]; p += r[1]; inserted += r[1]; }
  }

  const hunks = [];
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const h = hunks[hunks.length - 1];
    const prev = h ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (let hi = 0; hi < hunks.length; hi++) {
    const h = hunks[hi];
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let ci = 0; ci < h.length; ci++) {
      const c = h[ci];
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let j = 0; j < c.dels; j++) out.push(written('-', a[c.o + j]));
      for (let j = 0; j < c.ins; j++) out.push(written('+', b[c.p + j]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}
