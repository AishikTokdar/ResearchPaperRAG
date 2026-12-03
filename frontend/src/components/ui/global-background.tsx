import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";

export type PageScene = "discovery" | "workspace" | "status" | "about" | "terms";

export function PageBackdrop({ scene }: { scene: PageScene }) {
  const reducedMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const topOffset = useTransform(scrollY, [0, 1250], [0, -88]);
  const endOffset = useTransform(scrollY, [0, 1250], [24, -30]);

  return (
    <div className="page-backdrop" data-scene={scene} aria-hidden="true">
      <div className="page-backdrop-grid" />
      <motion.div className="page-backdrop-field page-backdrop-start" style={reducedMotion ? undefined : { y: topOffset }}>
        <div className="page-backdrop-art" />
      </motion.div>
      <motion.div className="page-backdrop-field page-backdrop-end" style={reducedMotion ? undefined : { y: endOffset }}>
        <div className="page-backdrop-art" />
      </motion.div>
    </div>
  );
}
