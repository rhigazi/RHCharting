/* Readable contributor build; production uses direct.mjs. */
import {
  DRAWING_COLORS,
  channelPoints,
  drawingBefore,
  isPosition,
  positionSize,
  rayEndpoint
} from "./direct-dev-chunk-4JUGLQQW.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/drawing-catalog.mjs
var TOOLS33 = { "希夫叉": 3, "改良希夫叉": 3, "内叉": 3, "叉形扇": 3, "斐波速度扇": 2, "斐波速度弧": 2, "斐波圆": 2, "趋势斐波时间": 3, "斐波通道": 3, "斐波楔形": 3, "江恩正方": 2, "圆形": 2, "旋转矩形": 3, "圆弧": 3, "荧光笔": 0, "Cypher形态": 5, "预测轨迹": 3, "价格投射": 3 };
var TOOLS34 = { "斐波螺旋": 2, "K线复制": 3, "固定比例江恩方": 2, "锚定VWAP": 1, "艾略特三角浪": 6, "艾略特组合浪": 4, "注释框": 2, "不相交通道": 4, "平顶底通道": 3, "回归置信通道": 2, "价格范围": 2 };
var TOOLS45 = { "固定范围成交量分布": 2, "锚定成交量分布": 1, "时间周期弧": 2, "艾略特三组合浪": 6, "双向箭头": 2, "矩形整理": 4, "区间最大回撤": 2, "区间分位带": 2 };
var expandedTools = { ...TOOLS33, ...TOOLS34, ...TOOLS45, "江恩扇": 2, "江恩箱": 2, "艾略特推动浪": 6, "艾略特调整浪": 4, "XABCD谐波": 5, "ABCD形态": 4, "三驱动": 7, "头肩形态": 7, "三角整理": 6, "周期线": 2, "正弦线": 2, "回归趋势": 2, "价格便签": 1, "旗标": 1, "向上箭头": 1, "向下箭头": 1, "向左箭头": 1, "向右箭头": 1, "勾号": 1, "叉号": 1, "星标": 1, "路径": 0, "折线": 0, "曲线": 3, "双曲线": 4 };
function expandedPoints(row) {
  const n = expandedTools[row[0]];
  return n === void 0 ? null : n === 1 ? [row[1]] : [row[1], row[2], ...Array.isArray(row[3]) ? row[3] : []];
}
__name(expandedPoints, "expandedPoints");

// src/drawings.mjs
var extraHit;
function registerDrawingHit(fn) {
  extraHit = fn;
}
__name(registerDrawingHit, "registerDrawingHit");
var longtailKinds = "水平射线 交叉线 信息线 趋势角 安德鲁斯叉 斐波扩展 斐波时间 椭圆 三角形 画笔 气泡标注 价格标签 日期范围 日期价格范围".split(" ");
var singleAnchor = /* @__PURE__ */ new Set(["水平线", "垂直线", "文字", "箭头标记", "水平射线", "交叉线"]);
var kinds = /* @__PURE__ */ new Set([...Object.keys(expandedTools), ...longtailKinds, ...singleAnchor, "趋势线", "射线", "多头仓位", "空头仓位", "箭头", "测量", "矩形", "斐波那契", "平行通道", "延长线"]);
var fibLevels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
function validShape(row) {
  const point = /* @__PURE__ */ __name((p) => Array.isArray(p) && Number.isSafeInteger(p[0]) && Number.isFinite(p[1]), "point");
  return Array.isArray(row) && kinds.has(row[0]) && point(row[1]) && point(row[2]) && (!(row[0] in expandedTools) || (expandedTools[row[0]] === 1 ? typeof row[3] === "string" && row[3].length <= 160 : Array.isArray(row[3]) && expandedPoints(row).every(point) && (expandedTools[row[0]] ? expandedPoints(row).length === expandedTools[row[0]] : expandedPoints(row).length >= 2 && expandedPoints(row).length <= 512))) && (!["安德鲁斯叉", "斐波扩展", "三角形"].includes(row[0]) || point(row[3])) && (row[0] !== "画笔" || Array.isArray(row[3]) && row[3].length >= 2 && row[3].every(point)) && (row[0] !== "气泡标注" || typeof row[3] === "string" && row[3].length <= 160) && (row[0] !== "文字" || typeof row[3] === "string" && row[3].length <= 160) && (!row[4] || (!row[4].pattern || Array.isArray(row[4].pattern) && row[4].pattern.length <= 200 && row[4].pattern.every((p, i, a) => Array.isArray(p) && p.length === 6 && p.every(Number.isFinite) && Number.isSafeInteger(p[0]) && p[0] >= 0 && (!i || p[0] > a[i - 1][0]) && p[2] >= Math.max(p[1], p[4]) && p[3] <= Math.min(p[1], p[4]) && p[5] >= 0)) && (row[4].text === void 0 || typeof row[4].text === "string" && row[4].text.length <= 160) && (row[4].ratio === void 0 || Number.isFinite(row[4].ratio) && row[4].ratio > 0) && DRAWING_COLORS.includes(row[4].color) && ["solid", "dashed"].includes(row[4].style) && (row[4].width === void 0 || [1, 2, 3, 4].includes(row[4].width)) && (row[4].locked === void 0 || typeof row[4].locked === "boolean") && (row[4].hidden === void 0 || typeof row[4].hidden === "boolean") && (row[4].levels === void 0 || Array.isArray(row[4].levels) && row[4].levels.length > 0 && row[4].levels.length <= 20 && row[4].levels.every(Number.isFinite))) && (row[0] !== "平行通道" || point(row[3]) && (row[1][0] !== row[2][0] || row[1][1] !== row[2][1])) && (!isPosition(row[0]) || !!positionSize(row[0] === "多头仓位" ? "long" : "short", row[1][1], row[3]?.tp, row[3]?.sl, row[3]?.account, row[3]?.risk));
}
__name(validShape, "validShape");
var normalizeShape = /* @__PURE__ */ __name((row) => JSON.parse(JSON.stringify(row, (_key, value) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value)), "normalizeShape");
function createDrawingBook(storage = globalThis.localStorage) {
  let scope, persist = false, version2 = false, rows = [], past = [], future = [];
  const listeners = /* @__PURE__ */ new Set();
  function save() {
    for (const fn of listeners) fn();
    if (!persist) return;
    try {
      if (rows.length || version2) storage.setItem(scope, JSON.stringify(version2 ? { version: 3, drawings: rows } : rows));
      else storage.removeItem(scope);
    } catch {
    }
  }
  __name(save, "save");
  function apply(index, before, after) {
    rows.splice(index, before ? 1 : 0, ...after ? [after] : []);
    save();
  }
  __name(apply, "apply");
  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get rows() {
      return rows;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    open(identity, durable) {
      const nextVersion = identity[0] === "symbol";
      const key = "lumen.drawings.v" + (nextVersion ? 3 : 1) + "." + JSON.stringify(nextVersion ? identity.slice(0, 2) : identity);
      if (key === scope) return;
      rows = [];
      past = [];
      future = [];
      scope = key;
      persist = durable;
      version2 = nextVersion;
      if (durable) try {
        const data = JSON.parse(storage.getItem(key));
        if (version2 ? data?.version === 3 : Array.isArray(data)) rows = (version2 ? data.drawings : data).filter(validShape).map(normalizeShape);
        else if (version2 && data === null) {
          const old = JSON.parse(storage.getItem("lumen.drawings.v2." + JSON.stringify(identity.slice(0, 2))));
          if (old?.version === 2 && Array.isArray(old.drawings)) {
            rows = old.drawings.filter(validShape).map(normalizeShape);
            save();
            return;
          }
          const migrated = [];
          for (let i = 0; i < storage.length; i++) {
            const oldKey = storage.key(i);
            if (!oldKey?.startsWith("lumen.drawings.v1.")) continue;
            try {
              const oldIdentity = JSON.parse(oldKey.slice("lumen.drawings.v1.".length));
              if (oldIdentity[0] !== "embed" || !oldIdentity.slice(1, 3).some((name) => identity.slice(1, 3).includes(name))) continue;
              const old2 = JSON.parse(storage.getItem(oldKey));
              if (Array.isArray(old2)) migrated.push(...old2.filter(validShape));
            } catch {
            }
          }
          rows = [...new Map(migrated.map((row) => [JSON.stringify(row), row])).values()];
          save();
        }
      } catch {
      }
    },
    replace(next) {
      if (!Array.isArray(next) || !next.every(validShape)) throw TypeError("Invalid drawings: expected validated time/price shapes");
      rows = next.map(normalizeShape);
      past = [];
      future = [];
      save();
      return true;
    },
    edit(index, after) {
      const before = rows[index];
      if (after && !validShape(after)) return false;
      if (!before && !after) return false;
      const stored = after ? normalizeShape(after) : after;
      apply(index, before, stored);
      past.push({ index, before, after: stored });
      future = [];
      return true;
    },
    reorder(from, to) {
      if (from < 0 || to < 0 || from >= rows.length || to >= rows.length || from === to) return false;
      const before = rows.slice();
      const row = rows.splice(from, 1)[0];
      rows.splice(to, 0, row);
      past.push({ all: before, next: rows.slice() });
      future = [];
      save();
      return true;
    },
    undo() {
      const op = past.pop();
      if (!op) return;
      if (op.all) {
        rows = op.all.slice();
        save();
      } else apply(op.index, op.after, op.before);
      future.push(op);
    },
    redo() {
      const op = future.pop();
      if (!op) return;
      if (op.all) {
        rows = op.next.slice();
        save();
      } else apply(op.index, op.before, op.after);
      past.push(op);
    }
  };
}
__name(createDrawingBook, "createDrawingBook");
function findDrawing(rows, cursor, view, tolerance) {
  const { x, y, width, top, bottom, textWidth } = view;
  const { x: px, y: py } = cursor;
  if (px < 0 || px > width || py < top || py > bottom) return null;
  function near(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy) <= tolerance;
  }
  __name(near, "near");
  for (let index = rows.length - 1; index >= 0; index--) {
    const [kind, a, b, label] = rows[index];
    if (rows[index][4]?.hidden || !drawingBefore(rows[index], view.until)) continue;
    const ax = x(a[0]), ay = y(a[1]), bx = x(b[0]), by = y(b[1]);
    let handle = 0, hit;
    if (kind in expandedTools) {
      const points = expandedPoints(rows[index]);
      const anchor = points.findIndex((p) => near(x(p[0]), y(p[1]), x(p[0]), y(p[1])));
      if (anchor >= 0) return { index, handle: anchor + 1 };
      if (extraHit?.(rows[index], cursor, view, tolerance)) return { index, handle: 0 };
      continue;
    }
    if (isPosition(kind)) {
      const p = label, levels = [[ax, ay, 1], [bx, ay, 2], [ax, y(p.tp), 3], [ax, y(p.sl), 4]];
      const handle2 = levels.find(([x2, y2]) => Math.hypot(px - x2, py - y2) <= tolerance);
      if (handle2) return { index, handle: handle2[2] };
      if (px >= Math.min(ax, bx) - tolerance && px <= Math.max(ax, bx) + tolerance && py >= Math.min(y(p.tp), y(p.sl)) - tolerance && py <= Math.max(y(p.tp), y(p.sl)) + tolerance) return { index, handle: 0 };
      continue;
    }
    if (["平行通道", "安德鲁斯叉", "斐波扩展", "三角形"].includes(kind) && near(x(label[0]), y(label[1]), x(label[0]), y(label[1]))) return { index, handle: 3 };
    if (!singleAnchor.has(kind)) {
      if (near(ax, ay, ax, ay)) handle = 1;
      else if (near(bx, by, bx, by)) handle = 2;
    }
    if (handle) return { index, handle };
    if (longtailKinds.includes(kind)) hit = extraHit?.(rows[index], cursor, view, tolerance);
    else if (kind === "箭头标记") hit = near(ax, ay - 10, ax, ay + 10);
    else if (kind === "水平线") hit = Math.abs(py - ay) <= tolerance;
    else if (kind === "垂直线") hit = Math.abs(px - ax) <= tolerance;
    else if (kind === "文字") hit = px >= ax - tolerance && px <= ax + textWidth(label) + tolerance && py >= ay - 15 - tolerance && py <= ay + tolerance;
    else if (kind === "矩形") hit = near(ax, ay, bx, ay) || near(bx, ay, bx, by) || near(bx, by, ax, by) || near(ax, by, ax, ay);
    else if (kind === "斐波那契") hit = (rows[index][4]?.levels || fibLevels).some((f) => {
      const yy = y(a[1] + f * (b[1] - a[1]));
      return near(ax, yy, bx, yy);
    });
    else if (kind === "平行通道") {
      const points = channelPoints(rows[index], view);
      hit = points.some((p, i) => near(p.x, p.y, points[(i + 1) % 4].x, points[(i + 1) % 4].y));
    } else if (kind === "延长线") {
      const p = rayEndpoint(ax, ay, bx, by, view), q = rayEndpoint(bx, by, ax, ay, view);
      hit = near(...p, ...q);
    } else if (kind === "射线") {
      const [edge, yy] = rayEndpoint(ax, ay, bx, by, view);
      hit = near(ax, ay, edge, yy);
    } else hit = near(ax, ay, bx, by);
    if (hit) return { index, handle: 0 };
  }
  return null;
}
__name(findDrawing, "findDrawing");

export {
  expandedTools,
  expandedPoints,
  registerDrawingHit,
  longtailKinds,
  fibLevels,
  validShape,
  createDrawingBook,
  findDrawing
};
