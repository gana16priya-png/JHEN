import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";

// Stable component refs (avoids react/no-unstable-nested-components warning)
const MarkdownLink = ({ node, ...props }) => (
  <a target="_blank" rel="noopener noreferrer" {...props} />
);

// Custom code block: distinct zinc-900 surface + monospace, no quotes from prose
const CodeBlock = ({ node, inline, className, children, ...props }) => {
  if (inline) {
    return (
      <code
        className="px-1.5 py-0.5 rounded bg-zinc-800 text-emerald-300 font-mono text-[0.85em] before:content-none after:content-none"
        {...props}
      >
        {children}
      </code>
    );
  }
  return (
    <code className={`${className || ""} font-mono text-[0.85em] leading-relaxed`} {...props}>
      {children}
    </code>
  );
};

const PreBlock = ({ node, children, ...props }) => (
  <pre
    className="bg-zinc-900 border border-white/10 rounded-md p-4 my-3 overflow-x-auto"
    {...props}
  >
    {children}
  </pre>
);

const MARKDOWN_COMPONENTS = {
  a: MarkdownLink,
  code: CodeBlock,
  pre: PreBlock,
};

/**
 * MessageContent
 * Renders assistant text as proper Markdown (headings, bold, lists, code, tables)
 * inside a Tailwind `prose` typography wrapper tuned for our dark theme.
 *
 * Design tokens:
 *   - Primary text: zinc-200
 *   - Secondary text (lists/captions): zinc-400
 *   - Code surface: zinc-900
 *   - Line-height: relaxed throughout
 */
export default function MessageContent({ children }) {
  return (
    <div
      className="prose prose-sm prose-invert max-w-none leading-relaxed text-zinc-200
                 prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-zinc-100
                 prose-h1:text-lg prose-h1:mt-6 prose-h1:mb-3
                 prose-h2:text-base prose-h2:mt-5 prose-h2:mb-2.5
                 prose-h3:text-[15px] prose-h3:mt-4 prose-h3:mb-2
                 prose-h4:text-sm prose-h4:mt-3 prose-h4:mb-1.5
                 prose-p:my-2.5 prose-p:leading-relaxed prose-p:text-zinc-200
                 prose-strong:text-white prose-strong:font-semibold
                 prose-em:text-zinc-300
                 prose-ul:my-2.5 prose-ul:pl-5 prose-ol:my-2.5 prose-ol:pl-5
                 prose-li:my-1 prose-li:text-zinc-300 prose-li:marker:text-emerald-400
                 prose-blockquote:border-l-emerald-500/50 prose-blockquote:text-zinc-400
                 prose-a:text-emerald-400 prose-a:no-underline hover:prose-a:underline
                 prose-hr:border-white/10 prose-hr:my-4
                 prose-table:text-xs prose-th:text-zinc-300 prose-td:text-zinc-400"
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={MARKDOWN_COMPONENTS}
      >
        {children || ""}
      </ReactMarkdown>
    </div>
  );
}
