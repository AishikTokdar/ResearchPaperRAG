import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { ANALYSIS_STAGES, REPORT_SECTIONS } from "@/lib/analysis-progress";

const stageDetails = {
  prepare: ["Choose sources", "Choose and validate your sources", "Search six academic indexes or upload up to five PDFs. The app checks your selections before analysis starts.", "A research topic or PDFs", "A validated source set"],
  sources: ["Read papers", "Read the source documents", "The app reads uploaded PDFs or fetches available open-access papers. It keeps page and section information where available.", "Selected papers", "Text with source locations"],
  index: ["Build the index", "Split and index the text", "The app splits the text into overlapping passages and builds keyword and embedding indexes for the session.", "Extracted text", "A searchable passage index"],
  retrieve: ["Find evidence", "Retrieve relevant evidence", "Keyword search finds exact terms. Embedding search finds passages with similar meaning. The app combines the rankings to select report evidence.", "A topic and a passage index", "Relevant passages with source IDs"],
  generate: ["Write the report", "Draft the research report", `The model uses the retrieved passages to draft ${REPORT_SECTIONS.length} sections, including methods, contradictions, limitations, and research gaps.`, "Retrieved passages", "A draft report with citations"],
  verify: ["Check citations", "Check citations and finalize", "The app checks the report against the source evidence. You can review the citations, export the report, or ask a follow-up.", "Draft claims and cited passages", "A checked report"],
} as const satisfies Record<(typeof ANALYSIS_STAGES)[number]["id"], readonly string[]>;

export function ProjectWorkflow() {
  const [selected, setSelected] = useState(0);
  const [active, setActive] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const details = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const [, title, description, input, output] = stageDetails[ANALYSIS_STAGES[active].id];

  function inspect(index: number, announce = false) {
    setActive(index);
    if (announce) {
      const [, stageTitle, detail, stageInput, stageOutput] = stageDetails[ANALYSIS_STAGES[index].id];
      setAnnouncement(`${stageTitle}. ${detail} Input: ${stageInput}. Output: ${stageOutput}.`);
    }
  }

  return (
    <section className="xray-workflow" id="how-it-works" aria-labelledby="project-workflow-title">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="xray-workflow-heading">
          <div>
            <p className="section-kicker">Project workflow</p>
            <h2 id="project-workflow-title" className="editorial-title">From question to evidence.</h2>
          </div>
          <p>Hover, focus, or tap a stage to see what happens inside it.</p>
        </div>
        <ol className="xray-workflow-track" aria-label="Analysis stages">
          {ANALYSIS_STAGES.map(({ id }, index) => (
            <motion.li key={id} initial={reducedMotion ? false : { y: 8 }} whileInView={{ y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.25, delay: index * 0.045 }}>
              <button
                type="button"
                aria-pressed={selected === index}
                aria-controls="project-workflow-details"
                data-active={active === index}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") inspect(index);
                }}
                onFocus={() => inspect(index, true)}
                onClick={(event) => {
                  setSelected(index);
                  inspect(index, true);
                  if (event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType === "touch" &&
                      window.matchMedia("(max-width: 559px)").matches) {
                    details.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") inspect(selected, true);
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const buttons = event.currentTarget.closest("ol")?.querySelectorAll("button");
                  const direction = event.key === "ArrowRight" ? 1 : -1;
                  const next = (index + direction + ANALYSIS_STAGES.length) % ANALYSIS_STAGES.length;
                  buttons?.[next].focus();
                }}
              >
                <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <strong>{stageDetails[id][0]}</strong>
              </button>
            </motion.li>
          ))}
        </ol>
        <article ref={details} id="project-workflow-details" className="xray-workflow-details" aria-labelledby="project-workflow-stage">
          <motion.div key={active} initial={reducedMotion ? false : { opacity: 0.75, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
            <p className="section-kicker">Stage {active + 1} of {ANALYSIS_STAGES.length}</p>
            <h3 id="project-workflow-stage" className="editorial-title">{title}</h3>
            <p>{description}</p>
          </motion.div>
          <dl>
            <div><dt>Input</dt><dd>{input}</dd></div>
            <span className="workflow-transfer" aria-hidden="true">
              <motion.span key={active} initial={reducedMotion ? false : { rotateX: -65, opacity: 0.3 }}
                animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.28 }}>
                <ArrowDown className="h-3.5 w-3.5" />
              </motion.span>
            </span>
            <div><dt>Output</dt><dd>{output}</dd></div>
          </dl>
        </article>
        <p className="sr-only" role="status">{announcement}</p>
      </div>
    </section>
  );
}
