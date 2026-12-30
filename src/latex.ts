/** Reading the LaTeX out of a note, and reading what the LaTeX program says. Nothing here touches a file, so it is tested with plain Node.js. */

// A block may be empty: it then has no line between its fences
const FENCE = /^(`{3,}|~{3,})[ \t]*([^\n`]*)\n(?:([\s\S]*?)\n)??\1[ \t]*$/gm;

/**
 * The LaTeX document a note holds, or null when it holds none.
 *
 * A note keeps the document in a block of code, so that Obsidian shows it as
 * it is written. The first block that is marked as LaTeX, or that starts a
 * document, is the one. A note that is nothing but the document, without a
 * block around it, is taken whole, without its properties.
 */
export function latexOf(note: string): string | null {
  const text = note.replace(/\r\n/g, "\n");
  FENCE.lastIndex = 0;
  for (let block = FENCE.exec(text); block !== null; block = FENCE.exec(text)) {
    const kind = (block[2] ?? "").trim().toLowerCase();
    const body = block[3] ?? "";
    if (kind === "latex" || kind === "tex" || body.includes("\\documentclass")) {
      return body.trimEnd() + "\n";
    }
  }
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, "");
  return body.includes("\\documentclass") && !body.includes("```") ? body.trim() + "\n" : null;
}

/** True for a note that is named as a LaTeX document: `Name.tex.md` */
export function isLatexNote(path: string): boolean {
  return /\.tex\.md$/i.test(path);
}

/**
 * The place a note asks for its PDF with the property `pdf`, as it is
 * written there, or null when the note has no such property.
 */
export function askedPdfOf(note: string): string | null {
  const properties = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(note)?.[1];
  const line = properties === undefined ? null : /^pdf[ \t]*:[ \t]*(.*)$/m.exec(properties);
  const value = (line?.[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  return value === "" ? null : value;
}

/**
 * Where the PDF of a note is written, from the root of the vault.
 *
 * Told nothing, beside the note and under its name: `Folder/Resume.tex.md`
 * gives `Folder/Resume.pdf`. A note that asks for a place gets that one: a
 * path from the root of the vault, as `Resume.pdf` for the top of the vault
 * or `Papers/CV.pdf`. Null for a place that is not inside the vault, or
 * that is not a PDF: a build never writes over a file of another kind.
 *
 * @param asked what the property `pdf` of the note says: see `askedPdfOf`
 */
export function pdfPathOf(notePath: string, asked: string | null = null): string | null {
  if (asked === null) {
    return notePath.replace(/(\.tex)?\.md$/i, "") + ".pdf";
  }
  const path = asked.trim().replace(/^\/+/, "");
  if (path === "" || /[\\:*?"<>|]/.test(path) || /\p{Cc}/u.test(path) || !/\.pdf$/i.test(path)) {
    return null;
  }
  const parts = path.split("/");
  return parts.some((part) => part === "" || part === "." || part === ".." || part !== part.trim() || part.startsWith(".")) ? null : path;
}

/** The first line of an error: it starts with an exclamation mark, or with the file and the number of the line */
function isError(line: string): boolean {
  return line.startsWith("!") || /^([A-Za-z]:)?[^:]+\.\w+:\d+: /.test(line);
}

/**
 * What went wrong, from what the LaTeX program wrote: its errors, each with
 * the line of the document, which comes after what TeX has to say of the
 * error (`l.12 \nope`). The first few are enough to find the mistake.
 */
export function errorOf(log: string): string {
  const lines = log.replace(/\r\n/g, "\n").split("\n");
  const found: string[] = [];
  for (let at = 0; at < lines.length && found.length < 6; at++) {
    const line = lines[at] ?? "";
    if (isError(line) || (found.length > 0 && /^l\.\d+/.test(line))) {
      found.push(line.trim());
    }
  }
  if (found.length === 0 && lines.some((line) => line.startsWith("No pages of output"))) {
    return "The document has no pages: nothing in it is set on a page.";
  }
  return found.length > 0 ? found.join("\n") : lines.slice(-8).join("\n").trim();
}

/** The LaTeX programs a note may ask for. A note names a program, and never the place of one. */
const PROGRAMS = ["pdflatex", "xelatex", "lualatex"] as const;
export type Program = (typeof PROGRAMS)[number];

/**
 * The program a document asks for in a comment among its first lines, as
 * editors of LaTeX read it: `% !TEX program = xelatex`. Null when it asks
 * for none, or for one that is not known here.
 */
export function programOf(latex: string): Program | null {
  for (const line of latex.split("\n", 12)) {
    const asked = /^%\s*!TEX\s+(?:TS-)?program\s*=\s*(\S+)\s*$/i.exec(line.trim());
    if (asked !== null) {
      const name = (asked[1] ?? "").toLowerCase();
      return PROGRAMS.find((program) => program === name) ?? null;
    }
  }
  return null;
}

/** True when the LaTeX program says that it has to run once more, as for the outline of a PDF */
export function wantsAnotherRun(log: string): boolean {
  return /Rerun to get|Rerun LaTeX|rerunfilecheck.*has changed/i.test(log);
}
