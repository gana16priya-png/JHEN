// Prompt template library — user can insert any of these into the composer.
// Lightweight static catalog (no backend round-trip).
export const PROMPT_TEMPLATES = [
  {
    id: "summarize",
    label: "Summarize",
    icon: "📝",
    prompt: "Summarize the following in 3 bullet points:\n\n",
  },
  {
    id: "explain",
    label: "Explain like I'm 5",
    prompt: "Explain this concept like I'm 5 years old:\n\n",
  },
  {
    id: "translate",
    label: "Translate → Spanish",
    prompt: "Translate the following to Spanish, keeping the original tone:\n\n",
  },
  {
    id: "fix-grammar",
    label: "Fix grammar",
    prompt: "Fix the grammar and improve clarity. Return only the rewritten text:\n\n",
  },
  {
    id: "code-review",
    label: "Code review",
    prompt: "Review this code for bugs, edge cases, and style improvements:\n\n```\n\n```",
  },
  {
    id: "architect",
    label: "Architect a system",
    prompt:
      "Architect a production-ready system for the following requirement. Include components, data flow, and trade-offs:\n\n",
  },
  {
    id: "unit-tests",
    label: "Write unit tests",
    prompt: "Write thorough unit tests for the following code (jest/pytest as appropriate):\n\n```\n\n```",
  },
  {
    id: "regex",
    label: "Build a regex",
    prompt: "Write a regex that matches the following pattern, with examples:\n\n",
  },
];
