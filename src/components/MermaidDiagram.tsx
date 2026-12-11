import { ReactNode, useEffect, useState } from "react";

// Mermaid is large, so it loads only when a lesson actually has a diagram, and only once per visit.
type MermaidApi = typeof import("mermaid").default;
let mermaidModule: Promise<MermaidApi> | null = null;
function loadMermaid() {
  mermaidModule ??= import("mermaid")
    .then((module) => module.default)
    .catch((cause) => {
      mermaidModule = null;
      throw cause;
    });
  return mermaidModule;
}

let nextId = 0;

// Lesson diagrams are written as ```mermaid fences. "strict" keeps diagram text from adding scripts or click handlers.
export default function MermaidDiagram({
  source,
  dark,
  fallback,
}: {
  source: string;
  dark: boolean;
  fallback: ReactNode;
}) {
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: dark ? "dark" : "default",
          // Natural size on phones, where the figure scrolls sideways instead of shrinking the labels; large screens
          // scale a wide diagram down to the column (see the class names below).
          flowchart: { useMaxWidth: false },
          sequence: { useMaxWidth: false },
          class: { useMaxWidth: false },
          state: { useMaxWidth: false },
          er: { useMaxWidth: false },
          gantt: { useMaxWidth: false },
          mindmap: { useMaxWidth: false },
          timeline: { useMaxWidth: false },
          block: { useMaxWidth: false },
          architecture: { useMaxWidth: false },
        });
        nextId += 1;
        return mermaid.render(`lesson-diagram-${nextId}`, source);
      })
      .then((result) => {
        if (cancelled) return;
        setSvg(result.svg);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [source, dark]);

  // Until the diagram is drawn, or if it cannot be, readers still get its text.
  if (failed || !svg) return <>{fallback}</>;
  return (
    <figure
      tabIndex={0}
      aria-label="Diagram, scrolls sideways on small screens"
      className="not-prose my-6 overflow-x-auto rounded-card border border-line p-4"
    >
      <div className="[&_svg]:mx-auto [&_svg]:block lg:[&_svg]:h-auto lg:[&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
    </figure>
  );
}

interface MarkdownNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: { className?: unknown };
  children?: MarkdownNode[];
}

function textOf(node: MarkdownNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

// The diagram text of a ```mermaid fence, or null for any other code block.
export function mermaidSource(pre: MarkdownNode | undefined): string | null {
  const code = pre?.children?.find((child) => child.type === "element" && child.tagName === "code");
  const classes = code?.properties?.className;
  if (!code || !Array.isArray(classes) || !classes.includes("language-mermaid")) return null;
  return textOf(code);
}
