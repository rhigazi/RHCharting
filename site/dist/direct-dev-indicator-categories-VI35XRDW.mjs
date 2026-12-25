/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/indicator-categories/index.mjs
async function categoryIndicators() {
  const modules = await Promise.all([import("./direct-dev-averages-AQKKDRYN.mjs"), import("./direct-dev-trend-SVGZDYTC.mjs"), import("./direct-dev-bands-M5QVDVHY.mjs"), import("./direct-dev-momentum-QRU6Q4KK.mjs"), import("./direct-dev-volatility-26RVTQQJ.mjs"), import("./direct-dev-volume-KCJ3N7N3.mjs"), import("./direct-dev-support-BW3OP6K6.mjs")]);
  return modules.flatMap((m) => [...m.indicators(), ...m.alligator ? [m.alligator()] : []]);
}
__name(categoryIndicators, "categoryIndicators");
export {
  categoryIndicators
};
