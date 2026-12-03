import { useState } from "react";
import { ArrowUpRight, Github, Linkedin } from "lucide-react";
import { Link } from "react-router-dom";
import { PageWrapper, SectionWrapper } from "@/components/layout/page-wrapper";
import { MotionArtwork } from "@/components/layout/motion-artwork";
import { Button } from "@/components/ui/button";
import { APP_CONFIG, SOCIAL_LINKS } from "@/lib/constants";

const perspectives = [
  { name: "Purpose", title: "Make research easier to verify", body: "I built ResearchPaperRAG to help readers compare papers, find gaps, and follow the citations behind a finding. The workspace keeps discovery, analysis, and follow-up questions close to the source material." },
  { name: "How it works", title: "From selected papers to cited synthesis", body: "The app combines academic search and PDF uploads with keyword and embedding retrieval. It uses the retrieved passages to draft a structured report, then checks the citations against the available evidence." },
  { name: "Open source", title: "Inspect the project", body: "The repository includes the React frontend, FastAPI backend, retrieval pipeline, and deployment instructions. The code is released under the MIT License." },
] as const;

export function AboutPage() {
  const [active, setActive] = useState(0);
  const current = perspectives[active];
  return (
    <PageWrapper scene="about" title="About Aishik Tokdar">
      <SectionWrapper className="site-info-page">
        <div className="site-about-grid">
          <div>
            <p className="section-kicker">About Me</p>
            <h1 className="editorial-title site-page-title">{APP_CONFIG.author}</h1>
            <p className="site-page-deck">Creator of ResearchPaperRAG, an open-source workspace for exploring and comparing research papers.</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild><a href={SOCIAL_LINKS.github} target="_blank" rel="noopener noreferrer"><Github className="h-4 w-4" aria-hidden="true" /> GitHub <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a></Button>
              <Button variant="outline" asChild><a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noopener noreferrer"><Linkedin className="h-4 w-4" aria-hidden="true" /> LinkedIn</a></Button>
            </div>
          </div>
          <MotionArtwork scene="about" highlight={active} />
        </div>
        <section className="site-about-project" aria-labelledby="about-project-title">
          <h2 id="about-project-title" className="editorial-title text-3xl">Behind the project</h2>
          <div className="site-segments" role="group" aria-label="Project perspectives">
            {perspectives.map(({ name }, i) => <button key={name} type="button" aria-pressed={active === i} aria-controls="about-perspective" onClick={() => setActive(i)}>{name}</button>)}
          </div>
          <div id="about-perspective" className="site-detail-surface" aria-live="polite">
            <h3 className="editorial-title text-2xl">{current.title}</h3>
            <p>{current.body}</p>
            {active === 2 ? <a href={SOCIAL_LINKS.repository} className="site-text-link" target="_blank" rel="noopener noreferrer">Explore the repository ↗</a> :
              <Link className="site-text-link" to={active === 1 ? "/#how-it-works" : "/chat"}>{active === 1 ? "Explore the workflow" : "Open the workspace"} ↗</Link>}
          </div>
        </section>
      </SectionWrapper>
    </PageWrapper>
  );
}
