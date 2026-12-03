import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { SectionWrapper } from "@/components/layout/page-wrapper";
import { moveXraySpotlight, resetXraySpotlight } from "@/lib/xray-motion";

const capabilities = [
  { title: "Build a focused reading list", layers: ["Academic search", "Open papers", "Selected sources"], description: "Search arXiv, Crossref, Semantic Scholar, OpenAlex, PubMed, and DOAJ. Review recent results, open the original papers, and select up to five sources. You can also upload your own PDFs." },
  { title: "Read the connections", layers: ["Methods", "Findings", "Research gaps"], description: "Compare methods and findings across papers. The report brings together shared limitations, contradictions, and research gaps, with citations back to the available evidence." },
  { title: "Keep the work moving", layers: ["Review evidence", "Ask a follow-up", "Export the report"], description: "Watch the analysis progress, ask a follow-up question, and take the report into your own writing. Copy the full text or export a PDF, Markdown, or plain text file." },
] as const;

export function FeaturesSection() {
  const [active, setActive] = useState(0);
  const capability = capabilities[active];

  return (
    <SectionWrapper id="features" className="reading-capabilities">
      <div className="feature-explorer">
        <div>
          <p className="section-kicker">Working with your sources</p>
          <h2 className="editorial-title text-3xl sm:text-4xl">Less scattered reading.<br />More room to think.</h2>
          <div className="feature-options" role="group" aria-label="Research capabilities">
            {capabilities.map(({ title }, index) => (
              <button type="button" key={title} aria-pressed={active === index} aria-controls="feature-description"
                onClick={() => setActive(index)}>
                {title}
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
          <p id="feature-description" className="min-h-[4.5rem] text-sm leading-7 text-[var(--text-muted)]" aria-live="polite">{capability.description}</p>
        </div>
        <div className="feature-stage xray-spotlight" data-feature={active} aria-hidden="true"
          onPointerMove={moveXraySpotlight} onPointerLeave={resetXraySpotlight}>
          <div className="feature-scene">
            <div className="feature-orbit" />
            {capability.layers.map((label, index) => (
              <div className="feature-plane" key={index}>
                <span>{label}</span>
                <i /><i /><i />
              </div>
            ))}
          </div>
        </div>
      </div>
    </SectionWrapper>
  );
}
