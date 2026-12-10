import { domToCanvas } from "modern-screenshot";

const TRANSPARENT_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function isCanvasReadable(canvas) {
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}

function createViewportSliceCanvas(sourceCanvas, { width, height, scale, scrollX, scrollY }) {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(width * scale));
  out.height = Math.max(1, Math.round(height * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return sourceCanvas;

  const sx = Math.max(0, Math.round(scrollX * scale));
  const sy = Math.max(0, Math.round(scrollY * scale));
  const sw = Math.min(sourceCanvas.width - sx, out.width);
  const sh = Math.min(sourceCanvas.height - sy, out.height);

  if (sw > 0 && sh > 0) {
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  } else {
    ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
  }
  return out;
}

function buildFallbackThemeCanvas(width, height, scale) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const bg = getComputedStyle(document.body).backgroundColor || "#f8f9ff";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, "rgba(0, 55, 176, 0.12)");
  grad.addColorStop(0.5, "rgba(255, 255, 255, 0.35)");
  grad.addColorStop(1, "rgba(0, 79, 53, 0.10)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function shouldSkipCrossOriginImage(node) {
  if (typeof Element === "undefined" || !(node instanceof Element)) return true;
  if (node.hasAttribute("data-shatter-ignore")) return false;
  if (node.tagName === "IMG") {
    const src = node.getAttribute("src") || "";
    if (
      src.startsWith("http://") ||
      src.startsWith("https://")
    ) {
      try {
        const parsed = new URL(src, window.location.href);
        if (parsed.origin !== window.location.origin && !node.crossOrigin) {
          return false;
        }
      } catch {
        return false;
      }
    }
  }
  return true;
}

/**
 * Captures the currently rendered viewport of `#root` into an untainted Canvas
 * suitable for WebGL texture slicing. Accounts for scrolled viewports, Google
 * Fonts CORS rules, and cross-origin images cleanly.
 */
export async function captureViewportTextureCanvas() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const scrollX = window.scrollX || 0;
  const scrollY = window.scrollY || 0;

  const target = document.getElementById("root") || document.body;
  const bodyBg = getComputedStyle(document.body).backgroundColor || "#f8f9ff";

  const captureWidth = width + scrollX;
  const captureHeight = Math.max(height + scrollY, target.scrollHeight ? Math.min(target.scrollHeight, height + scrollY) : height + scrollY);

  const baseFilter = (node) => {
    if (typeof Element !== "undefined" && node instanceof Element) {
      return !node.hasAttribute("data-shatter-ignore");
    }
    return true;
  };

  const attempts = [
    {
      width: captureWidth,
      height: captureHeight,
      scale,
      backgroundColor: bodyBg,
      timeout: 3500,
      filter: baseFilter,
      features: { restoreScrollPosition: true },
      fetch: { placeholderImage: TRANSPARENT_PIXEL },
    },
    {
      width: captureWidth,
      height: captureHeight,
      scale,
      backgroundColor: bodyBg,
      timeout: 2500,
      font: false,
      filter: shouldSkipCrossOriginImage,
      features: { restoreScrollPosition: true },
      fetch: { placeholderImage: TRANSPARENT_PIXEL },
    },
  ];

  for (const options of attempts) {
    try {
      const rawCanvas = await domToCanvas(target, options);
      const viewportCanvas =
        scrollX > 0 || scrollY > 0
          ? createViewportSliceCanvas(rawCanvas, { width, height, scale, scrollX, scrollY })
          : rawCanvas;

      if (isCanvasReadable(viewportCanvas)) {
        return { canvas: viewportCanvas, width, height, scale };
      }
    } catch {
      // Try next safer fallback attempt.
    }
  }

  return {
    canvas: buildFallbackThemeCanvas(width, height, scale),
    width,
    height,
    scale,
  };
}
