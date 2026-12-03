import { Link } from "react-router-dom";
import { ArrowUpRight, Github, Linkedin } from "lucide-react";
import {
  APP_CONFIG,
  NAV_LINKS,
  SOCIAL_LINKS,
} from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { MotionArtwork } from "./motion-artwork";
import type { PageScene } from "@/components/ui/global-background";

const nextSteps: Record<PageScene, { heading: string; description: string; href: string; label: string }> = {
  discovery: { heading: "Start with a question.", description: "Bring a research topic or upload the papers you want to compare.", href: "/chat", label: "Open research workspace" },
  workspace: { heading: "See how your report is made.", description: "Follow the six steps from choosing papers to checking the citations.", href: "/#how-it-works", label: "Explore the workflow" },
  status: { heading: "Back to your research.", description: "Search, select, and analyze papers in the workspace.", href: "/chat", label: "Return to workspace" },
  about: { heading: "Take a look behind the scenes.", description: "Explore how ResearchPaperRAG selects evidence and builds its reports.", href: "/#how-it-works", label: "Explore the workflow" },
  terms: { heading: "Questions about these terms?", description: "Find the project maintainer and links to the source repository.", href: "/about", label: "About the maintainer" },
};

export function Footer({ scene }: { scene: PageScene }) {
  const next = nextSteps[scene];
  return (
    <footer className="brand-footer mt-auto border-t border-zinc-200 dark:border-zinc-800 bg-[var(--bg-main)] transition-colors">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="site-logo">
                <img src="/logo.svg" alt="" className="h-full w-full object-contain" />
              </div>
              <span className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {APP_CONFIG.name}
              </span>
            </Link>
            <p className="max-w-sm text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {APP_CONFIG.description}
            </p>
            <div className="flex items-center gap-3 pt-2">
              <a
                href={SOCIAL_LINKS.github}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                aria-label="GitHub"
              >
                <Github className="h-4 w-4" />
              </a>
              <a
                href={SOCIAL_LINKS.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                aria-label="LinkedIn"
              >
                <Linkedin className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-500 mb-4">
              Navigation
            </h3>
            <ul className="space-y-2.5">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="text-sm text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-500 mb-4">
              Resources
            </h3>
            <ul className="space-y-2.5">
              <li><Link to="/api-status" className="site-text-link">API Status</Link></li>
              <li><Link to="/terms" className="site-text-link">Terms and Conditions</Link></li>
              <li><a href={SOCIAL_LINKS.repository} className="site-text-link" target="_blank" rel="noopener noreferrer">Source code</a></li>
            </ul>
          </div>
        </div>

        <div className="site-motion-finale">
          <div>
            <h2 className="editorial-title">{next.heading}</h2>
            <p>{next.description}</p>
            <Button asChild><Link to={next.href}>{next.label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link></Button>
          </div>
          <MotionArtwork scene={scene} size="wide" />
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] pt-6 text-xs text-[var(--text-muted)]">
          <span>&copy; {new Date().getFullYear()} {APP_CONFIG.author}</span>
          <a href={`${SOCIAL_LINKS.repository}/blob/HEAD/LICENSE`} className="site-text-link" target="_blank" rel="noopener noreferrer">MIT License</a>
        </div>
      </div>
    </footer>
  );
}
