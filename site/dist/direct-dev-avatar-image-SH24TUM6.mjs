/* Readable contributor build; production uses direct.mjs. */
import {
  __name
} from "./direct-dev-chunk-XDJNM3OZ.mjs";

// src/avatar-image.mjs
function avatarURL(value, base) {
  if (typeof value !== "string" || !value.trim() || value.length > 262144) return "";
  if (/^data:image\/(png|jpeg|webp);base64,[a-z\d+/=]+$/i.test(value)) return value;
  try {
    const u = new URL(value, base);
    return ["https:", "http:"].includes(u.protocol) && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}
__name(avatarURL, "avatarURL");
function loadAvatarImage(node, value, ImageClass = node.ownerDocument.defaultView.Image) {
  const url = avatarURL(value, node.ownerDocument.baseURI);
  if (!url || !node.isConnected) return null;
  const image = new ImageClass();
  image.className = "trade-avatar-image";
  image.alt = "";
  image.crossOrigin = "anonymous";
  image.referrerPolicy = "no-referrer";
  image.decoding = "async";
  image.loading = "lazy";
  image.onload = () => {
    if (node.isConnected) {
      node.classList.add("has-image");
      node.dataset.avatarImage = "loaded";
    }
  };
  image.onerror = () => {
    node.classList.remove("has-image");
    node.dataset.avatarImage = "fallback";
    image.remove();
  };
  node.dataset.avatarImage = "loading";
  node.append(image);
  image.src = url;
  return image;
}
__name(loadAvatarImage, "loadAvatarImage");
export {
  avatarURL,
  loadAvatarImage
};
