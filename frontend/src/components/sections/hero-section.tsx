import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowDown, ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EvidenceOrbit } from "@/components/sections/evidence-orbit";
import { moveXraySpotlight, resetXraySpotlight } from "@/lib/xray-motion";

const examples = [
  { type: "Field study", page: "06", title: "Street trees and pedestrian heat", context: "We compared adjacent shaded and unshaded street segments.", passage: "Tree-lined segments showed lower midday radiant exposure at pedestrian height." },
  { type: "Simulation", page: "09", title: "Reflective surfaces and street geometry", context: "We modeled different surfaces across the same street layout.", passage: "Surface cooling did not always reduce the heat experienced by pedestrians." },
  { type: "Limitations", page: "11", title: "Urban shade across seasons", context: "Observations covered shaded and unshaded routes.", passage: "The study lacked comparable nighttime readings for both routes." },
] as const;

export function HeroSection() {
  const hero = useRef<HTMLElement>(null);
  const [orbitPaused, setOrbitPaused] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);
  const example = examples[exampleIndex];
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const paperY = useTransform(scrollYProgress, [0, 1], [0, -22]);
  const beamY = useTransform(scrollYProgress, [0, 1], [0, -32]);

  return (
    <section className="xray-hero" ref={hero}>
      <div className="xray-hero-inner mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div>
          <p className="section-kicker">A research workspace</p>
          <h1 className="editorial-title">Read between<br className="hidden sm:block" /> the <em>lines.</em></h1>
          <p className="xray-hero-deck">Find relevant papers, see where the evidence runs thin, and trace a finding back to its source.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" asChild><Link to="/chat">Start research <ArrowUpRight aria-hidden="true" /></Link></Button>
            <a href="#how-it-works" className="xray-workflow-link">See how it works <ArrowDown aria-hidden="true" /></a>
          </div>
        </div>
        <figure className="xray-specimen xray-spotlight" onPointerMove={moveXraySpotlight} onPointerLeave={resetXraySpotlight}>
          <div className="xray-specimen-label"><ScanLine aria-hidden="true" /> Evidence preview <span>Illustrative sample</span></div>
          <EvidenceOrbit paused={orbitPaused} />
          <div className="xray-specimen-back" aria-hidden="true" />
          <motion.div className="xray-specimen-depth" style={reducedMotion ? undefined : { y: paperY }} aria-live="polite">
            <motion.div key={exampleIndex} className="xray-paper-turn"
              initial={reducedMotion ? false : { rotateY: -36, x: 12, opacity: 0 }}
              animate={{ rotateY: 0, x: 0, opacity: 1 }} transition={{ duration: 0.38 }}>
              <div className="xray-specimen-paper">
                <p>{example.type} / Page {example.page}</p>
                <strong>{example.title}</strong>
                <p>{example.context}</p>
                <mark>{example.passage}</mark>
              </div>
            </motion.div>
          </motion.div>
          <motion.div className="xray-specimen-beam" style={reducedMotion ? undefined : { y: beamY }} aria-hidden="true" />
          <figcaption>
            <div className="evidence-pagination" role="group" aria-label="Sample papers">
              <button className="orbit-control" type="button" aria-label="Previous sample paper"
                onClick={() => setExampleIndex((index) => (index + examples.length - 1) % examples.length)}><ChevronLeft aria-hidden="true" /></button>
              <span>Paper {exampleIndex + 1} of {examples.length}</span>
              <button className="orbit-control" type="button" aria-label="Next sample paper"
                onClick={() => setExampleIndex((index) => (index + 1) % examples.length)}><ChevronRight aria-hidden="true" /></button>
            </div>
            <button className="orbit-control" type="button"
              data-orbit-playback
              aria-label={orbitPaused ? "Play evidence ring" : "Pause evidence ring"}
              onClick={() => setOrbitPaused((paused) => !paused)}>
              {orbitPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            </button>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
