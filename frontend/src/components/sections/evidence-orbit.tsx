import { useEffect, useRef } from "react";
import { useTheme } from "@/context/theme-context";

type Point = readonly [number, number, number];
const turn = Math.PI * 2;

function ringPoint(angle: number, around: number): Point {
  const tubeRadius = 0.21 + Math.cos(3 * angle) * 0.035;
  const radius = 0.75 + tubeRadius * Math.cos(around);
  return [Math.cos(angle) * radius, Math.sin(angle) * radius, tubeRadius * Math.sin(around) + Math.sin(2 * angle) * 0.095];
}

const strands = Array.from({ length: 19 }, (_, ring) =>
  Array.from({ length: 97 }, (_, step) => ringPoint(turn * step / 96, turn * ring / 19))
);
const ribs = Array.from({ length: 28 }, (_, ring) =>
  Array.from({ length: 21 }, (_, step) => ringPoint(turn * ring / 28, turn * step / 20))
);
const markers = Array.from({ length: 48 }, (_, i) => ringPoint(turn * i / 48, turn * (i % 7) / 7));

export function EvidenceOrbit({ paused }: { paused: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  const { isDark } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const specimen = canvas?.parentElement;
    if (!canvas || !context || !specimen) return;

    let width = 0;
    let height = 0;
    let visible = false;
    let frame = 0;
    let lastDraw = 0;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const ink = isDark ? "#c88bf3" : "#3264ba";
    const highlight = isDark ? "#f1c9ff" : "#315dac";

    function draw() {
      if (!context || !width || !height || !specimen) return;
      const radius = Math.min(width * 0.51, height * 0.64);
      const originX = width * 0.52;
      const originY = height * 0.49;
      const pitch = (parseFloat(specimen.style.getPropertyValue("--xray-pitch")) || 0) * Math.PI / 75;
      const yaw = (parseFloat(specimen.style.getPropertyValue("--xray-yaw")) || 0) * Math.PI / 60;
      const tilt = 0.55 + Math.sin(phase.current * 0.8) * 0.23 + pitch;
      const rotation = -0.42 + phase.current + yaw;
      const cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);
      const cosRotation = Math.cos(rotation), sinRotation = Math.sin(rotation);
      function project([x, y, z]: Point) {
        const raised = y * cosTilt - z * sinTilt;
        const depth = y * sinTilt + z * cosTilt;
        const scale = radius * (1 + depth * 0.15);
        return [originX + (x * cosRotation - raised * sinRotation) * scale,
          originY + (x * sinRotation + raised * cosRotation) * scale];
      }

      context.clearRect(0, 0, width, height);
      const gradient = context.createLinearGradient(originX - radius, originY + radius, originX + radius, originY - radius);
      gradient.addColorStop(0, ink);
      gradient.addColorStop(0.6, highlight);
      gradient.addColorStop(1, ink);
      context.strokeStyle = gradient;
      context.lineWidth = 0.9;
      for (const [mesh, opacity] of [[strands, isDark ? 0.44 : 0.32], [ribs, isDark ? 0.32 : 0.24]] as const) {
        context.globalAlpha = opacity;
        for (const [first, ...remaining] of mesh) {
          context.beginPath();
          const [startX, startY] = project(first);
          context.moveTo(startX, startY);
          for (const point of remaining) {
            const [x, y] = project(point);
            context.lineTo(x, y);
          }
          context.stroke();
        }
      }
      context.globalAlpha = 0.8;
      context.fillStyle = highlight;
      for (const marker of markers) {
        const [x, y] = project(marker);
        context.fillRect(x, y, 1.4, 1.4);
      }
      context.globalAlpha = 1;
    }

    function resize() {
      if (!canvas || !context) return;
      ({ width, height } = canvas.getBoundingClientRect());
      const density = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      draw();
    }

    function tick(now: number) {
      if (!lastDraw || now - lastDraw >= 30) {
        if (lastDraw) phase.current += Math.min(now - lastDraw, 65) * 0.00027;
        lastDraw = now;
        draw();
      }
      frame = window.requestAnimationFrame(tick);
    }

    function schedule() {
      window.cancelAnimationFrame(frame);
      lastDraw = 0;
      if (!paused && !preference.matches && visible && !document.hidden) {
        frame = window.requestAnimationFrame(tick);
      }
    }

    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    const dimensions = new ResizeObserver(resize);
    visibility.observe(canvas);
    dimensions.observe(canvas);
    preference.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    resize();
    return () => {
      window.cancelAnimationFrame(frame);
      visibility.disconnect();
      dimensions.disconnect();
      preference.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [isDark, paused]);

  return <canvas className="xray-specimen-orbit" ref={canvasRef} aria-hidden="true" />;
}
