import * as React from "react";
import { motion, MotionConfig, useReducedMotion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";
import { Header } from "./header";
import { Footer } from "./footer";
import { PageBackdrop, type PageScene } from "@/components/ui/global-background";

export interface PageWrapperProps {
  children: React.ReactNode;
  title?: string;
  scene: PageScene;
  showFooter?: boolean;
  className?: string;
  noAnimation?: boolean;
  clipHorizontal?: boolean;
}

const pageVariants: Variants = {
  initial: {
    opacity: 0,
    y: 10,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.25,
      ease: "easeOut",
    },
  },
  exit: {
    opacity: 0,
    y: -10,
    transition: {
      duration: 0.15,
    },
  },
};

export function PageWrapper({
  children,
  title,
  scene,
  showFooter = true,
  className,
  noAnimation = false,
  clipHorizontal = true,
}: PageWrapperProps) {
  const reducedMotion = useReducedMotion();
  React.useEffect(() => {
    document.title = title ? `${title} | ResearchPaperRAG` : "ResearchPaperRAG | Research and citation workspace";
  }, [title]);
  const content = (
    <main id="main-content" tabIndex={-1} className={cn("flex-1 min-h-0", className)}>{children}</main>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-page-scene={scene}
        onPointerMove={(event) => {
          if (reducedMotion || event.pointerType === "touch") return;
          const horizontal = (event.clientX / window.innerWidth - 0.5) * 54;
          const vertical = (event.clientY / window.innerHeight - 0.5) * 36;
          event.currentTarget.style.setProperty("--scene-x", `${horizontal}px`);
          event.currentTarget.style.setProperty("--scene-y", `${vertical}px`);
        }}
        onPointerLeave={(event) => {
          event.currentTarget.style.removeProperty("--scene-x");
          event.currentTarget.style.removeProperty("--scene-y");
        }}
        className={cn(
          "min-h-screen w-full flex flex-col relative app-shell text-zinc-900 dark:text-zinc-100 transition-colors duration-250",
          clipHorizontal ? "overflow-x-clip" : "overflow-x-visible",
        )}
      >
        <PageBackdrop scene={scene} />
        <a href="#main-content" className="skip-link">Skip to content</a>
        <Header />

        {noAnimation || reducedMotion ? (
          content
        ) : (
          <motion.div
            className="flex-1 min-h-0 flex flex-col"
            initial="initial"
            animate="animate"
            exit="exit"
            variants={pageVariants}
          >
            {content}
          </motion.div>
        )}

        {showFooter && <Footer scene={scene} />}
      </div>
    </MotionConfig>
  );
}

export interface SectionWrapperProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export function SectionWrapper({
  children,
  className,
  id,
}: SectionWrapperProps) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.section
      initial={reducedMotion ? false : { opacity: 0 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.03 }}
      transition={{ duration: reducedMotion ? 0 : 0.2, ease: "easeOut" }}
      id={id}
      className={cn(
        "w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16",
        className,
      )}
    >
      {children}
    </motion.section>
  );
}
