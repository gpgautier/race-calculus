// Samsung Xclipse GPUs (seen on an Xclipse 940) render every mesh lit by the sky environment
// map pitch black, while small offscreen test renders look fine. So switch the environment
// lighting off by GPU name. ?omgeving=aan|uit overrides that; ?debug shows the GPU and the choice.

const BROKEN_ENVIRONMENT_GPUS = /xclipse/i;

export function checkRendering(renderer, world) {
  const params = new URLSearchParams(window.location.search);
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));

  const forced = params.get("omgeving");
  const environment = forced === "aan" ? true : forced === "uit" ? false : !BROKEN_ENVIRONMENT_GPUS.test(gpu);
  if (!environment) world.disableEnvironment();

  if (params.has("debug")) {
    const box = document.createElement("pre");
    box.style.cssText =
      "position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;max-width:90vw;white-space:pre-wrap;" +
      "font:12px/1.3 monospace;color:#fff;background:rgba(0,0,0,.7);border-radius:6px;pointer-events:none";
    box.textContent = `GPU: ${gpu}\nOmgevingslicht: ${environment ? "aan" : "uit"}${forced ? ` (geforceerd: ${forced})` : ""}`;
    document.body.append(box);
  }
}
