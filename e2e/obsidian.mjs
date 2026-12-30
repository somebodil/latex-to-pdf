// Runs latex-to-pdf inside a real Obsidian on a vault made for the test, with the LaTeX of this computer and with the built-in engine.
// It needs pdflatex, xelatex and lualatex, and the network: the vault is new, so the built-in engine fetches its files of TeX.
// usage: node e2e/obsidian.mjs <work folder: emptied> <folder with main.js and manifest.json> <Obsidian program> <label> [port]
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [work, pluginDir, obsidian, label, port = "9351"] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const check = (what, ok, detail) => {
  console.log(`[${label}]`, ok ? "ok  " : "FAIL", what, ok ? "" : JSON.stringify(detail));
  if (!ok) failures.push(what);
};

rmSync(work, { recursive: true, force: true });
// A folder that TeX does not find by its path
const vault = join(work, "Vault, {a} $HOME");
const temporary = join(work, "tmp");
mkdirSync(temporary, { recursive: true });
const write = (file, content) => {
  mkdirSync(join(vault, file, ".."), { recursive: true });
  writeFileSync(join(vault, file), content);
};
const document = (body, before = "") => `${before}\\documentclass{article}\n\\usepackage{hyperref,graphicx}\n\\begin{document}\n${body}\n\\end{document}\n`;
const note = (latex, properties = "type: test") => `---\n${properties}\n---\n\n\`\`\`latex\n${latex}\`\`\`\n`;
const plugin = ".obsidian/plugins/latex-to-pdf";
write("part.tex", "Words of the part.\n");
write("part.two.tex", "Words of the second part.\n");
write("dot.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
write("Two pages.tex.md", note(document("\\section{One}See \\ref{two}. \\input{part} \\input{part.two} \\includegraphics{dot.png}\\newpage\\section{Two}\\label{two}fi")));
write("Asked.tex.md", note(document("Asked for elsewhere."), "pdf: Out/CV.pdf"));
write("Wrong.tex.md", note(document("one\n\\nope two")));
write("Empty.tex.md", note(document("")));
write("Xe.tex.md", note(document("By xelatex.", "% !TEX program = xelatex\n")));
write("Lua.tex.md", note(document("By lualatex.", "% !TEX program = lualatex\n")));
write("Plain.md", note(document("A note of another name.")));
write("Words.md", "Only words.\n");
write(".obsidian/community-plugins.json", JSON.stringify(["latex-to-pdf"]));
for (const file of ["main.js", "manifest.json"]) {
  write(`${plugin}/${file}`, readFileSync(join(pluginDir, file)));
}
const profile = join(work, "profile");
mkdirSync(profile);
writeFileSync(join(profile, "obsidian.json"), JSON.stringify({ vaults: { e2e0000000000003: { path: vault, ts: Date.now(), open: true } }, updateDisabled: true }));

const app = spawn(obsidian, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "--remote-allow-origins=*", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"], { stdio: "ignore", detached: true, env: { ...process.env, TMPDIR: temporary } });

/** The page of Obsidian, through the debugging port of the app */
async function connect() {
  for (let i = 0; i < 240; i++) {
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((got) => got.json(), () => []);
    const page = pages.find((one) => one.type === "page" && one.url.startsWith("app://obsidian.md/index.html"));
    if (page !== undefined) {
      const socket = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }));
      return socket;
    }
    await sleep(250);
  }
  throw new Error("no page of Obsidian");
}

let asked = 0;
function run(socket, expression) {
  const id = ++asked;
  return new Promise((resolve, reject) => {
    const hear = (event) => {
      const said = JSON.parse(event.data);
      if (said.id !== id) return;
      socket.removeEventListener("message", hear);
      const wrong = said.error?.message ?? said.result.exceptionDetails?.exception?.description;
      if (wrong === undefined) resolve(said.result.result.value);
      else reject(new Error(wrong));
    };
    socket.addEventListener("message", hear);
    socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
  });
}

const read = (file) => readFileSync(join(vault, file), "latin1");
const PDFS = ["Two pages.pdf", "Out/CV.pdf", "Xe.pdf", "Lua.pdf"];
const times = () => JSON.stringify(PDFS.map((file) => statSync(join(vault, file)).mtimeMs));

try {
  const socket = await connect();
  // The page may load once more at the start
  await sleep(3000);
  const page = (expression) => run(socket, expression);
  const about = await page(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    while (typeof app === "undefined" || !app.workspace || !app.plugins) await sleep(50);
    await new Promise((r) => app.workspace.onLayoutReady(r));
    // The question whether to trust the author of the vault comes a moment after the vault opens
    for (let i = 0; i < 30; i++) {
      const trust = [...document.querySelectorAll(".modal-container button")].find((b) => b.textContent === "Trust author and enable plugins");
      if (trust) { trust.click(); await sleep(500); break; }
      await sleep(100);
    }
    await app.plugins.setEnable(true);
    if (!app.plugins.plugins["latex-to-pdf"]) await app.plugins.enablePlugin("latex-to-pdf");
    document.querySelectorAll(".modal-close-button").forEach((b) => b.click());
    window.__sleep = sleep;
    // Runs a command, and gives what its notice says in the end
    window.__build = async (command, path) => {
      // Obsidian puts a notice into the window that last had the focus, and that of a test may never have had it
      activeWindow = window;
      activeDocument = document;
      document.querySelectorAll(".notice").forEach((n) => n.remove());
      if (path) await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath(path));
      if (!app.commands.executeCommandById("latex-to-pdf:" + command)) return "not to be had here";
      for (let i = 0; i < 900; i++) {
        await sleep(100);
        const said = [...document.querySelectorAll(".notice")].map((n) => n.innerText).join("\\n");
        if (/^(Built|Not built|There is no)/m.test(said)) return said;
      }
      return "no end";
    };
    return { version: navigator.userAgent.match(/obsidian\\/(\\S+)/)?.[1], on: !!app.plugins.plugins["latex-to-pdf"] };
  })()`);
  check(`the plugin runs in Obsidian ${about.version}`, about.on, about);

  const checkAll = async (engine) => {
    const first = await page(`__build("build")`);
    console.log(first);
    const by = (file, pages = "1 page") => first.includes(`${file}: ${pages}, ${engine}`);
    check(`${engine}: the PDFs are built, with their pages`, by("Two pages.pdf", "2 pages") && by("Out/CV.pdf") && ["Two pages.pdf", "Out/CV.pdf"].every((file) => read(file).startsWith("%PDF")), first);
    check(`${engine}: an error comes with its line`, first.includes("Undefined control sequence.\nl.5 \\nope"), first);
    check(`${engine}: a document with no pages is told of`, first.includes("Empty.tex.md\nThe document has no pages"), first);
    check(`${engine}: a note of another name is left`, first !== "no end" && !first.includes("Plain"), first);
    return first;
  };

  const installed = await checkAll("installed program");
  check("xelatex and lualatex build", ["Xe", "Lua"].every((name) => installed.includes(`${name}.pdf: 1 page, installed program`)), installed);
  const before = times();
  const again = await page(`__build("build")`);
  check("a PDF that is the same is not written again", PDFS.every((file) => again.includes(`${file}: `)) && again.split("(the same as before)").length === PDFS.length + 1 && times() === before, again);

  check("the open note is built, whatever its name", (await page(`__build("build-note", "Plain.md")`)).includes("Plain.pdf: 1 page, installed program"));
  check("a note without LaTeX is told of", (await page(`__build("build-note", "Words.md")`)).includes("holds no LaTeX document"));

  // The settings as a person changes them. Newer Obsidian opens them in a window of their own.
  const names = await page(`(async () => {
    app.setting.open();
    app.setting.openTabById("latex-to-pdf");
    await __sleep(800);
    const root = app.setting.popout?.win?.document ?? document;
    const rows = [...root.querySelectorAll(".setting-item")].filter((row) => ["LaTeX program", "Engine"].includes(row.querySelector(".setting-item-name")?.textContent));
    const select = rows.map((row) => row.querySelector("select")).find(Boolean);
    const input = rows.map((row) => row.querySelector("input[type=text]")).find(Boolean);
    const change = (el, value, type) => { el.value = value; el.dispatchEvent(new el.ownerDocument.defaultView.Event(type, { bubbles: true })); };
    if (select) change(select, "built-in", "change");
    if (input) { change(input, " ", "input"); input.dispatchEvent(new input.ownerDocument.defaultView.Event("change", { bubbles: true })); }
    await __sleep(1000);
    app.setting.close();
    return rows.map((row) => row.querySelector(".setting-item-name").textContent);
  })()`);
  check("the settings are shown and kept, and an empty program is pdflatex", names.length === 2 && read(`${plugin}/data.json`).replace(/\s/g, "") === '{"program":"pdflatex","engine":"built-in"}', [names, read(`${plugin}/data.json`)]);

  const builtIn = await checkAll("built-in engine");
  check("the built-in engine says that it is pdfTeX only", builtIn.split("The built-in engine is pdfTeX only").length === 3, builtIn);
  const kept = await page(`__build("build")`);
  check("a second build fetches nothing, and leaves the PDFs as they are", !kept.includes("fetched") && kept.split("(the same as before)").length === 3, kept);

  check("nothing is left of the runs", readdirSync(temporary).filter((name) => name.startsWith("latex-to-pdf-")).length === 0, readdirSync(temporary));
  check("the files of the vault are all there", ["part.tex", "part.two.tex", "dot.png"].every((file) => statSync(join(vault, file)).size > 0) && !readdirSync(vault).some((name) => /\.(aux|log|out)$/.test(name)), readdirSync(vault));
  socket.close();
} finally {
  process.kill(-app.pid);
}
console.log(`[${label}]`, failures.length === 0 ? "all ok" : `${failures.length} failed: ${failures.join("; ")}`);
process.exitCode = failures.length === 0 ? 0 : 1;
