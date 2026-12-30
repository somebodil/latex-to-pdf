import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { compile, findProgram, MOST_RUNS, needsAlias } from "./compile.ts";

describe("needsAlias", () => {
  it("knows the folders TeX does not find by their path", () => {
    for (const folder of ["/a/b, c", "/a/{b}", "/a/b}", "/a/$HOME", "/a/b:c", "/a/b;c", "C:\\a, b", "C:/a/b;c"]) {
      assert.equal(needsAlias(folder), true, folder);
    }
  });

  it("leaves every other folder as it is", () => {
    for (const folder of ["/a/b", "/a/My Notes", "/a/문서", "/a/iCloud~md~obsidian/x_y#z%", "C:\\Users\\me", "D:/Notes"]) {
      assert.equal(needsAlias(folder), false, folder);
    }
  });
});

// The program of these tests is a script that the system starts by its first line, which Windows does not do
describe("compile and findProgram", { skip: process.platform === "win32" }, () => {
  let place = "";
  let program = "";
  let runs = "";
  const usual = process.env.TMPDIR;

  // A program that stands in for LaTeX: what it does is what the document says, in JavaScript
  before(async () => {
    place = await mkdtemp(join(tmpdir(), "compile-test-"));
    program = join(place, "faketex");
    await writeFile(program, `#!${process.execPath}\nconst fs = require("node:fs");\nconst run = fs.existsSync("runs") ? Number(fs.readFileSync("runs")) + 1 : 1;\nfs.writeFileSync("runs", String(run));\neval(fs.readFileSync("main.tex", "utf8"));\n`);
    await chmod(program, 0o755);
    runs = join(place, "runs");
    await mkdir(runs);
    process.env.TMPDIR = runs;
  });

  after(async () => {
    if (usual === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = usual;
    }
    await rm(place, { recursive: true });
  });

  const text = (pdf: Uint8Array): string => new TextDecoder().decode(pdf);
  const write = 'fs.writeFileSync("main.pdf", "PDF of run " + run); console.log("Output written on main.pdf (2 pages, 9 bytes).");';

  it("gives the PDF and its pages, and leaves nothing behind", async () => {
    const made = await compile(write, program, place);
    assert.deepEqual({ ...made, pdf: text(made.pdf) }, { pdf: "PDF of run 1", pages: 2, runs: 1 });
    assert.deepEqual(await readdir(runs), []);
  });

  it("runs again while what a run leaves still changes, or while it is asked to", async () => {
    assert.equal((await compile(`fs.writeFileSync("main.aux", "pages " + Math.min(run, 2)); ${write}`, program, place)).runs, 3);
    assert.equal((await compile(`if (run === 1) console.log("LaTeX Warning: Rerun to get cross-references right."); ${write}`, program, place)).runs, 2);
  });

  it("stops at the most runs for a document that never settles", async () => {
    const made = await compile(`fs.writeFileSync("main.aux", "pages " + run); ${write}`, program, place);
    assert.equal(made.runs, MOST_RUNS);
    assert.equal(text(made.pdf), `PDF of run ${String(MOST_RUNS)}`);
  });

  it("gives the folder of the note by its path, or by a link where TeX would not find it", async () => {
    const inputs = `const inputs = process.env.TEXINPUTS.split(":")[1]; fs.writeFileSync("main.pdf", inputs + " holds " + fs.readFileSync(inputs + "/part.tex"));`;
    for (const [name, given] of [["My Notes", null], ["Notes, {2026} $HOME", "note"]] as const) {
      const folder = join(place, name);
      await mkdir(folder);
      await writeFile(join(folder, "part.tex"), "a part");
      assert.equal(text((await compile(inputs, program, folder)).pdf), `${given ?? folder} holds a part`);
      // What the link led to is still there, and the link is not
      assert.equal(await readFile(join(folder, "part.tex"), "utf8"), "a part");
      assert.deepEqual(await readdir(runs), []);
    }
  });

  it("asks for lines that are not broken", async () => {
    assert.equal(text((await compile('fs.writeFileSync("main.pdf", process.env.max_print_line);', program, place)).pdf), "10000");
  });

  it("throws the errors of the document, and leaves nothing behind", async () => {
    await assert.rejects(compile('console.log("./main.tex:3: Undefined control sequence.\\nl.3 \\\\nope"); process.exit(1);', program, place), { message: "./main.tex:3: Undefined control sequence.\nl.3 \\nope" });
    await assert.rejects(compile('fs.writeFileSync("main.log", "! Emergency stop."); process.exit(1);', program, place), { message: "! Emergency stop." });
    await assert.rejects(compile("process.exit(1);", program, place), { message: "The LaTeX program ended with an error." });
    assert.deepEqual(await readdir(runs), []);
  });

  it("says that a document has no pages", async () => {
    await assert.rejects(compile('console.log("No pages of output.");', program, place), /^Error: The document has no pages/);
    await assert.rejects(compile('fs.writeFileSync("main.pdf", ""); console.log("No pages of output.");', program, place), /^Error: The document has no pages/);
  });

  it("stops a run that takes too long", async () => {
    await assert.rejects(compile("setInterval(() => {}, 1000);", program, place, 0.5), /The LaTeX program took longer than 0.5 seconds/);
    assert.deepEqual(await readdir(runs), []);
  });

  it("finds a program by the path of its file, and by its name in the places of the computer", () => {
    assert.equal(findProgram(program), program);
    assert.equal(findProgram(join(place, "none")), null);
    assert.equal(findProgram("a-program-that-is-not-there"), null);
    const path = process.env.PATH;
    process.env.PATH = `/not/there:${place}`;
    try {
      assert.equal(findProgram("faketex"), program);
    } finally {
      process.env.PATH = path;
    }
  });
});
