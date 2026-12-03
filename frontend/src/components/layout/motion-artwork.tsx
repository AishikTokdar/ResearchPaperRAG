import { useRef, useState } from "react";
import { useInView } from "framer-motion";
import { Pause, Play } from "lucide-react";
import type { PageScene } from "@/components/ui/global-background";
import { moveXraySpotlight, resetXraySpotlight } from "@/lib/xray-motion";

function Artwork({ scene, sourceCount }: { scene: PageScene; sourceCount?: number }) {
  switch (scene) {
    case "discovery":
      return <div className="art-orbits"><i /><i /><i /><span /></div>;
    case "workspace":
      return <div className="art-stack" data-live-stack={sourceCount !== undefined}>
        {[0, 1, 2, 3, 4].slice(0, sourceCount === undefined ? 3 : Math.max(1, sourceCount)).map((index) => <i key={index} />)}<span />
      </div>;
    case "status":
      return <div className="art-signal"><i /><i /><i /><span /></div>;
    case "about":
      return <div className="art-constellation"><i /><i /><i /><span /></div>;
    case "terms":
      return <div className="art-folio"><i /><i /><span /></div>;
  }
}

type MotionArtworkProps = {
  scene: PageScene;
  size?: "compact" | "wide";
  sourceCount?: number;
  highlight?: number;
  signal?: "ready" | "checking" | "offline";
};

export function MotionArtwork({ scene, size = "compact", sourceCount, highlight, signal }: MotionArtworkProps) {
  const figure = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const visible = useInView(figure, { amount: 0.16 });
  const controlLabel = `${paused ? "Play" : "Pause"} ${size === "wide" ? "footer" : "page"} illustration`;

  return (
    <div className="site-motion" ref={figure} data-art={scene} data-size={size} data-highlight={highlight} data-signal={signal}
      data-playing={visible && !paused && signal !== "offline"}
      onPointerMove={moveXraySpotlight} onPointerLeave={resetXraySpotlight}>
      <div className="site-motion-grid" aria-hidden="true" />
      <div className="site-motion-drawing" aria-hidden="true"><Artwork scene={scene} sourceCount={sourceCount} /></div>
      {signal !== "offline" && <button type="button" className="site-motion-control"
        aria-label={controlLabel}
        title={controlLabel}
        onClick={() => setPaused((value) => !value)}>
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>}
    </div>
  );
}
