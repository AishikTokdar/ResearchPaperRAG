import { stripProcessingNotices } from "@/lib/processing-notices";
import * as React from "react";
import { Download, FileText, FileCode, Printer, ExternalLink, Copy, Check, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { moveXraySpotlight, resetXraySpotlight } from "@/lib/xray-motion";

interface ReportCitation {
  label: string;
  url: string;
}

const CitationInspectorContext = React.createContext<{
  selected: ReportCitation | null;
  inspect: (citation: ReportCitation, trigger: HTMLButtonElement) => void;
} | null>(null);
const citationLabelPattern = /^Source (\d+)(?:, p\. (\d+))?$/i;

interface ReportRendererProps {
  report: string;
  topic: string;
}

function reportToPlainText(markdown: string, topic: string): string {
  const urls: string[] = [];
  const text = sanitizeReportMarkdown(markdown)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_match, label, url) => {
      urls.push(url);
      return `${label} (REPORTURL${urls.length - 1}TOKEN)`;
    })
    .split("\n")
    .filter(line => !/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line))
    .map(line => {
      if (line.trim().startsWith("|")) {
        return line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/)
          .map(cell => cell.trim().replace(/\\\|/g, "|")).join("    ");
      }
      return line.replace(/^\s*#{1,6}\s+/, "").replace(/^\s*>\s?/, "")
        .replace(/^\s*[-*•]\s+/, "  ");
    })
    .join("\n")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/REPORTURL(\d+)TOKEN/g, (_match, index) => urls[Number(index)])
    .replace(/\n{3,}/g, "\n\n").trim();
  return `RESEARCH ANALYSIS & GAP REPORT\nTopic: ${topic}\n\n${text}\n`;
}

function getReportFilename(topic: string, ext: string): string {
  const cleanTopic = (topic || "research")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_-]/g, "")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 60);

  return `${cleanTopic}_gap_report.${ext}`;
}

export function ReportRenderer({ report: rawReport, topic }: ReportRendererProps) {
  const report = sanitizeReportMarkdown(rawReport);
  const [copiedFull, setCopiedFull] = React.useState(false);
  const [citation, setCitation] = React.useState<ReportCitation | null>(null);
  const citationPanel = React.useRef<HTMLElement>(null);
  const citationTrigger = React.useRef<HTMLButtonElement | null>(null);
  const sourceEntries = report.match(/^##[ \t]+Sources[ \t]*\r?\n([\s\S]*)/im)?.[1] ?? "";
  const source = citation && /^Source (\d+)/i.exec(citation.label)?.[1];
  const sourceTitle = source && Array.from(sourceEntries.matchAll(/^\s*-\s+\*\*Source (\d+):\*\*\s*\[([^\]\n]+)\]\(([^\s)]+)\)/gm))
    .find((entry) => entry[1] === source && normalizeUrl(entry[3]) === citation?.url)?.[2];
  const location = citation && citationLabelPattern.exec(citation.label)?.[2];

  function openCitation(next: ReportCitation, trigger: HTMLButtonElement) {
    citationTrigger.current = trigger;
    setCitation(next);
    window.requestAnimationFrame(() => {
      const panel = citationPanel.current;
      panel?.focus({ preventScroll: true });
      if (panel && !window.matchMedia("(min-width: 1440px)").matches) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
      }
    });
  }

  const handleCopyFullReport = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopiedFull(true);
      toast.success("Full gap analysis report copied to clipboard!");
      setTimeout(() => setCopiedFull(false), 2000);
    } catch {
      toast.error("Failed to copy report to clipboard.");
    }
  };

  const handleDownloadMd = () => {
    const cleanedMd = report.replace(/\[\*\*([^*]+)\*\*\]/g, "[$1]");
    const blob = new Blob([cleanedMd], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = getReportFilename(topic, "md");
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([reportToPlainText(report, topic)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = getReportFilename(topic, "txt");
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    const parsedHtml = await renderMarkdownToHtmlString(report);
    const safeTopic = topic.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
    const container = document.createElement("div");
    container.className = "report-pdf-export";
    container.style.padding = "24px";
    container.style.maxWidth = "800px";
    container.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    container.style.color = "#1f2937";
    container.style.backgroundColor = "#ffffff";
    container.style.lineHeight = "1.65";

    container.innerHTML = `
      <style>
        .report-pdf-export, .report-pdf-export * { color: #1f2937 !important; box-shadow: none !important; }
        .report-pdf-export * { background: transparent !important; }
        .report-pdf-export { background: #ffffff !important; width: 680px; max-width: none !important; font-size: 12px; }
        .report-pdf-export h2 { font-size: 16px; margin: 20px 0 10px; break-after: avoid; page-break-after: avoid; }
        .report-pdf-export h3 { font-size: 14px; margin: 14px 0 8px; break-after: avoid; page-break-after: avoid; }
        .report-pdf-export p, .report-pdf-export li { line-height: 1.6; overflow-wrap: anywhere; break-inside: avoid; page-break-inside: avoid; }
        .report-pdf-export p:has(> strong:only-child) { break-after: avoid; page-break-after: avoid; }
        .report-pdf-export a { color: #1e40af !important; display: inline !important; overflow-wrap: anywhere; }
        .report-pdf-export svg { display: none !important; }
        .report-pdf-export table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 11px; }
        .report-pdf-export th, .report-pdf-export td { border: 1px solid #cbd5e1; padding: 8px; vertical-align: top; overflow-wrap: anywhere; }
        .report-pdf-export th { background: #f1f5f9 !important; }
        .report-pdf-export tr { break-inside: avoid; page-break-inside: avoid; }
        .report-pdf-export thead { display: table-header-group; }
        .report-pdf-export .overflow-x-auto { overflow: visible !important; }
      </style>
      <div style="border-bottom: 3px solid #4f46e5; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div>
          <h1 style="font-size: 20px; font-weight: 800; color: #111827; margin: 0 0 4px 0;">Research Analysis & Gap Report</h1>
          <div style="font-size: 13px; color: #4f46e5; font-weight: 600;">Topic: ${safeTopic}</div>
        </div>
        <div style="font-size: 10.5px; color: #6b7280; font-weight: 500;">AI Research Synthesis</div>
      </div>
      <div>${parsedHtml}</div>
      <div style="margin-top: 32px; border-top: 1px solid #e5e7eb; padding-top: 10px; font-size: 10.5px; color: #6b7280; display: flex; justify-content: space-between; align-items: center;">
        <span style="font-weight: 500; color: #4b5563;">Research Analysis & Gap Report • ${safeTopic}</span>
        <span style="background: #eef2ff; color: #4f46e5; padding: 2px 8px; border-radius: 10px; font-weight: 600; font-size: 10px; border: 1px solid #c7d2fe;">Interactive PDF</span>
      </div>
    `;

    document.body.appendChild(container);

    for (const heading of container.querySelectorAll("h2, h3")) {
      const first = heading.nextElementSibling;
      if (!first?.matches("p, table, .overflow-x-auto")) continue;
      const next = first.nextElementSibling;
      const group = document.createElement("div");
      group.style.breakInside = "avoid";
      group.style.pageBreakInside = "avoid";
      heading.before(group);
      group.append(heading, first);
      if (first.querySelector("strong:only-child") && next?.matches("p")) group.append(next);
    }

    for (const label of container.querySelectorAll("p")) {
      if (label.parentElement?.style.breakInside === "avoid") continue;
      if (!label.matches("p:has(> strong:only-child)") || !label.nextElementSibling?.matches("p")) continue;
      const next = label.nextElementSibling;
      const group = document.createElement("div");
      group.style.breakInside = "avoid";
      group.style.pageBreakInside = "avoid";
      label.before(group);
      group.append(label, next);
    }

    const opt = {
      margin: [12, 12, 15, 12] as [number, number, number, number],
      filename: getReportFilename(topic, "pdf"),
      image: { type: "jpeg" as const, quality: 0.98 },
      pagebreak: { mode: ["css", "legacy"], avoid: ["tr", "h2", "h3", "p", "li"] },
      enableLinks: true,
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: "mm" as const, format: "a4" as const, orientation: "portrait" as const },
    };

    try {
      const { default: html2pdf } = await import("html2pdf.js");
      await html2pdf().set(opt).from(container).save();
      toast.success("PDF report downloaded with clickable links.");
    } catch {
      const printWin = window.open("", "_blank", "width=900,height=1000");
      if (printWin) {
        printWin.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Research Analysis & Gap Report - ${safeTopic}</title>
              <style>
                body { font-family: sans-serif; padding: 20px; color: #1f2937; }
                a { color: #4f46e5; text-decoration: underline; }
                table { width: 100%; border-collapse: collapse; table-layout: fixed; }
                th, td { border: 1px solid #cbd5e1; padding: 8px; overflow-wrap: anywhere; vertical-align: top; }
                tr { break-inside: avoid; } h2, h3 { break-after: avoid; }
                svg { display: none; }
              </style>
            </head>
            <body>
              <div style="border-bottom: 2px solid #4f46e5; padding-bottom: 10px; margin-bottom: 20px;">
                <h1>Research Analysis & Gap Report</h1>
                <div>Topic: ${safeTopic}</div>
              </div>
              <div>${parsedHtml}</div>
              <script>window.onload = function() { window.print(); }</script>
            </body>
          </html>
        `);
        printWin.document.close();
      } else {
        toast.error("PDF export failed and the print window was blocked. Please allow pop-ups and retry.");
      }
    } finally {
      if (document.body.contains(container)) {
        document.body.removeChild(container);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <p className="section-kicker">Research report</p>
          <h2 className="editorial-title mt-2 text-3xl sm:text-4xl">{topic}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopyFullReport} className="gap-1.5 text-xs">
            {copiedFull ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[2.5]" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" /> Copy Full Report
              </>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadMd} aria-label="Download Markdown report" className="gap-1.5 text-xs">
            <FileCode className="w-3.5 h-3.5" /> .md
          </Button>
          <Button variant="outline" size="sm" onClick={handleDownloadTxt} aria-label="Download text report" className="gap-1.5 text-xs">
            <Download className="w-3.5 h-3.5" /> .txt
          </Button>
          <Button variant="default" size="sm" onClick={handleDownloadPdf} aria-label="Download PDF report" className="gap-1.5 text-xs font-semibold">
            <Printer className="w-3.5 h-3.5" /> .pdf
          </Button>
        </div>
      </div>

      <div className="xray-report-layout">
        <aside ref={citationPanel} id="report-source-inspector" tabIndex={-1}
          aria-labelledby="report-source-inspector-label" className="xray-citation-panel xray-spotlight"
          onPointerMove={moveXraySpotlight} onPointerLeave={resetXraySpotlight}>
          <p id="report-source-inspector-label" className="section-kicker"><FileText aria-hidden="true" className="h-4 w-4" /> Source inspector</p>
          <div className="citation-paper-stage" aria-live="polite">
            <div key={citation ? `${citation.label}:${citation.url}` : "empty"} className="xray-citation-paper" data-inspecting={!!citation}>
              {citation ? (
                <>
                  <p>{location ? `Source ${source} / Page ${location}` : citation.label}</p>
                  <h3>{sourceTitle || citation.label}</h3>
                  {citation.url ? (
                    <a href={citation.url} target="_blank" rel="noopener noreferrer" className="xray-citation-link">Open source <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /></a>
                  ) : <p>Uploaded PDF</p>}
                </>
              ) : <p>Select a citation in the report to inspect its source.</p>}
            </div>
          </div>
          {citation && <button type="button" className="xray-workflow-link" onClick={() => citationTrigger.current?.focus()}>Back to citation</button>}
        </aside>
        <div className="min-w-0 space-y-6">
          <CitationInspectorContext.Provider value={{ selected: citation, inspect: openCitation }}>
            <ReportSectionsRenderer report={report} />
          </CitationInspectorContext.Provider>
        </div>
      </div>
    </div>
  );
}

export function sanitizeReportMarkdown(raw: string): string {
  if (!raw) return "";
  raw = raw.replace(/General guidance\s*\(not findings from the selected papers\)/gi, "General guidance");

  let cleaned = stripProcessingNotices(raw);

  cleaned = cleaned.replace(/【/g, "[").replace(/】/g, "]");

  cleaned = cleaned.replace(
    /(^|\n)(\s*[-*•]\s*)(?:(?:Source\s+)?P\d+(?:\s*[/,-]\s*(?:P\d+|E\d+))*\s*[:\-–—]?\s*)(?:\(([^)\n]+)\)|([^\n–—:-]+[:\-–—]))/gi,
    (_m, p1, p2, p3, p4) => {
      const title = (p3 || p4 || "").trim();
      if (!title) return `${p1}${p2}`;
      if (title.startsWith("**") && title.endsWith("**")) return `${p1}${p2}${title}`;
      return `${p1}${p2}**${title}**`;
    }
  );
  cleaned = cleaned.replace(/\b(?:Source\s+)?P\d+\s*(?:[/,-]\s*(?:P\d+|E\d+))*\s*[:\-–—]?\s*(?=\()/gi, "");
  cleaned = cleaned.replace(/\bP\d+\s*[/,-]\s*(?:P\d+|E\d+)\b/gi, "");
  cleaned = cleaned.replace(/(^|\n)(\s*[-*•]\s*)(?:Source\s+)?P\d+\s*[:\-–—]\s*/gi, "$1$2");

  cleaned = cleaned.replace(/(\[[^\]]+\](?:\([^)]+\))?)\s+([.,;:!?])/g, "$1$2");

  cleaned = cleaned.replace(/(\[[^\]]+\]\([^)]+\))(?:\s*\1)+/g, "$1");
  cleaned = cleaned.replace(/(\]\([^)]+\))(?=\[)/g, "$1 ");

  cleaned = cleaned.replace(/```+\s*(###?\s+[^\n]+)/g, "\n\n$1");

  const preserveTableSeparator = (line: string) => /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line) ? line : "";
  cleaned = cleaned.replace(/^\s*(?:```\s*)?[+•|]?\s*[-+=]{3,}.*$/gm, preserveTableSeparator);
  cleaned = cleaned.replace(/^\s*[+•|]\s*[-+=]{3,}.*$/gm, preserveTableSeparator);

  cleaned = cleaned.replace(/^\s*```[a-zA-Z]*\s*$/gm, "");

  cleaned = cleaned.replace(/^###?\s*(\d+\.\s+[^\n]+?):?\s*$/gm, "## $1");
  cleaned = cleaned.replace(/^\*\*\s*(\d+\.\s+[^*]+)\s*\*\*:?\s*$/gm, "## $1");

  cleaned = cleaned.replace(/([^\n])\n(###?\s+)/g, "$1\n\n$2");
  cleaned = cleaned.replace(/(###?\s+[^\n]+)\n([^\n#])/g, "$1\n\n$2");

  cleaned = cleaned.replace(/\n{3,}/g, "\n\n");

  return cleaned.trim();
}

function ReportSectionsRenderer({ report }: { report: string }) {
  const sanitized = sanitizeReportMarkdown(report);
  let cleanedReport = sanitized.replace(/^#\s+[^\n]+\n*/m, "").trim();
  cleanedReport = cleanedReport.replace(/^(---|---|\|--+)\s*\n*/m, "").trim();

  const rawSections = cleanedReport.split(/(?=\n##\s|^##\s)/g);

  return (
    <div className="space-y-6">
      {rawSections.map((sec, idx) => {
        const trimmed = sec.trim();
        if (!trimmed) return null;

        const matchH2 = trimmed.match(/^##\s*(.+)$/m);
        const sectionTitle = matchH2 ? matchH2[1].replace(/#+\s?/, "").trim() : null;

        const sectionContent = matchH2 ? trimmed.replace(/^##\s*.+$/m, "").trim() : trimmed;

        const cleanContent = sectionContent.replace(/^(---|---|\|--+)\s*\n*/g, "").trim();
        if (!cleanContent) return null;

        return (
          <ReportSectionCard key={idx} sectionTitle={sectionTitle} cleanContent={cleanContent} />
        );
      })}
    </div>
  );
}

function ReportSectionCard({ sectionTitle, cleanContent }: { sectionTitle: string | null; cleanContent: string }) {
  const [copied, setCopied] = React.useState(false);

  const isNotice = cleanContent.startsWith(">") || cleanContent.includes("[NOTICE]");
  const isFallbackAlert = cleanContent.includes("[FALLBACK ALERT]") || cleanContent.includes("[PROVIDER API KEY WARNING]") || cleanContent.includes("[API KEY WARNING]");
  const isExhaustedAlert = cleanContent.includes("[ALL MODELS EXHAUSTED]") || cleanContent.startsWith("Error generating research gap report:");

  if ((isNotice || isFallbackAlert || isExhaustedAlert) && !sectionTitle) {
    let alertMessage = cleanContent
      .replace(/^>\s*/gm, "")
      .replace(/\[(NOTICE|FALLBACK ALERT|PROVIDER API KEY WARNING|API KEY WARNING|ALL MODELS EXHAUSTED)\]/g, "")
      .trim();

    if (cleanContent.startsWith("Error generating research gap report:")) {
      alertMessage = "The available AI providers hit a rate or token limit.\n\nCheck your Gemini, Groq, or OpenRouter credentials in `backend/.env` and your quota in the provider dashboard, or retry with fewer papers.";
    }

    return (
      <div className={`p-4.5 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-3 shadow-xs border ${isExhaustedAlert
          ? "bg-red-500/10 border-red-500/30 text-red-900 dark:text-red-200"
          : "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200"
        }`}>
        <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${isExhaustedAlert ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`} />
        <div className="flex-1 leading-relaxed">
          <FormattedBlock text={alertMessage} />
        </div>
      </div>
    );
  }

  const handleCopySection = async () => {
    const textToCopy = sectionTitle ? `## ${sectionTitle}\n\n${cleanContent}` : cleanContent;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success(`Copied "${sectionTitle || "Section"}" to clipboard!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy section.");
    }
  };

  return (
    <div className="report-section border-t border-[var(--border-color)] pt-6 space-y-4 relative group">
      {sectionTitle ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {sectionTitle}
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopySection}
            className="h-9 px-2.5 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 flex items-center gap-1.5 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
            title="Copy section text"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[2.5]" />
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300" />
                <span>Copy Section</span>
              </>
            )}
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopySection}
            className="h-9 px-2.5 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 flex items-center gap-1.5 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
            title="Copy section text"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[2.5]" />
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300" />
                <span>Copy Section</span>
              </>
            )}
          </Button>
        </div>
      )}
      <FormattedBlock text={cleanContent} />
    </div>
  );
}

export function FormattedBlock({ text }: { text: string }) {
  if (!text) return null;

  const lines = stripProcessingNotices(text).split("\n");
  const tableLines: string[] = [];
  const contentBlocks: { type: "text" | "table"; content: string }[] = [];

  let inTable = false;
  let currentTextBuffer: string[] = [];

  for (const [lineIndex, line] of lines.entries()) {
    const trimmedLine = line.trim();
    if (trimmedLine.match(/^(---|---|\|--+|\*\*\*)$/)) {
      continue;
    }

    if (trimmedLine.startsWith("|")) {
      if (!inTable) {
        inTable = true;
        if (currentTextBuffer.length > 0) {
          contentBlocks.push({ type: "text", content: currentTextBuffer.join("\n") });
          currentTextBuffer = [];
        }
      }
      tableLines.push(line);
    } else {
      if (inTable) {
        inTable = false;
        if (tableLines.length > 0) {
          contentBlocks.push({ type: "table", content: tableLines.join("\n") });
          tableLines.length = 0;
        }
      }
      const startsList = (value: string) => /^(?:[-*•]\s|\d+\.\s)/.test(value.trimStart());
      const flushText = () => {
        if (currentTextBuffer.length) contentBlocks.push({ type: "text", content: currentTextBuffer.join("\n") });
        currentTextBuffer = [];
      };
      if (!trimmedLine) {
        if (!(startsList(currentTextBuffer[0] || "") && startsList(lines[lineIndex + 1] || ""))) flushText();
      } else {
        if (startsList(line) && currentTextBuffer.length && !startsList(currentTextBuffer[0])) flushText();
        currentTextBuffer.push(line);
      }
    }
  }

  if (inTable && tableLines.length > 0) {
    contentBlocks.push({ type: "table", content: tableLines.join("\n") });
  } else if (currentTextBuffer.length > 0) {
    contentBlocks.push({ type: "text", content: currentTextBuffer.join("\n") });
  }

  return (
    <div className="space-y-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
      {contentBlocks.map((block, i) => {
        if (block.type === "table") {
          return <TableRenderer key={i} tableMarkdown={block.content} />;
        }

        const blockText = block.content;

        const hasNumberedList = /^\d+\.\s/m.test(blockText);
        const hasBulletList = /^[-*•]\s/m.test(blockText);

        if (hasNumberedList) {
          const rawItems = blockText
            .split(/\n(?=\d+\.\s)/)
            .map((s) => s.trim())
            .filter(Boolean);
          return (
            <ol key={i} className="space-y-3 pl-5 list-decimal marker:text-indigo-400 marker:font-semibold">
              {rawItems.map((rawItem, itemIdx) => {
                const cleaned = rawItem.replace(/^\d+\.\s+/, "").trim();
                return (
                  <li key={itemIdx} className="leading-relaxed pl-1">
                    <RichInlineText text={cleaned} />
                  </li>
                );
              })}
            </ol>
          );
        }

        if (hasBulletList) {
          const rawItems = blockText
            .split(/\n(?=[-*•]\s)/)
            .map((s) => s.trim())
            .filter(Boolean);
          return (
            <ul key={i} className="space-y-1.5 pl-4 list-disc marker:text-zinc-400">
              {rawItems.map((rawItem, itemIdx) => {
                const cleaned = rawItem.replace(/^[-*•]\s+/, "").trim();
                return (
                  <li key={itemIdx} className="leading-relaxed">
                    <RichInlineText text={cleaned} />
                  </li>
                );
              })}
            </ul>
          );
        }

        const paragraphs = blockText.split("\n\n");
        return (
          <React.Fragment key={i}>
            {paragraphs.map((p, pIdx) => {
              const cleanP = p.trim();
              if (!cleanP) return null;
              if (cleanP.match(/^(---|---| -{3,}|\|--+|\*\*\*)$/)) return null;

              const isFallbackAlert = cleanP.includes("[FALLBACK ALERT]");
              const isExhaustedAlert = cleanP.includes("[ALL MODELS EXHAUSTED]");
              const isCallout = cleanP.startsWith(">") || isFallbackAlert || isExhaustedAlert;

              if (isCallout) {
                const alertText = cleanP
                  .replace(/^>\s*/gm, "")
                  .replace(/\[(FALLBACK ALERT|ALL MODELS EXHAUSTED|NOTICE)\]/g, "")
                  .trim();

                return (
                  <div
                    key={pIdx}
                    className={`my-2 p-3 rounded-xl text-xs font-medium flex items-start gap-2.5 border ${isExhaustedAlert
                        ? "bg-red-500/10 border-red-500/30 text-red-900 dark:text-red-200"
                        : "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200"
                      }`}
                  >
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${isExhaustedAlert ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`} />
                    <div className="flex-1 leading-relaxed">
                      <RichInlineText text={alertText.replace(/\n/g, " ")} />
                    </div>
                  </div>
                );
              }

              if (/^#{1,3}\s/.test(cleanP)) {
                const Heading = cleanP.startsWith("### ") ? "h3" : "h2";
                return (
                  <Heading key={pIdx} className="text-xs sm:text-sm font-bold text-indigo-600 dark:text-indigo-400 mt-4 mb-1.5 tracking-tight flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 inline-block"></span>
                    <RichInlineText text={cleanP.replace(/^#{1,3}\s+/, "")} />
                  </Heading>
                );
              }

              return (
                <p key={pIdx} className="leading-relaxed">
                  <RichInlineText text={cleanP.replace(/\n/g, " ")} />
                </p>
              );

            })}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function TableRenderer({ tableMarkdown }: { tableMarkdown: string }) {
  const lines = tableMarkdown.split("\n").filter((l) => l.trim().startsWith("|"));
  if (lines.length === 0) return null;

  const headerLine = lines[0];
  const bodyLines = lines.slice(1).filter((l) => !l.includes("---"));

  const parseRow = (line: string) =>
    line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());

  const headers = parseRow(headerLine);

  return (
    <div className="overflow-x-auto my-3 rounded-xl border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-left text-xs border-collapse">
        <caption className="sr-only">Comparison from the research report</caption>
        <thead className="bg-indigo-50/60 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold border-b border-indigo-500/20">
          <tr>
            {headers.map((h, i) => (
              <th key={i} className="p-2.5 border-b border-zinc-200 dark:border-zinc-700">
                <RichInlineText text={h} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {bodyLines.map((rowLine, rIdx) => {
            const cells = parseRow(rowLine);
            return (
              <tr key={rIdx} className="hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50">
                {cells.map((cell, cIdx) => (
                  <td key={cIdx} className="p-2.5 align-top">
                    <RichInlineText text={cell} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (
    trimmed.startsWith("doi.org/") ||
    trimmed.startsWith("dx.doi.org/") ||
    trimmed.startsWith("arxiv.org/") ||
    trimmed.startsWith("www.") ||
    trimmed.startsWith("10.") ||
    trimmed.includes(".org/") ||
    trimmed.includes(".com/") ||
    trimmed.includes(".edu/") ||
    trimmed.includes(".pdf")
  ) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function RichInlineText({ text }: { text: string }) {
  const citationInspector = React.useContext(CitationInspectorContext);
  if (!text) return null;

  let cleaned = text.replace(/^#+\s*/, "");
  cleaned = cleaned.replace(/【/g, "[").replace(/】/g, "]");

  cleaned = cleaned.replace(/\b(?:Source\s+)?P\d+\s*(?:[/,-]\s*(?:P\d+|E\d+))*\s*[:\-–—]?\s*(?=\()/gi, "");
  cleaned = cleaned.replace(/\bP\d+\s*[/,-]\s*(?:P\d+|E\d+)\b/gi, "");
  cleaned = cleaned.replace(/\b(?:Source\s+)?P\d+\s*[:\-–—]\s*/gi, "");
  cleaned = cleaned.replace(/(\[[^\]]+\](?:\([^)]+\))?)\s+([.,;:!?])/g, "$1$2");
  cleaned = cleaned.replace(/(\[[^\]]+\]\([^)]+\))(?:\s+\1)+/g, "$1");

  cleaned = cleaned.replace(/\[\[([^\]]+)\]\(([^)]+)\)\s*\|\s*Chunk\s*\d+\]/gi, "[$1]($2)");
  cleaned = cleaned.replace(/\[\[([^\]]+)\]\(([^)]+)\)\s*\|\s*([^\]]+)\]/g, "[$1]($2)");
  cleaned = cleaned.replace(/\[\[([^\]]+)\]\(([^)]+)\)\]/g, "[$1]($2)");
  cleaned = cleaned.replace(/\[\*\*([^*]+)\*\*\]\(([^)]+)\)/g, "[$1]($2)");
  cleaned = cleaned.replace(/\s*\|\s*Chunk\s*\d+/gi, "");
  cleaned = cleaned.replace(/\s*\(\s*Chunk\s*\d+\s*\)/gi, "");
  cleaned = cleaned.replace(/\[\s*Chunk\s*\d+\s*\]/gi, "");

  const TOKEN_RE = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]|(<br\s*\/?>))/gi;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = TOKEN_RE.exec(cleaned)) !== null) {
    if (m.index > lastIndex) {
      parts.push(<span key={lastIndex}>{cleaned.slice(lastIndex, m.index)}</span>);
    }

    const full = m[0];
    const key = m.index;

    if (m[8] !== undefined) {
      parts.push(<br key={key} />);
    } else if (m[3] !== undefined) {
      const rawText = m[2].replace(/[*_]/g, "").trim();
      const rawUrl = m[3].trim();
      const finalUrl = normalizeUrl(rawUrl);
      const isHttpUrl = finalUrl.startsWith("http://") || finalUrl.startsWith("https://");

      if (isHttpUrl && citationInspector && citationLabelPattern.test(rawText)) {
        parts.push(
          <button type="button" key={key} aria-controls="report-source-inspector" className="xray-citation-trigger"
            aria-pressed={citationInspector.selected?.label === rawText && citationInspector.selected.url === finalUrl}
            onClick={(event) => citationInspector.inspect({ label: rawText, url: finalUrl }, event.currentTarget)}>
            {rawText}
          </button>
        );
      } else if (isHttpUrl) {
        parts.push(
          <a
            key={key}
            href={finalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline text-xs sm:text-sm underline decoration-indigo-300 dark:decoration-indigo-700 underline-offset-2 transition-colors mx-0.5 align-baseline"
            title={`Open paper: ${rawText}`}
          >
            {rawText} <ExternalLink className="w-3 h-3 inline shrink-0 text-indigo-500" />
          </a>
        );
      } else {
        parts.push(
          <span
            key={key}
            className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-sans text-xs font-medium mx-0.5 break-words align-baseline"
          >
            {rawText}
          </span>
        );
      }
    } else if (m[4] !== undefined) {
      parts.push(
        <strong key={key} className="font-semibold text-zinc-900 dark:text-zinc-100">
          <RichInlineText text={m[4]} />
        </strong>
      );
    } else if (m[5] !== undefined) {
      parts.push(
        <em key={key} className="italic text-zinc-700 dark:text-zinc-300">
          <RichInlineText text={m[5]} />
        </em>
      );
    } else if (m[6] !== undefined) {
      parts.push(
        <code key={key} className="px-1 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 font-mono text-xs text-indigo-600 dark:text-indigo-400">
          {m[6]}
        </code>
      );
    } else if (m[7] !== undefined && m[7].length > 1) {
      const upload = m[7].trim();
      if (citationInspector && /^.+\.pdf - Page [1-9]\d*$/i.test(upload)) {
        parts.push(
          <button type="button" key={key} aria-controls="report-source-inspector" className="xray-citation-trigger"
            aria-pressed={citationInspector.selected?.label === upload}
            onClick={(event) => citationInspector.inspect({ label: upload, url: "" }, event.currentTarget)}>
            {upload}
          </button>
        );
        lastIndex = m.index + full.length;
        continue;
      }
      const cleanCitationText = m[7].replace(/[*_]/g, "").trim();
      const isEvidenceId = /^E\d+$/i.test(cleanCitationText);
      parts.push(
        <span
          key={key}
          className={
            isEvidenceId
              ? "inline-flex items-center px-1.5 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 font-mono text-[10px] font-semibold tracking-tight mx-0.5 align-baseline"
              : "inline-flex items-center px-1.5 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-sans text-xs font-medium mx-0.5 break-words align-baseline"
          }
          title={isEvidenceId ? `Evidence Reference ${cleanCitationText}` : cleanCitationText}
        >
          {isEvidenceId ? `[Ref ${cleanCitationText}]` : cleanCitationText}
        </span>
      );
    } else {
      parts.push(<span key={key}>{full}</span>);
    }

    lastIndex = m.index + full.length;
  }

  if (lastIndex < cleaned.length) {
    parts.push(<span key={lastIndex + "end"}>{cleaned.slice(lastIndex)}</span>);
  }

  return <>{parts}</>;
}

async function renderMarkdownToHtmlString(markdown: string): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  return renderToStaticMarkup(<FormattedBlock text={sanitizeReportMarkdown(markdown)} />);
}
