/* Readable contributor build; production uses direct.mjs. */
import {
  buildIndicatorIndex,
  categories,
  filterIndicatorIndex,
  pickerPreferences
} from "./direct-dev-chunk-3JC5N6LP.mjs";
import {
  css,
  installWidgetStyles
} from "./direct-dev-chunk-F5B7P5XL.mjs";
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/indicator-picker-style.mjs
var indicatorPickerCSS = `
#public-indicators .indicator-modal{box-sizing:border-box;margin:auto;width:min(760px,94vw);height:min(88dvh,800px);max-height:88dvh;padding:16px;overflow:hidden;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:var(--type-legend)/1.5 var(--sans);box-shadow:0 12px 40px #0008}
#public-indicators .indicator-modal[open]{display:flex;flex-direction:column}
.indicator-modal::backdrop{background:#0009}
#public-indicators .indicator-fixed{flex:none;min-width:0;background:var(--panel)}
#public-indicators .indicator-modal header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 10px;padding:0}
#public-indicators .indicator-modal header strong{font-size:var(--type-title)}
#public-indicators .indicator-modal button{box-sizing:border-box;position:static;width:auto;height:auto;min-height:30px;max-width:100%;margin:0;padding:6px 9px;border:0;border-radius:4px;background:transparent;color:var(--muted);font:inherit;line-height:1.5;white-space:normal;cursor:pointer}
#public-indicators .indicator-modal button:hover,#public-indicators .indicator-modal button[aria-selected=true],#public-indicators .indicator-modal button[aria-pressed=true]{background:var(--raised);color:var(--ink)}
#public-indicators .indicator-modal :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
#public-indicators .indicator-modal input,#public-indicators .indicator-modal select{box-sizing:border-box;min-width:0;max-width:100%;height:auto;color:var(--ink);background:var(--raised);border:1px solid var(--line-strong,#ffffff57);padding:8px;border-radius:4px;font:inherit;line-height:1.5}
#public-indicators .indicator-modal input[type=search]{display:block;width:100%;margin:10px 0}
#public-indicators .indicator-tabs,#public-indicators .indicator-categories{display:flex;flex-wrap:wrap;gap:4px}
#public-indicators .indicator-categories{padding-bottom:10px}
#public-indicators .indicator-categories button{font-size:11px;min-height:28px;padding:4px 7px}
#public-indicators .indicator-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;padding:0 3px 4px 0}
#public-indicators .indicator-catalog{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:auto;align-content:start;align-items:stretch;gap:8px;max-height:none;overflow:visible}
#public-indicators .indicator-catalog [data-add-indicator]{display:grid;grid-template-rows:auto auto auto;align-content:start;justify-items:start;gap:5px;width:100%;height:auto;min-height:88px;padding:10px;text-align:left;border:0}
#public-indicators .indicator-modal .indicator-name{display:block;color:var(--ink);font-size:12px}
#public-indicators .indicator-modal small{position:static;display:block;min-width:0;color:var(--muted);font-size:11px;line-height:1.5}
#public-indicators .indicator-catalog [data-add-indicator]>*{max-width:100%;white-space:normal;overflow-wrap:anywhere}
#public-indicators .indicator-category-title{position:static;grid-column:1/-1;height:auto;min-height:0;margin:10px 0 0;padding:0;color:var(--muted);font:500 11px/1.5 var(--sans)}
#public-indicators .indicator-active{position:static;display:block;margin-top:16px;padding-top:12px;border-top:1px solid var(--line)}
#public-indicators .indicator-active>h3{margin:0 0 8px;font:500 13px/1.5 var(--sans);color:var(--ink)}
#public-indicators .indicator-instances{display:grid;gap:8px;max-height:none;overflow:visible;margin:0}
#public-indicators .indicator-instance{display:block;position:static;margin:0;padding:0;border-top:0}
#public-indicators .indicator-modal details>summary{display:list-item;position:static;height:auto;min-height:32px;padding:6px 8px;list-style:disclosure-closed inside;background:transparent;color:var(--ink);font:var(--type-legend)/1.5 var(--sans);cursor:pointer}
#public-indicators .indicator-modal details[open]>summary{list-style-type:disclosure-open;background:var(--raised)}
#public-indicators .indicator-modal details>summary:hover{background:var(--raised)}
#public-indicators .indicator-inputs{display:grid;gap:8px;padding:8px;color:var(--muted)}
#public-indicators .indicator-inputs label{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,160px);align-items:center;gap:10px;min-width:0}
#public-indicators .indicator-inputs input,#public-indicators .indicator-inputs select{width:100%;margin:0}
#public-indicators .legacy-study-controls{position:static;display:block;max-height:none;overflow:visible;margin-top:16px;padding-top:10px;border-top:1px solid var(--line)}
#public-indicators .indicator-modal .indicator-error{flex:none;max-height:70px;overflow:auto;margin:4px 0 0;color:var(--down);font:11px/1.5 var(--sans)}
#public-indicators .indicator-error:empty{display:none}
#public-indicators .indicator-empty{color:var(--muted);margin:0}
#public-indicators .indicator-choice{display:grid;grid-template-columns:minmax(0,1fr) 30px;align-items:start;border:1px solid var(--line);border-radius:4px;min-width:0}
#public-indicators .indicator-modal .indicator-star{padding:4px 0;min-width:28px;min-height:30px;width:28px;align-self:start;color:var(--muted)}
#public-indicators .indicator-modal .indicator-star[aria-pressed=true]{color:var(--accent)}
#public-indicators .indicator-views{display:flex;gap:4px;margin-bottom:6px}
#public-indicators .indicator-count{margin:0 0 6px;color:var(--muted);font:11px var(--sans);font-variant-numeric:tabular-nums}
#public-indicators [data-indicator-more]{display:block;margin:10px auto}
#public-indicators [data-indicator-more][hidden]{display:none!important}
@media(max-width:600px){
 #public-indicators .indicator-modal{width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;border-radius:0;margin:0;padding:14px}
 #public-indicators .indicator-catalog{grid-template-columns:minmax(0,1fr)}
 #public-indicators .indicator-modal button{min-height:36px}
 #public-indicators .indicator-inputs label{grid-template-columns:minmax(0,1fr) minmax(0,130px)}
}
`;

// src/indicator-picker.mjs
function mountIndicatorPicker({ root, collection, onAdded, listIndicators, subscribeIndicators, isBuiltinIndicator, loadBuiltinIndicators }) {
  if (true) installWidgetStyles(root.getRootNode(), css);
  const doc = root.ownerDocument, now = /* @__PURE__ */ __name(() => doc.defaultView.performance?.now?.() ?? performance.now(), "now");
  const descriptions = { SMA: "等权平均价格，观察周期趋势", EMA: "近期价格权重更高的移动平均", VWAP: "UTC 每日重置的成交量加权均价", BOLL: "移动均价与标准差构成的波动通道", RSI: "Wilder 平滑的价格相对强弱", MACD: "快慢指数均线差与信号线", VOL: "真实成交量与成交量移动平均", STOCH: "收盘价在近期高低区间中的位置", ATR: "Wilder 平滑的真实波动幅度", OBV: "按涨跌方向累计的成交量" };
  let category = "全部类别", disposed = false, stopAnchor, mode = "all", limit = 24, index = [], dirty = true, prefScope, prefs, lastCatalog = "", revision = 0;
  const storage = /* @__PURE__ */ __name(() => {
    try {
      return doc.defaultView.localStorage;
    } catch {
      return void 0;
    }
  }, "storage");
  function preference() {
    const next = collection.scope || root.getRootNode().host?.parentElement?.id || "chart";
    if (next !== prefScope) {
      prefScope = next;
      prefs = pickerPreferences(storage(), next);
      lastCatalog = "";
    }
    return prefs;
  }
  __name(preference, "preference");
  function anchorAt(key) {
    stopAnchor?.();
    hide();
    const scope = root.getRootNode(), canvas = scope.getElementById("plot");
    if (!canvas) return;
    canvas.focus();
    const finish = /* @__PURE__ */ __name(() => {
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointerup", up, true);
      canvas.removeEventListener("keydown", escape, true);
      stopAnchor = null;
      canvas.style.cursor = "";
    }, "finish");
    const down = /* @__PURE__ */ __name((e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    }, "down");
    const up = /* @__PURE__ */ __name((e) => {
      const v = canvas.lumenView, r = canvas.getBoundingClientRect(), x = e.clientX - r.left, at = Math.floor((x - v.gutter) / v.slotWidth);
      if (at < 0 || at >= v.visibleTimes.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      collection.update(key, { anchor: v.visibleTimes[at] });
      finish();
    }, "up");
    const escape = /* @__PURE__ */ __name((e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      }
    }, "escape");
    stopAnchor = finish;
    canvas.addEventListener("pointerdown", down, true);
    canvas.addEventListener("pointerup", up, true);
    canvas.addEventListener("keydown", escape, true);
    canvas.style.cursor = "crosshair";
  }
  __name(anchorAt, "anchorAt");
  const make = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text }), "make");
  const menu = root.closest(".indicator-menu"), dialog = make("dialog", ""), style = make("style", "");
  dialog.className = "indicator-modal";
  dialog.setAttribute("aria-label", "指标");
  dialog.setAttribute("aria-modal", "true");
  style.textContent = indicatorPickerCSS;
  const heading = make("header", ""), title = make("strong", "指标"), close = make("button", "关闭 ×");
  close.type = "button";
  close.dataset.indicatorClose = "";
  close.setAttribute("aria-label", "关闭指标");
  heading.append(title, close);
  const tabs = make("div", "");
  tabs.className = "indicator-tabs";
  tabs.setAttribute("role", "tablist");
  let activeTab = "builtin";
  const tabButtons = ["内置", "我的脚本"].map((label, i) => {
    const b = make("button", label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.dataset.indicatorTab = i ? "custom" : "builtin";
    b.id = "indicator-tab-" + b.dataset.indicatorTab;
    b.setAttribute("aria-controls", "indicator-panel");
    b.setAttribute("aria-selected", String(!i));
    b.tabIndex = i ? -1 : 0;
    b.onclick = () => {
      activeTab = b.dataset.indicatorTab;
      limit = 24;
      for (const t of tabButtons) {
        t.setAttribute("aria-selected", String(t === b));
        t.tabIndex = t === b ? 0 : -1;
      }
      catalog.setAttribute("aria-labelledby", b.id);
      renderCatalog();
      scroll.scrollTop = 0;
    };
    tabs.append(b);
    return b;
  });
  tabs.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index2 = event.key === "Home" ? 0 : event.key === "End" ? 1 : activeTab === "builtin" ? 1 : 0;
    tabButtons[index2].click();
    tabButtons[index2].focus();
  };
  const show = /* @__PURE__ */ __name(() => {
    if (!dialog.open) {
      delete dialog.dataset.readyCost;
      const started = now();
      limit = 24;
      lastCatalog = "";
      renderCatalog();
      dialog.showModal();
      scroll.scrollTop = 0;
      search.focus();
      dialog.dataset.openCost = String(now() - started);
    }
  }, "show"), hide = /* @__PURE__ */ __name(() => {
    if (dialog.open) dialog.close();
    menu.open = false;
    menu.querySelector("summary")?.focus({ preventScroll: true });
  }, "hide");
  close.onclick = hide;
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    event.stopPropagation();
    hide();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide();
    }
    if (event.key === "Tab") {
      const items = [...dialog.querySelectorAll("button,input,select,summary,[tabindex]")].filter((n) => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length);
      const first = items[0], last = items.at(-1), active2 = dialog.getRootNode().activeElement;
      if (event.shiftKey && active2 === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active2 === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  const onToggle = /* @__PURE__ */ __name(() => {
    if (menu.open) {
      const started = now();
      load().then(() => {
        if (!disposed && dialog.open) dialog.dataset.readyCost = String(now() - started);
      });
      show();
    } else if (dialog.open) dialog.close();
  }, "onToggle");
  menu.addEventListener("toggle", onToggle);
  const scriptOpen = make("button", "打开 Lumen Script 编辑器");
  scriptOpen.type = "button";
  scriptOpen.dataset.scriptOpen = "";
  scriptOpen.hidden = true;
  scriptOpen.onclick = () => {
    dialog.close();
    menu.open = false;
    root.dispatchEvent(new doc.defaultView.CustomEvent("lumen:script-editor", { bubbles: true, composed: true }));
  };
  const search = make("input", "");
  search.type = "search";
  search.placeholder = "搜索指标 · SMA / RSI";
  search.setAttribute("aria-label", "搜索指标");
  search.dataset.indicatorSearch = "";
  const views = make("div", "");
  views.className = "indicator-views";
  views.setAttribute("aria-label", "指标筛选");
  const viewButtons = ["全部指标", "收藏", "最近使用"].map((label, i) => {
    const b = make("button", label);
    b.type = "button";
    b.dataset.indicatorView = ["all", "favorites", "recent"][i];
    b.onclick = () => {
      mode = b.dataset.indicatorView;
      limit = 24;
      renderCatalog();
      scroll.scrollTop = 0;
    };
    views.append(b);
    return b;
  });
  const categories2 = make("div", "");
  categories2.className = "indicator-categories";
  categories2.setAttribute("aria-label", "指标类别");
  const catalog = make("div", ""), instances = make("div", ""), error = make("p", "");
  catalog.className = "indicator-catalog";
  catalog.id = "indicator-panel";
  catalog.setAttribute("role", "tabpanel");
  catalog.setAttribute("aria-labelledby", "indicator-tab-builtin");
  instances.className = "indicator-instances";
  error.className = "indicator-error";
  error.setAttribute("role", "alert");
  const more = make("button", "显示更多指标"), count = make("p", "");
  more.type = "button";
  more.dataset.indicatorMore = "";
  more.setAttribute("aria-label", "显示更多指标");
  count.className = "indicator-count";
  count.setAttribute("role", "status");
  more.onclick = () => {
    limit += 24;
    renderCatalog();
  };
  const fixed = make("div", ""), scroll = make("div", ""), active = make("section", "");
  fixed.className = "indicator-fixed";
  scroll.className = "indicator-scroll";
  active.className = "indicator-active";
  active.setAttribute("aria-label", "已添加指标");
  active.append(make("h3", "已添加指标"), instances);
  fixed.append(heading, tabs, scriptOpen, search, views, categories2, count);
  scroll.append(catalog, more, active);
  dialog.append(fixed, scroll, error);
  root.append(style, dialog);
  const legacy = root.parentElement.querySelector(".legacy-study-controls"), slot = legacy ? doc.createComment("legacy study slot") : null;
  if (legacy) {
    legacy.before(slot);
    scroll.append(legacy);
  }
  function run(action) {
    try {
      action();
      error.textContent = "";
    } catch (e) {
      error.textContent = e.message;
    }
  }
  __name(run, "run");
  function activate(def, params) {
    if (def.scriptKey) {
      dialog.close();
      menu.open = false;
      root.dispatchEvent(new doc.defaultView.CustomEvent("lumen:script-editor", { detail: { key: def.scriptKey }, bubbles: true, composed: true }));
      return;
    }
    const key = collection.add(def.id, params);
    preference().use(def.id);
    renderInstances();
    if (mode === "recent") renderCatalog();
    onAdded?.(def);
    if (def.clickAnchor) anchorAt(key);
  }
  __name(activate, "activate");
  function renderCatalog() {
    scriptOpen.hidden = activeTab !== "custom";
    const started = now();
    const pref = preference();
    if (dirty) {
      index = buildIndicatorIndex(listIndicators());
      dirty = false;
      revision++;
    }
    const available = index.filter((item) => activeTab === "builtin" ? isBuiltinIndicator(item.def.id) : !isBuiltinIndicator(item.def.id)), favorites = pref.favorites, recent = pref.recent, names = activeTab === "builtin" ? ["全部类别", ...categories.filter((c) => available.some((item) => item.category === c))] : ["全部类别", ...new Set(available.map((d) => d.category))];
    if (!names.includes(category)) category = "全部类别";
    const catalogKey = JSON.stringify([revision, prefScope, activeTab, category, search.value, mode, limit, [...favorites], recent]);
    if (catalogKey === lastCatalog) return;
    lastCatalog = catalogKey;
    const focused = dialog.getRootNode().activeElement, focusId = focused?.dataset?.addIndicator, focusStar = focused?.dataset?.favoriteIndicator, focusCategory = focused?.dataset?.indicatorCategory;
    catalog.replaceChildren();
    categories2.replaceChildren();
    const matches = filterIndicatorIndex(available, { query: search.value, category, view: mode, favorites, recent }), visible = matches.slice(0, limit);
    catalog.dataset.catalogCount = String(available.length);
    catalog.dataset.matchCount = String(matches.length);
    catalog.dataset.renderedCount = String(visible.length);
    dialog.dataset.indicatorCount = String(available.length);
    title.textContent = "指标 · " + available.length;
    count.textContent = "显示 " + visible.length + " / " + matches.length;
    more.hidden = visible.length >= matches.length;
    for (const b of viewButtons) b.setAttribute("aria-pressed", String(b.dataset.indicatorView === mode));
    for (const name of names) {
      const total = name === "全部类别" ? available.length : available.filter((d) => d.category === name).length, button = make("button", name + " " + total);
      button.type = "button";
      button.dataset.indicatorCategory = name;
      button.title = name + " · " + total;
      button.setAttribute("aria-pressed", String(name === category));
      button.onclick = () => {
        category = name;
        limit = 24;
        renderCatalog();
        scroll.scrollTop = 0;
        categories2.querySelector("[aria-pressed=true]")?.focus();
      };
      categories2.append(button);
    }
    let group;
    for (const { def, category: groupName } of visible) {
      if (group !== groupName) {
        group = groupName;
        const heading2 = make("h3", group);
        heading2.className = "indicator-category-title";
        catalog.append(heading2);
      }
      const card = make("div", "");
      card.className = "indicator-choice";
      card.dataset.indicatorId = def.id;
      const button = make("button", ""), name = make("span", def.name);
      name.className = "indicator-name";
      button.type = "button";
      button.dataset.addIndicator = def.id;
      button.title = def.name + " · " + (def.pane === "overlay" ? "主图叠加" : "独立窗格");
      button.setAttribute("aria-label", "添加 " + def.id);
      button.onclick = () => run(() => activate(def));
      const description = make("small", (typeof def.description === "string" ? def.description : "") || (isBuiltinIndicator(def.id) ? descriptions[def.id] || "内置技术指标" : "宿主注册的自定义指标")), pane = make("small", (def.pane === "overlay" ? "主图叠加" : "独立窗格") + " · " + (def.inputs.map((i) => i.label + " " + i.default).join(" / ") || "无参数"));
      if (!isBuiltinIndicator(def.id)) {
        name.translate = false;
        description.translate = false;
        button.dataset.uiLiteral = def.name;
      }
      button.append(name, description, pane);
      const star = make("button", favorites.has(def.id) ? "★" : "☆");
      if (!isBuiltinIndicator(def.id)) star.dataset.uiLiteral = def.name;
      star.type = "button";
      star.className = "indicator-star";
      star.dataset.favoriteIndicator = def.id;
      star.setAttribute("aria-label", "收藏 " + def.id);
      star.setAttribute("aria-pressed", String(favorites.has(def.id)));
      star.title = (favorites.has(def.id) ? "取消收藏 " : "收藏 ") + def.name;
      star.onclick = () => {
        pref.toggle(def.id);
        renderCatalog();
      };
      card.append(button, star);
      catalog.append(card);
    }
    if (!matches.length) catalog.append(make("p", category === "钱包/链上" ? "钱包/链上指标需要宿主提供真实数据；不合成市场宽度或链上指标。" : mode === "favorites" ? "尚无匹配收藏，使用 ☆ 收藏指标" : mode === "recent" ? "尚无最近使用的匹配指标" : "无匹配指标"));
    const selector = focusId ? "[data-add-indicator]" : focusStar ? "[data-favorite-indicator]" : null;
    if (selector) [...catalog.querySelectorAll(selector)].find((n) => (focusId ? n.dataset.addIndicator : n.dataset.favoriteIndicator) === (focusId || focusStar))?.focus();
    if (focusCategory) [...categories2.children].find((n) => n.dataset.indicatorCategory === focusCategory)?.focus();
    dialog.dataset.renderCost = String(now() - started);
  }
  __name(renderCatalog, "renderCatalog");
  function renderInstances() {
    const expanded = new Set([...instances.querySelectorAll("details[open]")].map((n) => n.dataset.indicatorKey));
    instances.replaceChildren();
    if (!collection.list().length) {
      const empty = make("p", "尚未添加指标");
      empty.className = "indicator-empty";
      instances.append(empty);
    }
    for (const row of collection.list()) {
      const def = collection.definition(row.key), section = make("details", "");
      section.className = "indicator-instance";
      section.dataset.indicatorKey = row.key;
      section.dataset.indicatorId = row.id;
      section.open = expanded.has(row.key);
      const heading2 = make("summary", (def.shortName || def.name) + " · " + (def.pane === "overlay" ? "主图叠加" : "独立窗格"));
      section.append(heading2);
      const fields = make("div", "");
      fields.className = "indicator-inputs";
      for (const input of def.inputs) {
        const label = make("label", input.label), control = make(input.type === "source" ? "select" : "input", "");
        control.dataset.param = input.key;
        control.setAttribute("aria-label", def.id + " " + input.label);
        if (input.type === "source") for (const name of ["open", "high", "low", "close", "volume"]) {
          const option = make("option", name);
          option.value = name;
          control.append(option);
        }
        else control.type = input.type === "boolean" ? "checkbox" : input.type === "number" ? "number" : "text";
        if (input.type === "boolean") control.checked = row.params[input.key];
        else control.value = String(row.params[input.key]);
        if (input.type === "number" && input.step === void 0) control.step = "any";
        for (const key of ["min", "max", "step"]) if (input[key] !== void 0) control[key] = String(input[key]);
        control.onchange = () => run(() => {
          collection.update(row.key, { [input.key]: input.type === "boolean" ? control.checked : input.type === "number" ? Number(control.value) : control.value });
        });
        label.append(control);
        fields.append(label);
      }
      if (!def.inputs.length) fields.append(make("span", def.id === "VWAP" ? "UTC 每日零点重置 · 典型价 × 基础币成交量" : "无参数"));
      if (def.clickAnchor) {
        const anchor = make("button", "点击重设锚点");
        anchor.type = "button";
        anchor.onclick = () => anchorAt(row.key);
        fields.append(anchor);
      }
      const remove = make("button", "移除");
      remove.type = "button";
      remove.dataset.removeIndicator = row.key;
      remove.setAttribute("aria-label", "移除 " + def.id);
      remove.onclick = () => run(() => {
        collection.remove(row.key);
        renderInstances();
      });
      fields.append(remove);
      section.append(fields);
      instances.append(section);
    }
  }
  __name(renderInstances, "renderInstances");
  catalog.onkeydown = (event) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    if (event.key === "End" && !more.hidden) {
      limit = Infinity;
      renderCatalog();
    }
    let items = [...catalog.querySelectorAll("[data-add-indicator]")], at = items.indexOf(dialog.getRootNode().activeElement);
    if (!items.length) return;
    event.preventDefault();
    if (event.key === "ArrowDown" && at === items.length - 1 && !more.hidden) {
      limit += 24;
      renderCatalog();
      items = [...catalog.querySelectorAll("[data-add-indicator]")];
    }
    items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : Math.max(0, Math.min(items.length - 1, at + (event.key === "ArrowUp" ? -1 : 1)))].focus();
  };
  categories2.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const items = [...categories2.children], at = items.indexOf(dialog.getRootNode().activeElement), i = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (at + (event.key === "ArrowLeft" ? -1 : 1) + items.length) % items.length;
    event.preventDefault();
    items[i]?.click();
    categories2.querySelector("[aria-pressed=true]")?.focus();
  };
  search.onkeydown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      catalog.querySelector("[data-add-indicator]")?.focus();
    }
  };
  search.oninput = () => {
    limit = 24;
    renderCatalog();
    scroll.scrollTop = 0;
  };
  const unsubscribe = subscribeIndicators(() => {
    dirty = true;
    renderCatalog();
    renderInstances();
  });
  renderCatalog();
  renderInstances();
  async function load() {
    catalog.setAttribute("aria-busy", "true");
    try {
      await loadBuiltinIndicators?.();
      if (!disposed) {
        renderCatalog();
        renderInstances();
        error.textContent = "";
      }
    } catch (e) {
      if (!disposed) {
        error.textContent = "指标载入失败 · " + e.message;
        const retry = make("button", "重试");
        retry.type = "button";
        retry.onclick = load;
        error.append(retry);
      }
    } finally {
      if (!disposed) catalog.setAttribute("aria-busy", "false");
    }
  }
  __name(load, "load");
  load();
  if (menu.open) show();
  return { activate, refresh() {
    const previous = prefScope;
    preference();
    renderInstances();
    if (previous !== prefScope) renderCatalog();
  }, focusKey(key) {
    show();
    renderInstances();
    const item = [...instances.children].find((n) => n.dataset.indicatorKey === key);
    if (item) {
      item.open = true;
      item.scrollIntoView({ block: "nearest" });
      item.querySelector("input,select")?.focus();
    }
  }, destroy() {
    stopAnchor?.();
    disposed = true;
    unsubscribe();
    menu.removeEventListener("toggle", onToggle);
    if (dialog.open) dialog.close();
    if (legacy && slot?.isConnected) {
      slot.replaceWith(legacy);
    }
    dialog.remove();
    style.remove();
  } };
}
__name(mountIndicatorPicker, "mountIndicatorPicker");

// src/wallet-flow-controls.mjs
function mountWalletFlowControls({ root, model, formatVolume }) {
  const doc = root.ownerDocument, make = /* @__PURE__ */ __name((tag, text) => Object.assign(doc.createElement(tag), { textContent: text }), "make");
  const choices = make("div", "");
  choices.className = "wallet-flow-choices";
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "钱包流分组");
  for (const [group, label] of [["all", "全部"], ["whale", "鲸鱼"], ["watched", "关注"], ["custom", "自定义标签"]]) {
    const b = make("button", label);
    b.type = "button";
    b.dataset.flowGroup = group;
    b.onclick = () => model.setFilter({ group });
    choices.append(b);
  }
  const select = make("select", "");
  select.setAttribute("aria-label", "自定义钱包标签");
  select.onchange = () => model.setFilter({ label: select.value, group: "custom" });
  const amount = make("label", "最小 USD "), slider = make("input", ""), readout = make("output", "");
  slider.type = "range";
  slider.min = "0";
  slider.max = "1000000";
  slider.step = "1";
  slider.setAttribute("aria-label", "最小 USD");
  slider.oninput = () => model.setFilter({ minUsd: Number(slider.value) });
  amount.append(slider, readout);
  const show = make("label", ""), checkbox = make("input", "");
  checkbox.type = "checkbox";
  checkbox.onchange = () => model.configure({ enabled: checkbox.checked });
  show.append(checkbox, doc.createTextNode("钱包净流量窗格"));
  const unit = make("select", "");
  unit.setAttribute("aria-label", "净流量单位");
  for (const [value, label] of [["usd", "USD（仅已估值）"], ["base", "基础币数量"]]) {
    const o = make("option", label);
    o.value = value;
    unit.append(o);
  }
  unit.onchange = () => model.configure({ unit: unit.value });
  const whale = make("label", "鲸鱼 USD ≥ "), threshold = make("input", "");
  threshold.type = "number";
  threshold.min = "0";
  threshold.step = "1000";
  threshold.setAttribute("aria-label", "鲸鱼 USD 阈值");
  threshold.onchange = () => {
    const value = Number(threshold.value);
    if (Number.isFinite(value) && value >= 0) model.configure({ whaleUsd: value });
  };
  whale.append(threshold);
  root.append(choices, select, amount, show, unit, whale);
  function refresh() {
    const filter = model.filter, options = model.options;
    for (const b of choices.children) b.setAttribute("aria-pressed", String(b.dataset.flowGroup === filter.group));
    select.hidden = filter.group !== "custom";
    const labels = model.labels(), key = JSON.stringify(labels);
    if (select.dataset.labels !== key) {
      select.dataset.labels = key;
      select.replaceChildren(new Option("全部宿主标签", ""));
      for (const label of labels) {
        const option = new Option(label, label);
        option.translate = false;
        select.add(option);
      }
    }
    select.value = filter.label;
    slider.max = String(Math.max(1e6, filter.minUsd));
    slider.value = String(filter.minUsd);
    readout.textContent = formatVolume(filter.minUsd);
    checkbox.checked = options.enabled;
    unit.value = options.unit;
    threshold.value = String(options.whaleUsd);
  }
  __name(refresh, "refresh");
  refresh();
  return { refresh };
}
__name(mountWalletFlowControls, "mountWalletFlowControls");
export {
  mountIndicatorPicker,
  mountWalletFlowControls
};
