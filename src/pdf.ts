/** Comparing two PDFs, and reading how many pages one has. Nothing here touches a file, so it is tested with plain Node.js. */

import { inflateSync } from "node:zlib";

/** What a stream of a PDF holds, both as text of one character a byte, or null when it is not packed the usual way */
function unpacked(stream: string): string | null {
  try {
    return inflateSync(Buffer.from(stream, "latin1")).toString("latin1");
  } catch {
    return null;
  }
}

/**
 * A PDF as text of one character a byte, without what the LaTeX program
 * writes anew on every run: the time it was made, and the sign it makes of
 * that time.
 *
 * `xelatex` packs the time together with other objects. Such a pack is
 * opened, and its length left out, as is the table of where each object
 * starts: a pack with another time in it can be a few bytes longer.
 */
function withoutTimes(pdf: Uint8Array): string {
  return Buffer.from(pdf)
    .toString("latin1")
    .replace(/\/Type\s*\/(ObjStm|XRef)\b([^]*?)stream\r?\n([^]*?)endstream/g, (whole, type: string, about: string, stream: string) => {
      const held = type === "XRef" ? "" : unpacked(stream);
      return held === null ? whole : `/${type}${about.replace(/\/Length\s+\d+/, "")}${held}`;
    })
    .replace(/startxref\s+\d+/g, "startxref")
    .replace(/\/(CreationDate|ModDate)\s*\(D:[^)]*\)/g, "/$1()")
    .replace(/\/ID\s*\[\s*<[0-9A-Fa-f]*>\s*<[0-9A-Fa-f]*>\s*\]/g, "/ID[]");
}

/**
 * True when two PDFs are the same but for the time they were made.
 *
 * A PDF that is built again from the same LaTeX then is not written again:
 * a vault that is kept in version control or synced would otherwise get a
 * changed file with every build.
 */
export function samePdf(one: Uint8Array, other: Uint8Array): boolean {
  return withoutTimes(one) === withoutTimes(other);
}

/** How many pages the LaTeX program says it wrote, or null when it does not say */
export function pagesOf(log: string): number | null {
  const said = /Output written on [^\n]*?\((\d+) pages?/.exec(log.replace(/\r?\n/g, " "));
  return said === null ? null : Number(said[1]);
}
