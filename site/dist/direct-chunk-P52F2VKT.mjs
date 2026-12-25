var g=Object.create(null),L=Object.create(null);function T(e){for(let n of e.split(`
`)){let[r,o,a=r]=n.split("|");g[r]=a,L[r]=o}}T(`参数|Parameters
多入|LE
多出|LX
空入|SE
空出|SX
移除|Remove
鲸鱼|Large trades
自定义标签|Custom tags
上轨|Upper band
下轨|Lower band
中轨|Middle band
柱|Histogram
值|Value
回归|Regression
转换|Conversion
基准|Base
先行 A +26|Leading A +26
先行 B +26|Leading B +26
迟行值 −26|Lagging value −26
上升趋势|Uptrend
下降趋势|Downtrend
带宽 %|Bandwidth %
中线|Midline
上升止损|Rising stop
下降止损|Falling stop
前值|Previous value
看涨背离|Bullish divergence
看跌背离|Bearish divergence
可见|Visible
当前K线|Current bar
{period} 净 {metric}|{period} net {metric}
买{n}/卖{m}|{n} buys / {m} sells
总Σ{raw}|Total Σ{raw}
总计 Σ {raw}|Total Σ {raw}
{n}笔未估值|{n} unvalued trades
副图|Indicator pane
本段累计成交量差|Cumulative volume delta
已隐藏|Hidden
未提供|Unavailable
显隐|Toggle visibility
显隐 {raw}|Toggle visibility {raw}
参数 {raw}|Parameters {raw}
上|Upper
中|Middle
下|Lower
多仓|Longs
空仓|Shorts
多 {raw}|Long {raw}
空 {raw}|Short {raw}
买 限价 {raw}|Buy limit {raw}
卖 限价 {raw}|Sell limit {raw}
买 止损 {raw}|Buy stop {raw}
卖 止损 {raw}|Sell stop {raw}
模拟强平 {raw}|Simulated liquidation {raw}
{kind} 新价格 {raw}|{kind} new price {raw}
点|points
数据源未提供|Unavailable from source
样本不足|Insufficient samples
当前时段无样本|No samples in this interval
无早于 {raw} 的数据|No data before {raw}
采集中…|Collecting…
持仓量 OI|Open interest|持仓量
主图单位|Price units
年化|Annualized
返回单图|Return to single chart
起点|Start
左肩|Left shoulder
颈1|Neck 1
头|Head
颈2|Neck 2
右肩|Right shoulder
终点|End
时间周期弧 · {raw}|Time cycles · {raw}
矩形整理 · 水平匹配|Rectangle · Levels match
矩形整理 · 水平不匹配|Rectangle · Levels differ
OHLC量能估算 · 无成交量|OHLC estimate · No volume
OHLC估算 POC {raw}|OHLC estimated POC {raw}|OHLC 估算量峰价 {raw}
最大回撤 · 无正价格样本|Maximum drawdown · No positive prices
收盘最大回撤 {raw}|Close drawdown {raw}
分位带 · 无样本|Quantile band · No samples
回归趋势 · 需至少3根K线|Regression trend · Requires at least 3 bars
价格/柱 {raw}|Price per bar {raw}
VWAP · 无成交量|VWAP · No volume
选择不超过200根真实K线后放置|Select up to 200 bars before placing
GHOST · 本地复制|Local bar copy|本地复制
波段交替|Alternating waves
非交替波段|Non-alternating waves
双击编辑注释|Double-click to edit note
至少3根样本|At least 3 bars required
均值置信带 · 正态近似95%|Mean confidence band · 95% normal approximation
比例匹配|Ratios match
比例不符|Ratios differ
预测|Forecast
投射 {raw}|Projection {raw}
标注|Annotation
Lumen · 行情工作台|Lumen · Market workspace
off|Off|关闭
共 {n} 根 K 线|{n} bars
已加载 {n} 根 K 线|{n} bars loaded
加载行情…|Loading market data…
买|Buy
卖|Sell
开盘|Open
收盘|Close
部分时段无成交|No trades in some periods
{n} 段数据缺口|{n} data gaps
所选区间暂无 K 线|No bars in the selected range
数据源暂不可用|Data source temporarily unavailable
暂无成交数据|No trade data
最低|Low
最高|High
品种|Symbol
24 小时涨跌|24-hour change
本地模拟|Local simulation
快速搜索|Quick search
历史导航|History navigator
区间涨跌幅|Visible change
可见 K 线 {n} 根|{n} bars
24 小时最低|24h low
24 小时最高|24h high
放大主图|Maximize price chart
还原副图|Restore panes
搜索指标、绘图、钱包或操作|Search indicators, drawings, wallets or actions
图表操作搜索|Chart command search
查无结果，请尝试其他关键词|No matches. Try another keyword.
选择结果|Select
执行操作|Run
快捷操作加载失败，请重试|Could not load quick actions. Try again.
图表类型|Chart type
图表视图|Chart view
切换钱包标记|Toggle wallet markers
线形图|Line chart
面积图|Area chart
普通蜡烛|Candlesticks
空心蜡烛图|Hollow candles
美国线|OHLC bars
平均蜡烛|Heikin Ashi
图表恢复默认范围|Reset visible range
前往最新|Go to latest
指标周期超出允许范围|Period outside the allowed range
指标已添加|Indicator added
已定位 K 线，当前未显示该成交标记|Bar located. This trade marker is hidden.
图表操作失败，请重试|Chart action failed. Try again.
K 线周期|Chart interval
K 线回放|Bar replay
指标|Indicators
指标目录|Indicator catalog
兼容指标与数据源|Legacy indicators and data sources
常用六项|Six common studies
清空指标|Clear indicators
勾选可组合。下拉切换单项。|Check multiple studies or select one from the list.
主图叠加|Overlay
关闭|Close
唐奇安通道|Donchian channel
肯特纳通道|Keltner channel
已选 {n} 项|Selected: {n}
独立窗格|Separate pane
技术指标|Technical indicators
EMA 20 · 副图|EMA 20 · Separate pane
订单流与链上|Order flow and on-chain
主动买卖量|Taker volume
累计成交量差|Cumulative volume delta
资金池流动性|Pool liquidity
永续合约|Perpetual futures
未平仓量|Open interest
资金费率|Funding rate
多空强平量|Liquidations
账户多空比|Long/short account ratio
回到最新 K 线|Go to latest bar
画线工具|Drawing tools
图表设置|Chart settings
外观|Appearance
关闭图表设置|Close chart settings
钱包标记|Wallet markers
钱包标记动效|Wallet marker animations
显示或隐藏钱包标记 (W)|Toggle wallet markers (W)
提醒|Alerts
头像显示|Avatar display
头像买卖筛选|Filter avatars by trade side
全部|All
仅买入|Buys only
仅卖出|Sells only
隐藏地址与恢复|Hidden addresses and restore
图表极简模式|Minimal chart
钱包流|Wallet flow
插件工具|Plugin tools
工作台风格|Workspace theme
石墨终端|Graphite
行情手札|Market journal
夜航|Night flight
涨跌配色|Up/down colors
绿 / 红|Green / red
蓝 / 橙 · 色盲友好|Blue / orange · Colorblind-friendly
明暗模式|Color scheme
跟随风格|Follow theme
浅色|Light
深色|Dark
行情明细|Market details
明细|Details
绘图|Drawings
画线工具栏|Drawing toolbar
平移|Pan
线条|Lines
斐波与通道|Fibonacci and channels
形状与文字|Shapes and text
测量与仓位|Measurements and positions
对象树|Object tree
绘图对象树|Drawing object tree
磁吸|Magnet
磁吸 · Ctrl/Cmd 临时启用|Magnet · Hold Ctrl/Cmd temporarily
删除全部绘图|Delete all drawings
清空|Clear
撤销|Undo
重做|Redo
行情图表|Price chart
行情图|Market chart
价格图表|Price chart
在十字线价格设提醒|Create alert at crosshair price
设提醒|Set alert
收起图例|Collapse legend
收起或展开图例|Toggle legend
展开或收起 OHLC 图例|Toggle OHLC legend
正在载入图表…|Loading chart…
指标显隐|Indicator visibility
当前蜡烛指标读数|Indicator values for this bar
返回主图 ↑|Back to price ↑
正在载入…|Loading…
浏览副图 ↓|Browse panes ↓
仓位测算|Position sizing
关闭仓位测算|Close position sizing
账户 USDC|Account USDC
风险 %|Risk %
所选标注|Selected drawing
水平线设提醒|Set horizontal line alert
颜色|Color
绘图颜色|Drawing color
蓝|Blue
涨色|Up color
跌色|Down color
主文字色|Text color
指标色|Indicator color
线型|Line style
绘图线型|Drawing line style
实线|Solid
虚线|Dashed
仓位测算设置|Position sizing settings
测算|Calculate
删除所选标注|Delete selected drawing
删除|Delete
关闭行情明细|Close market details
所选 K 线|Selected bar
收盘在本根振幅中的位置|Close within bar range
低|Low
高|High
可见区间|Visible range
市场观察|Market watch
钱包成交|Wallet trades
显示或隐藏钱包成交标记|Toggle wallet trade markers
标记|Markers
钱包筛选|Wallet filter
全部钱包|All wallets
成交方向|Trade side
全部方向|Both sides
买入|Buy
卖出|Sell
最近 {n} / {m} 笔|Recent: {n} / {m}
暂无成交记录|No trades yet
标注文字|Annotation text
取消|Cancel
保存|Save
历史范围|History range
专注|Focus
回放|Replay
导出|Export
附加 MA 20|Add MA 20
6 小时|6 hours
1 天|1 day
百分比价格轴|Percentage price scale
对数价格轴|Log price scale
缩小|Zoom out
放大|Zoom in
复位|Reset
搜索品种|Search symbols
暂无行情|No market data
触摸绘图工具|Touch drawing tools
更多|More
周期|Interval
图表菜单|Chart menu
24 小时|24 hours
趋势|Trend
成交量|Volume
自定义|Custom
自选导入/导出|Import/export watchlist
十字线|Crosshair
{n} 图|{n} charts
{n} 列|{n} columns
{n} 行|{n} rows
{label}不透明度 %|{label} opacity %
{label}继承默认|Inherit default {label}
显示 {n} / {m}|Showing {n} / {m}
添加 {name}|Add {name}
收藏 {name}|Favorite {name}
取消收藏 {name}|Unfavorite {name}
同步 {label}|Sync {label}
图 {n} 交易对|Chart {n} symbol
图 {n} 周期|Chart {n} interval
图 {n} 同步组|Chart {n} sync group
最大化 / 还原图 {n}|Maximize / restore chart {n}
趋势线|Trend line
水平线|Horizontal line
垂直线|Vertical line
射线|Ray
延长线|Extended line
折线|Polyline
斐波那契|Fibonacci retracement
平行通道|Parallel channel
矩形|Rectangle
文字|Text
箭头|Arrow
箭头标记|Arrow marker
测量|Measure
多头仓位|Long position
空头仓位|Short position
拖动锚点 {n}|Drag anchor {n}
形状|Shapes
本根|This bar
移除 {name}|Remove {name}
复制价格 {name}|Copy price {name}
宿主行情|Host feed
K线 / 折线|Candles / line
多图布局|Chart layouts
钱包事件|Wallet events
截图|Screenshot
全屏|Fullscreen
数据来源与示例操作|Data sources and demo actions
真实 1m 聚合|Aggregated from 1m bars
列分隔条 {n}|Column separator {n}
行分隔条 {n}|Row separator {n}
自选|Watchlist
自选行情|Watchlist
脚本|Scripts
{n} 个品种|{n} symbols
选择第一点|Select the first point
选择第二点 · Esc 取消|Select the second point · Esc to cancel
选择第三点 · Esc 取消|Select the third point · Esc to cancel
在主图选择位置|Choose a position on the main chart
点击设置入场 · 拖动 TP / SL|Click to set entry · Drag TP / SL
显示|Show
隐藏|Hide
设置|Settings
缩放|Zoom
开|Open
收|Close
open|Open|开盘
low|Low|最低
close|Close|收盘
已添加{name}|Added {name}
已选中{name}|Selected {name}
左右键平移并逐根查看，Shift 加方向键快速平移，＋／－ 缩放。Enter 按当前收盘价放点。触屏双指缩放，单指拖动平移。选画线工具后在价格区放置端点，Esc 取消。平移工具可选择并拖动标注或端点。Delete 删除所选，Ctrl 或 Cmd 加 Z 撤销，加 Shift 重做。Alt+H 水平线、Alt+T 趋势线、Alt+F 斐波那契、Alt+R 重置、Alt+Shift+R 射线。右键打开图表菜单。|Use the arrow keys to pan one bar, hold Shift to pan faster, and use + or − to zoom. Enter places a point at the close. Pinch to zoom and drag to pan. Click the price area to draw, Esc to cancel. In pan mode drag a drawing or its endpoints. Delete removes the selection. Ctrl/Cmd+Z undoes, add Shift to redo. Alt+H adds a horizontal line, Alt+T a trend line, Alt+F a Fibonacci retracement, Alt+R resets, and Alt+Shift+R adds a ray. Right-click for chart actions.
true|On|开
false|Off|关
搜索失败 · {error}|Search failed · {error}
指标载入失败 · {error}|Could not load indicators · {error}`);var H="lumen.ui.language",W={en:L,zh:g},K=Symbol.for("lumen.ui.locale.v1");function U(e){let n;try{n=e.localStorage.getItem(H)}catch{}let r=["zh","en"].includes(n)?n:/^zh/i.test(e.navigator?.language||"")?"zh":"en",o=new Set;return{get current(){return r},t(a,s){return C(r,a,s)},set(a){if(Object.hasOwn(W,a)){try{e.localStorage.setItem(H,a)}catch{}if(r!==a){r=a;for(let s of o)s(r)}}},subscribe(a){return o.add(a),()=>o.delete(a)}}}function q(e){return e[K]??=U(e)}function C(e,n,r){let o=W[e]?.[n]??g[n]??n;return r?o.replace(/\{(\w+)\}/g,(a,s)=>r[s]??a):o}var B=[" · "," / "],P=new Map;function R(e){for(let n of B)for(let r of e)r.includes(n)&&P.set(n,Math.max(P.get(n)||1,r.split(n).length))}R(Object.keys(g));function z(){return Object.keys(g).filter(e=>e.includes("{")).map(e=>{let n=[],r=e.split(/(\{\w+\})/).map(o=>{if(!o.startsWith("{"))return o.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");let a=o.slice(1,-1);return n.push(a),a==="metric"?"((?:(?! · ).)+)":a==="values"?"([^()]+)":["n","m"].includes(a)?"([\\d,]+)":"(.+)"}).join("");return{key:e,fields:n,regex:new RegExp("^"+r+"$")}})}var F=z();function h(e,n){if(Object.hasOwn(g,n))return C(e,n);if(n.includes(`
`))return n.split(`
`).map(u=>h(e,u)).join(`
`);let r=n.trim();if(!r)return n;if(r!==n)return n.replace(r,()=>h(e,r));if(e==="en"&&!/[\u3400-\u9fff]/.test(r))return n;for(let{key:u,fields:i,regex:f}of F){let c=f.exec(r);if(!c)continue;let l=Object.fromEntries(i.map((w,v)=>{let b=c[v+1];return w==="values"?[w,b.split(", ").map(S=>h(e,S)).join(", ")]:[w,["error","raw","metric"].includes(w)?b:h(e,b)]}));return C(e,u,l)}let o=" · 公式与数据精度见指标文档";if(r.endsWith(o))return h(e,r.slice(0,-o.length))+" · "+C(e,o.slice(3));for(let u of B){if(!r.includes(u))continue;let i=r.split(u),f=[];for(let c=0;c<i.length;){let l=Math.min(i.length,c+(P.get(u)||1));for(;l>c+1&&!Object.hasOwn(g,i.slice(c,l).join(u));)l--;f.push(h(e,i.slice(c,l).join(u))),c=l}return f.join(u)}let a=/^(.*?)( ·| [↑↓])$|^(· )(.+)$/.exec(r);if(a)return a[1]?h(e,a[1])+a[2]:a[3]+h(e,a[4]);let s=/^([A-Z][A-Z0-9]+) (.+)$/.exec(r);if(s&&Object.hasOwn(g,s[2]))return s[1]+" "+C(e,s[2]);let y=/^(.+) (open|close|high|low|volume|true|false)$/.exec(r);if(y)return h(e,y[1])+" "+h(e,y[2]);let m=/^(.+?)(\s+\([^()]+\)|\s+[-+]?\d+(?:\.\d+)?%?)$/.exec(r);return m?h(e,m[1])+m[2]:n}var j=["aria-label","aria-description","title","placeholder","label"],A=".navigator,#browse-studies,#history-note,.legend-control,.paper-line-layer,.trade-marker,.crypto-strip,.topbar,#status,.alarm-banner,.lumen-backtest-panel,#trade-detail,#alert-toast,.advanced-alert-dialog,.watchlist-transfer-dialog,.lumen-script-editor,.symbol-search-dialog,.drawing-dialog,.replay-controls,#scrub,#chart-tools,#tool,#plot,#info,#legend-collapse,#drawhint,#research-panel,#keyboard,#note-dialog,#mobile-sheet,.appearance-dialog,.indicator-modal,.thumb-toolbar,.thumb-dialog,.drawing-flyout,.plot-context-menu,.lumen-layout-dialog,.lumen-layout>nav,.lumen-layout-cell>header,.layout-splitter,#position-settings,#drawing-selection,#alert-axis-create,#browse-studies,.compat,.thumb-cancel",x='script,style,svg,.symbol-result,.symbol-filter [data-symbol],kbd,.trade-marker>*,[translate="no"],[data-touch-symbol],#plot-symbol,#markets,#quote,#inspect-time,#wallet option:not([value=""]),#market-pick option,#plugin-toolbar>*,#hidden-wallets button span,.wallet-identity,.trade-source,.alarm-banner p,.bt-trade-scroll tbody,#range-date,#fields dd,.script-alert-row strong,.script-alert-row p,.trade-row>span,.trade-row>strong,#announce,.script-highlight,.lumen-script-editor header strong,.indicator-error,#info time,#info b,.lumen-layout-cell>header>select:first-child option,[data-pane-switch] option',V,$;function Z(e){T(e),R(Object.keys(g)),F=z()}function E(){return V??=import("./direct-ui-panel-messages-PBZPJQDM.mjs").then(({rows:e})=>{Z(e)})}var G=".market-provider-panel,.paper-dialog,.trade-marker,.crypto-strip,#alert-toast:not([hidden]),#trade-detail:not([hidden]),.lumen-backtest-panel,.alarm-banner,.advanced-alert-dialog,.watchlist-transfer-dialog,.lumen-script-editor,.symbol-search-dialog,.drawing-dialog,.appearance-dialog,.indicator-modal,.thumb-toolbar,.thumb-dialog,.drawing-flyout,.plot-context-menu,.lumen-layout,.replay-controls,#drawing-selection:not([hidden])";function Q(){return $??=import("./direct-ui-indicator-messages-CJO7BSWV.mjs").then(({entries:e})=>{R(Object.keys(e));for(let[n,r]of Object.entries(e))L[n]=r,g[n]=n})}function X(e){let n=new WeakMap;return function(o,a,s,y){if(!s)return;let m=n.get(o),u=m?.get(a),i=u?.last===s?u.source:s,f=a==="text"&&o.parentElement?.localName==="option"&&i==="关闭",c=o.dataset?.uiLiteral,l;if(!(a==="title"&&o.matches?.("#hidden-wallets button,.wallet-member"))){if(a==="title"&&c&&i.startsWith(c+" · "))l=c+" · "+h(e.current,i.slice(c.length+3));else if(a==="aria-label"&&o.matches?.(".trade-marker:not(.trade-dense)")&&o.dataset.count==="1"&&/^(买入|卖出) · /.test(i)){let w=i.indexOf(" · ");l=C(e.current,i.slice(0,w))+i.slice(w)}else a==="title"&&c&&i.endsWith(c)?l=C(e.current,i.slice(0,-c.length)+"{name}",{name:c}):l=f?C(e.current,"off"):h(e.current,i);a==="label"&&o.localName==="optgroup"&&o.dataset.uiSource!==i&&(o.dataset.uiSource=i),a==="text"&&o.parentElement?.localName==="option"&&l!==s&&(o.parentElement.dataset.uiSource=i),!(l===s&&(!u||u.last===s))&&(m||n.set(o,m=new Map),m.set(a,{source:i,last:l}),l!==s&&y(l))}}}function _(e,n,{region:r=!1,initialLocale:o}={}){let a=e.ownerDocument,s=a.defaultView,y=q(s),m={get current(){return o??y.current}},u=!r&&!e.matches(".lumen-layout,.lumen-backtest-panel"),i=u&&e.getRootNode().host||e,f=X(m),c=t=>h(m.current,t),l=!1,w=!1,v=!1,b=e;function S(t){let p=t.nodeType===3?t.parentElement:t;if(!v&&p?.closest?.(G)&&(v=!0,E().then(()=>{l||k()})),t.nodeType===3){if(t.parentElement?.id==="title"||t.parentElement?.localName==="textarea")return;t.parentElement?.localName==="option"&&!t.parentElement.hasAttribute("value")&&(t.parentElement.value=t.parentElement.textContent),f(t,"text",t.data,d=>t.data=d);return}if(!(t.nodeType!==1||t.matches(x))){!w&&t.matches(".indicator-modal,.advanced-alert-dialog")&&(w=!0,Q().then(()=>{l||k()}));for(let d of j)t.hasAttribute(d)&&f(t,d,t.getAttribute(d),M=>t.setAttribute(d,M));if(t.localName!=="textarea")for(let d of t.childNodes)S(d)}}function O(t){if(t.nodeType===3&&!/[a-z\u3400-\u9fff]/i.test(t.data))return;let p=t.nodeType===1?t:t.parentElement;if(!(!p||p.closest(x))){if(r||p.closest(A)){S(t);return}if(t.nodeType===1)for(let d of p.querySelectorAll(A))!d.parentElement?.closest(A)&&!d.closest(x)&&S(d)}}function k(){if(!v&&b.matches(".lumen-layout")&&(v=!0,E().then(()=>{l||k()})),i.lang!==m.current&&(i.lang=m.current),u){let t=JSON.stringify(c("加载行情…"));e.style.getPropertyValue("--lumen-loading-copy")!==t&&e.style.setProperty("--lumen-loading-copy",t)}if(e===a.body){a.documentElement.lang!==m.current&&(a.documentElement.lang=m.current);let t=a.head.querySelector("title");t&&S(t)}for(let t of b.querySelectorAll("[data-ui-language]"))t.value!==m.current&&(t.value=m.current);O(b),n?.(c)}let N=new s.MutationObserver(t=>{for(let p of t)if(p.type==="childList")for(let d of p.addedNodes)O(d);else if(p.type==="attributes"){let d=p.target;(r||d.closest(A))&&!d.closest(x)&&f(d,p.attributeName,d.getAttribute(p.attributeName),M=>d.setAttribute(p.attributeName,M))}else O(p.target)});function D(t){!v&&t.target.open&&t.target.matches("#theme,#price-alerts,#avatar-display,#wallet-flow-menu")&&(v=!0,E().then(()=>{l||k()}))}k(),N.observe(b,{subtree:!0,childList:!0,characterData:!0,attributes:!0,attributeFilter:j}),b.addEventListener("toggle",D,!0);let I=y.subscribe(()=>{o=void 0,k()});return()=>{l=!0,N.disconnect(),I(),b.removeEventListener("toggle",D,!0)}}export{H as a,U as b,q as c,C as d,h as e,Z as f,E as g,Q as h,X as i,_ as j};
