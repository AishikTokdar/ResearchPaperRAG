import { useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, useScroll } from "framer-motion";
import { PageWrapper, SectionWrapper } from "@/components/layout/page-wrapper";
import { MotionArtwork } from "@/components/layout/motion-artwork";
import { SOCIAL_LINKS } from "@/lib/constants";

const sections = [
  { id: "use", title: "Using the service", body: "By using the hosted ResearchPaperRAG workspace, you agree to these terms. Use the service lawfully and respect its rate limits. Do not interfere with its operation or attempt to access anyone else’s session." },
  { id: "documents", title: "Documents and third-party sources", body: "Only submit documents and other material you have permission to share and process. The service processes your inputs to answer requests. Depending on the deployment and model you select, questions and relevant excerpts may be sent to a model provider. Third-party publications and services are subject to their own terms." },
  { id: "outputs", title: "Reports and AI output", body: "Generated reports and answers can contain errors, omissions, or incorrect citations. Check claims against the original papers before citing or relying on them, and follow the rules of your institution or publisher when using AI-assisted work." },
  { id: "availability", title: "Service availability", body: "The hosted service and its connected providers may change or become unavailable. The service is provided as available. These terms do not limit any rights that applicable law gives you." },
  { id: "license", title: "Open-source license", body: "The MIT License governs use and redistribution of the project’s source code. These website terms cover use of the hosted service. Rights in third-party papers remain with their respective holders." },
  { id: "contact", title: "Contact", body: "For questions about the project or these terms, contact its maintainer. Keep private documents and sensitive account information out of public issues." },
] as const;

export function TermsPage() {
  const { hash } = useLocation();
  const article = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: article, offset: ["start 0.25", "end 0.75"] });
  const activeIndex = sections.findIndex(({ id }) => hash === `#terms-${id}`);
  return (
    <PageWrapper scene="terms" title="Terms and Conditions">
      <SectionWrapper className="site-info-page">
        <header className="site-terms-intro mb-8">
          <div>
            <p className="section-kicker">Website terms</p>
            <h1 className="editorial-title site-page-title">Terms and Conditions</h1>
            <p className="site-page-deck">Terms for using the hosted ResearchPaperRAG workspace.</p>
          </div>
          <MotionArtwork scene="terms" highlight={activeIndex < 0 ? undefined : activeIndex} />
        </header>
        <div className="site-terms-layout">
          <nav className="site-terms-nav" aria-label="Terms contents">
            <h2>On this page</h2>
            <div className="terms-progress" aria-hidden="true"><motion.span style={{ scaleX: scrollYProgress }} /></div>
            {sections.map(({ id, title }) => <Link key={id} to={`#terms-${id}`} aria-current={hash === `#terms-${id}` ? "location" : undefined}>{title}</Link>)}
          </nav>
          <div className="site-terms-copy" ref={article}>
            {sections.map(({ id, title, body }) => (
              <section key={id} id={`terms-${id}`} aria-labelledby={`terms-heading-${id}`}>
                <h2 id={`terms-heading-${id}`} className="editorial-title text-2xl">{title}</h2>
                <p>{body}</p>
                {id === "license" && <a className="site-text-link" href={`${SOCIAL_LINKS.repository}/blob/HEAD/LICENSE`} target="_blank" rel="noopener noreferrer">Read the MIT License ↗</a>}
                {id === "contact" && <Link className="site-text-link" to="/about">About the maintainer ↗</Link>}
              </section>
            ))}
          </div>
        </div>
      </SectionWrapper>
    </PageWrapper>
  );
}
