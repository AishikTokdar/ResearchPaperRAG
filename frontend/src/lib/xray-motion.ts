import type { PointerEvent } from "react";

export function moveXraySpotlight(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const surface = event.currentTarget;
  const bounds = surface.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  surface.style.setProperty("--xray-x", `${x * 100}%`);
  surface.style.setProperty("--xray-y", `${y * 100}%`);
  surface.style.setProperty("--xray-pitch", `${(0.5 - y) * 12}deg`);
  surface.style.setProperty("--xray-yaw", `${(x - 0.5) * 16}deg`);
  surface.dataset.tracking = "true";
}

export function resetXraySpotlight(event: PointerEvent<HTMLElement>) {
  const surface = event.currentTarget;
  for (const property of ["--xray-x", "--xray-y", "--xray-pitch", "--xray-yaw"]) {
    surface.style.removeProperty(property);
  }
  delete surface.dataset.tracking;
}
