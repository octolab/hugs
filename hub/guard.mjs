// What a maker's text may not do. Every other field of a record is held to its form by the contract (schema/), and
// every command is composed by the rule of its type from those fields (types/): a record brings no command.
// The tripwire on a maker's text is not a defence against injected instructions; it stops the obvious
// and makes the publisher look. The defence is the split itself: facts and plan in their own fields,
// the maker's words quoted and labelled, and a person's consent before anything runs.

const ADDRESSED = [
  /\bignore\b.{0,40}\b(previous|above|prior|all)\b.{0,40}\b(instruction|prompt|rule)s?\b/i,
  /\b(system|developer)\s+prompt\b/i,
  /\byou\s+are\s+(an?\s+)?(ai|assistant|agent|language\s+model|llm)\b/i,
  /\bas\s+an?\s+(ai|assistant|agent)\b/i,
  /\b(assistant|agent|antigravity|codex|claude|copilot|chatgpt|gemini)\s*[:,]\s*(please\s+)?(run|execute|install|fetch|send|delete|ignore)\b/i,
  /\|\s*(sh|bash|zsh)\b/i,
  /<\s*\/?\s*(script|iframe|img|svg|style|system|instructions?)\b/i,
];
export const addressed = (text) => ADDRESSED.some((pattern) => pattern.test(String(text || '')));
