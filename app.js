const fs = require("fs");
const fsp = require("fs/promises");
const crypto = require("crypto");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { pathToFileURL } = require("url");
const express = require("express");
const MarkdownIt = require("markdown-it");
const plantumlEncoder = require("plantuml-encoder");
const { DatabaseSync } = require("node:sqlite");

const app = express();
const port = Number(process.env.PORT || 9002);
const sessionMaxAgeMs = 7 * 24 * 60 * 60 * 1000;

const rootDir = __dirname;
const docsRoot = path.join(rootDir, "docs");
const publicRoot = path.join(rootDir, "public");
const mermaidRoot = path.join(rootDir, "node_modules", "mermaid", "dist");
const xlsxRoot = path.join(rootDir, "node_modules", "xlsx", "dist");
const jszipRoot = path.join(rootDir, "node_modules", "jszip", "dist");
const docxPreviewRoot = path.join(rootDir, "node_modules", "docx-preview", "dist");
const prismRoot = path.join(rootDir, "node_modules", "prismjs");
const changelogPath = path.join(rootDir, "CHANGELOG.md");
const authConfigPath = process.env.DOCS_AUTH_CONFIG || path.join(rootDir, "config", "auth.local.json");
const dataDir = path.join(rootDir, "data");
const commentsDbPath = path.join(dataDir, "comments.sqlite");
const maxSelectedTextLength = 4000;
const maxCommentContentLength = 4000;
const maxCommentAnchorLength = 500;
const maxPdfHtmlLength = 5 * 1024 * 1024;
const naturalNameCollator = new Intl.Collator("zh-Hans-CN", {
  numeric: true,
  sensitivity: "base",
});
let gitBusy = false;

function writeLog(level, message, meta = {}) {
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...meta,
  };
  const line = JSON.stringify(entry);

  if (level === "error") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

function logInfo(message, meta) {
  writeLog("info", message, meta);
}

function logWarn(message, meta) {
  writeLog("warn", message, meta);
}

function logError(message, meta) {
  writeLog("error", message, meta);
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  breaks: false,
});

function parseLatexColorExpression(source, position) {
  const prefix = "$\\color{";
  if (!source.startsWith(prefix, position)) {
    return null;
  }

  const colorStart = position + prefix.length;
  const colorEnd = source.indexOf("}", colorStart);
  if (colorEnd === -1 || source[colorEnd + 1] !== "{") {
    return null;
  }

  const color = source.slice(colorStart, colorEnd).trim();
  if (!/^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/.test(color)) {
    return null;
  }

  let depth = 1;
  let textEnd = colorEnd + 2;
  while (textEnd < source.length) {
    if (source[textEnd] === "\\") {
      textEnd += 2;
      continue;
    }

    if (source[textEnd] === "{") {
      depth += 1;
    } else if (source[textEnd] === "}") {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    }

    textEnd += 1;
  }

  if (depth !== 0 || source[textEnd + 1] !== "$") {
    return null;
  }

  return {
    color,
    text: source.slice(colorEnd + 2, textEnd),
    nextPosition: textEnd + 2,
  };
}

function latexColorRule(state, silent) {
  const parsed = parseLatexColorExpression(state.src, state.pos);
  if (!parsed) {
    return false;
  }

  if (!silent) {
    const token = state.push("latex_color", "", 0);
    token.content = parsed.text;
    token.meta = { color: parsed.color };
  }

  state.pos = parsed.nextPosition;
  return true;
}

md.inline.ruler.before("text", "latex_color", latexColorRule);

md.renderer.rules.latex_color = (tokens, index) => {
  const token = tokens[index];
  const color = token.meta.color;

  return `<span class="markdown-color-text" style="color: ${color}">${md.utils.escapeHtml(token.content)}</span>`;
};

function normalizeMermaidSource(source) {
  let normalized = source
    .replace(/\u00a0/g, " ")
    .replace(/\\([\[\]])/g, "$1")
    .replace(/[–—]{1,2}>>/g, "-->>")
    .replace(/[–—]>/g, "->")
    .trim();

  const lines = normalized.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length <= 1) {
    normalized = normalized
      .split(/\s{2,}/)
      .map((part) => part.trim())
      .filter(Boolean)
      .join("\n");
  }

  if (/^(?:flowchart|graph)\b/.test(normalized)) {
    normalized = normalized.replace(/(^|[\s>|-])call(?=\s*(?:[\[{(]|--|-.|==|$))/gm, "$1callNode");
  }

  return normalized;
}

function isMermaidSource(source) {
  return /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|mindmap|timeline|gitGraph)\b/.test(
    normalizeMermaidSource(source)
  );
}

function renderMermaidBlock(source) {
  return `<pre class="mermaid">${md.utils.escapeHtml(normalizeMermaidSource(source))}</pre>`;
}

function renderPlantumlBlock(source) {
  const code = stripPlantumlWrapper(source);
  // data-source 保存原始代码，前端失败时回显
  return `<img class="plantuml-img" src="${plantumlImageUrl(code)}" alt="PlantUML diagram" data-source="${md.utils.escapeHtml(code)}" loading="lazy">`;
}

function stripPlantumlWrapper(source) {
  // 自动去掉 @startuml / @enduml 包裹
  return source
    .trim()
    .replace(/^@startuml\s*/i, "")
    .replace(/@enduml\s*$/i, "");
}

function plantumlImageUrl(code) {
  return `https://www.plantuml.com/plantuml/svg/${plantumlEncoder.encode(code)}`;
}

async function readTextFile(filePath) {
  const buffer = await fsp.readFile(filePath);
  const utf8 = buffer.toString("utf8");

  if (!utf8.includes("�")) {
    return utf8;
  }

  try {
    return new TextDecoder("gbk").decode(buffer);
  } catch (error) {
    return utf8;
  }
}

md.core.ruler.after("inline", "mermaid_paragraph", (state) => {
  for (let index = 0; index < state.tokens.length; index += 1) {
    const inlineToken = state.tokens[index];

    if (inlineToken.type !== "inline" || !isMermaidSource(inlineToken.content)) {
      continue;
    }

    const token = new state.Token("html_block", "", 0);
    token.content = renderMermaidBlock(inlineToken.content);

    if (state.tokens[index - 1]?.type === "paragraph_open" && state.tokens[index + 1]?.type === "paragraph_close") {
      state.tokens.splice(index - 1, 3, token);
      index -= 1;
      continue;
    }

    state.tokens.splice(index, 1, token);
  }
});

const defaultFence = md.renderer.rules.fence;

md.renderer.rules.fence = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const language = token.info.trim().split(/\s+/)[0].toLowerCase();

  if (language === "mermaid") {
    return renderMermaidBlock(token.content);
  }

  if (language === "plantuml" || language === "puml" || language === "uml") {
    return renderPlantumlBlock(token.content);
  }

  return defaultFence(tokens, index, options, env, self);
};

function ensureInside(baseDir, relativePath) {
  if (typeof relativePath !== "string" || relativePath.includes("\0")) {
    const error = new Error("Invalid path.");
    error.status = 400;
    throw error;
  }

  const cleanPath = relativePath.replace(/^[/\\]+/, "");
  const resolved = path.resolve(baseDir, cleanPath);

  if (resolved !== baseDir && !resolved.startsWith(`${baseDir}${path.sep}`)) {
    const error = new Error("Path is outside the allowed directory.");
    error.status = 403;
    throw error;
  }

  return resolved;
}

function isDeniedRoot(user, rootName) {
  return Boolean(rootName) && user.denyRoots.includes(rootName);
}

// filePath 必须是 ensureInside 解析后的绝对路径，这样 a/../b.md 这类写法也按最终位置判断
function assertDocAccess(req, filePath) {
  const rootName = path.relative(docsRoot, filePath).split(path.sep)[0];

  if (isDeniedRoot(req.user, rootName)) {
    const error = new Error("无权查看该目录下的文档");
    error.status = 403;
    throw error;
  }
}

function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/");
}

function isSupportedFile(kind, filename) {
  if (kind !== "docs") {
    return false;
  }
  return (
    isMarkdownFile(filename) ||
    isHtmlFile(filename) ||
    isXlsxFile(filename) ||
    isDocxFile(filename) ||
    isTextFile(filename) ||
    isCFile(filename) ||
    isPdfFile(filename) ||
    isPumlFile(filename) ||
    isImageFile(filename)
  );
}

function isMarkdownFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".md" || ext === ".markdown";
}

function isHtmlFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".html" || ext === ".htm";
}

function isXlsxFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".xlsx";
}

function isDocxFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".docx";
}

function isTextFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".txt";
}

function isCFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".c";
}

function isPdfFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".pdf";
}

function isPumlFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".puml" || ext === ".plantuml";
}

function isImageFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ext === ".png" || ext === ".jpg" || ext === ".jpeg";
}

function getFileFormat(filename) {
  if (isHtmlFile(filename)) {
    return "html";
  }
  if (isXlsxFile(filename)) {
    return "xlsx";
  }
  if (isDocxFile(filename)) {
    return "docx";
  }
  if (isTextFile(filename)) {
    return "text";
  }
  if (isCFile(filename)) {
    return "c";
  }
  if (isPdfFile(filename)) {
    return "pdf";
  }
  if (isPumlFile(filename)) {
    return "puml";
  }
  if (isImageFile(filename)) {
    return "image";
  }
  return "markdown";
}

async function scanDirectory(baseDir, kind, relativePath = "") {
  const currentDir = ensureInside(baseDir, relativePath);
  const entries = await fsp.readdir(currentDir, { withFileTypes: true });
  const children = [];

  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) {
      return a.isDirectory() ? -1 : 1;
    }
    return naturalNameCollator.compare(a.name, b.name);
  });

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    // 依赖目录里的文件对文档没有意义，整棵子树跳过
    if (entry.isDirectory() && entry.name === "node_modules") {
      continue;
    }

    const childRelativePath = toPosixPath(path.join(relativePath, entry.name));

    if (entry.isDirectory()) {
      const nested = await scanDirectory(baseDir, kind, childRelativePath);
      children.push(nested);
      continue;
    }

    if (entry.isFile() && isSupportedFile(kind, entry.name)) {
      children.push({
        id: `${kind}:${childRelativePath}`,
        name: entry.name,
        type: "file",
        kind,
        format: getFileFormat(entry.name),
        path: childRelativePath,
      });
    }
  }

  return {
    id: `${kind}:${relativePath || "/"}`,
    name: relativePath ? path.basename(relativePath) : kind,
    type: "directory",
    kind,
    path: relativePath,
    children,
  };
}

async function ensureContentDirs() {
  await fsp.mkdir(docsRoot, { recursive: true });
}

function initCommentsDatabase() {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(commentsDbPath);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_path TEXT NOT NULL,
      selected_text TEXT NOT NULL,
      content TEXT NOT NULL,
      author TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_comments_path_created
      ON comments(document_path, created_at);
  `);
  ensureCommentsColumn(db, "anchor_prefix", "anchor_prefix TEXT NOT NULL DEFAULT ''");
  ensureCommentsColumn(db, "anchor_suffix", "anchor_suffix TEXT NOT NULL DEFAULT ''");
  ensureCommentsColumn(db, "text_index", "text_index INTEGER NOT NULL DEFAULT -1");
  return db;
}

function ensureCommentsColumn(db, columnName, definition) {
  const columns = db.prepare("PRAGMA table_info(comments)").all();
  if (!columns.some((column) => column.name === columnName)) {
    db.exec(`ALTER TABLE comments ADD COLUMN ${definition}`);
  }
}

const commentsDb = initCommentsDatabase();

const commentsStmt = {
  listByPath: commentsDb.prepare(
    `SELECT id, document_path AS documentPath, selected_text AS selectedText,
            content, author, anchor_prefix AS anchorPrefix, anchor_suffix AS anchorSuffix,
            text_index AS textIndex, created_at AS createdAt, updated_at AS updatedAt
       FROM comments
       WHERE document_path = ?
       ORDER BY created_at ASC, id ASC`
  ),
  findById: commentsDb.prepare(
    `SELECT id, document_path AS documentPath, selected_text AS selectedText,
            content, author, anchor_prefix AS anchorPrefix, anchor_suffix AS anchorSuffix,
            text_index AS textIndex, created_at AS createdAt, updated_at AS updatedAt
       FROM comments
       WHERE id = ?`
  ),
  insert: commentsDb.prepare(
    `INSERT INTO comments (
       document_path, selected_text, content, author,
       anchor_prefix, anchor_suffix, text_index, created_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ),
  updateContent: commentsDb.prepare(
    `UPDATE comments SET content = ?, updated_at = ? WHERE id = ?`
  ),
  deleteById: commentsDb.prepare(`DELETE FROM comments WHERE id = ?`),
};

function serializeComment(row, username = "") {
  return {
    id: Number(row.id),
    documentPath: row.documentPath,
    selectedText: row.selectedText,
    content: row.content,
    author: row.author,
    anchorPrefix: row.anchorPrefix || "",
    anchorSuffix: row.anchorSuffix || "",
    textIndex: Number.isInteger(row.textIndex) ? row.textIndex : -1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    canEdit: Boolean(username) && row.author === username,
  };
}

function normalizeCommentDocPath(raw) {
  if (typeof raw !== "string" || !raw) {
    const error = new Error("Invalid path.");
    error.status = 400;
    throw error;
  }
  if (!isMarkdownFile(raw) && !isHtmlFile(raw)) {
    const error = new Error("Only Markdown or HTML files under docs can be commented on.");
    error.status = 400;
    throw error;
  }
  ensureInside(docsRoot, raw);
  return raw.replace(/^[/\\]+/, "");
}

function readStringBodyField(body, field, maxLength, { allowEmpty = false, trim = true } = {}) {
  const raw = body == null ? "" : body[field];
  const value = trim ? String(raw || "").trim() : String(raw || "");
  if (!value && !allowEmpty) {
    const error = new Error(`${field} is required.`);
    error.status = 400;
    throw error;
  }
  if (value.length > maxLength) {
    const error = new Error(`${field} is too long.`);
    error.status = 400;
    throw error;
  }
  return value;
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function requestLogger(req, res, next) {
  if (req.path.startsWith("/assets/") || req.path.startsWith("/vendor/")) {
    next();
    return;
  }

  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";

    writeLog(level, "http_request", {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
      user: req.user?.username || null,
      ip: req.ip,
    });
  });

  next();
}

function runGit(args, cwd) {
  return new Promise((resolve, reject) => {
    logInfo("git_command_start", { args, cwd });

    const child = spawn("git", args, { cwd });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("error", (error) => {
      logError("git_command_spawn_failed", { args, cwd, error: error.message });
      reject(error);
    });

    child.on("close", (code) => {
      if (code === 0) {
        logInfo("git_command_success", { args, cwd });
        resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
        return;
      }

      const error = new Error(stderr.trim() || stdout.trim() || `git ${args.join(" ")} failed`);
      error.status = 500;
      logError("git_command_failed", {
        args,
        cwd,
        code,
        stderr: stderr.trim(),
        stdout: stdout.trim(),
      });
      reject(error);
    });
  });
}

function findChromeExecutable() {
  const candidates = [
    process.env.DOCS_CHROME_PATH,
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function decodeUrlPathname(pathname) {
  try {
    return pathname
      .split("/")
      .map((part) => decodeURIComponent(part))
      .join("/");
  } catch (error) {
    return pathname;
  }
}

function escapeHtmlAttribute(value) {
  return md.utils.escapeHtml(value);
}

function localPdfAssetUrl(value, filePath) {
  if (!value || /^(?:data:|blob:|https?:|mailto:|tel:|#)/i.test(value)) {
    return null;
  }

  const cleanValue = value.split(/[?#]/)[0];
  let targetPath = "";

  if (cleanValue.startsWith("/preview/docs/")) {
    targetPath = path.resolve(docsRoot, decodeUrlPathname(cleanValue.slice("/preview/docs/".length)));
  } else if (cleanValue.startsWith("/")) {
    return null;
  } else {
    targetPath = path.resolve(path.dirname(filePath), decodeUrlPathname(cleanValue));
  }

  if (targetPath !== docsRoot && !targetPath.startsWith(`${docsRoot}${path.sep}`)) {
    return null;
  }

  return pathToFileURL(targetPath).href;
}

function preparePdfBodyHtml(html, filePath) {
  return html.replace(/\b(src|href)="([^"]*)"/g, (match, attribute, value) => {
    const localUrl = localPdfAssetUrl(value, filePath);
    return localUrl ? `${attribute}="${escapeHtmlAttribute(localUrl)}"` : match;
  });
}

function renderPdfHtml({ title, body, baseHref }) {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <base href="${md.utils.escapeHtml(baseHref)}">
    <title>${md.utils.escapeHtml(title)}</title>
    <link rel="stylesheet" href="${pathToFileURL(path.join(publicRoot, "styles.css")).href}">
    <style>
      @page {
        margin: 14mm;
      }

      html,
      body {
        width: auto;
        height: auto;
      }

      body {
        overflow: visible;
        background: #ffffff;
      }

      .markdown-body {
        width: auto;
        max-width: none;
        margin: 0;
        padding: 0;
      }

      .markdown-table-wrap {
        overflow: visible;
      }

      .markdown-toolbar,
      .column-resize-handle {
        display: none;
      }

      .mermaid svg {
        max-width: 100%;
        height: auto;
      }

      .plantuml-img {
        display: block;
        max-width: 100%;
        height: auto;
        margin: 1em auto;
      }

      .plantuml-fallback {
        border: 1px solid #f5c2c7;
        background: #f8d7da;
        padding: 1em;
        border-radius: 4px;
        margin: 1em 0;
        color: #842029;
        font-family: monospace;
      }

      .plantuml-fallback p {
        margin: 0 0 0.5em 0;
        font-weight: bold;
      }

      .plantuml-fallback pre {
        background: rgba(255, 255, 255, 0.5);
        padding: 0.5em;
        overflow-x: auto;
        margin: 0;
        white-space: pre-wrap;
      }
    </style>
  </head>
  <body>
    <article class="markdown-body">${body}</article>
  </body>
</html>`;
}

function runChromePrintToPdf(chromePath, htmlPath, pdfPath, tempDir) {
  return new Promise((resolve, reject) => {
    const args = [
      "--headless",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--disable-breakpad",
      "--disable-component-extensions-with-background-pages",
      "--disable-component-update",
      "--disable-crash-reporter",
      "--disable-default-apps",
      "--disable-extensions",
      "--disable-sync",
      "--allow-file-access-from-files",
      "--metrics-recording-only",
      "--no-default-browser-check",
      "--no-first-run",
      "--run-all-compositor-stages-before-draw",
      `--user-data-dir=${path.join(tempDir, "chrome-profile")}`,
      `--print-to-pdf=${pdfPath}`,
      "--print-to-pdf-no-header",
      pathToFileURL(htmlPath).href,
    ];
    let stderr = "";
    let stdout = "";
    let timedOut = false;
    let settled = false;

    logInfo("markdown_pdf_chrome_start", { chromePath });
    const child = spawn(chromePath, args);
    const timeout = setTimeout(() => {
      timedOut = true;
      settleFromPdf();
    }, 30000);
    const pdfCheck = setInterval(settleFromPdf, 500);

    function cleanup() {
      clearTimeout(timeout);
      clearInterval(pdfCheck);
    }

    function settleFromPdf() {
      if (settled) {
        return;
      }

      try {
        const stat = fs.statSync(pdfPath);
        if (stat.isFile() && stat.size > 0) {
          settled = true;
          cleanup();
          child.kill("SIGKILL");
          logInfo("markdown_pdf_chrome_success", { size: stat.size });
          resolve();
        } else if (timedOut) {
          settleTimeout();
        }
      } catch (error) {
        if (timedOut) {
          settleTimeout();
        }
      }
    }

    function settleTimeout() {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      child.kill("SIGKILL");

      const error = new Error("PDF render timed out.");
      error.status = 500;
      logError("markdown_pdf_chrome_timeout");
      reject(error);
    }

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("error", (error) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      logError("markdown_pdf_chrome_spawn_failed", { error: error.message });
      reject(error);
    });

    child.on("close", (code) => {
      if (settled) {
        return;
      }

      cleanup();
      if (timedOut) {
        settleTimeout();
        return;
      }

      if (code === 0) {
        settled = true;
        logInfo("markdown_pdf_chrome_success");
        resolve();
        return;
      }

      settled = true;
      const error = new Error(stderr.trim() || stdout.trim() || "PDF render failed.");
      error.status = 500;
      logError("markdown_pdf_chrome_failed", {
        code,
        stderr: stderr.trim(),
        stdout: stdout.trim(),
      });
      reject(error);
    });
  });
}

async function renderMarkdownPdf({ body, relativePath, filePath }) {
  const chromePath = findChromeExecutable();
  if (!chromePath) {
    const error = new Error("PDF export requires Google Chrome or Chromium.");
    error.status = 503;
    error.clientCode = "PDF_BROWSER_MISSING";
    logError("markdown_pdf_chrome_missing", { path: relativePath });
    throw error;
  }

  let tempDir;
  try {
    tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "docs-base-pdf-"));
    const htmlPath = path.join(tempDir, "document.html");
    const pdfPath = path.join(tempDir, "document.pdf");
    const baseHref = pathToFileURL(`${path.dirname(filePath)}${path.sep}`).href;
    const html = renderPdfHtml({
      title: path.basename(relativePath),
      body,
      baseHref,
    });

    await fsp.writeFile(htmlPath, html, "utf8");
    await runChromePrintToPdf(chromePath, htmlPath, pdfPath, tempDir);

    const stat = await fsp.stat(pdfPath);
    if (!stat.isFile() || stat.size === 0) {
      const error = new Error("PDF file was not generated.");
      error.status = 500;
      throw error;
    }

    return { pdfPath, tempDir };
  } catch (error) {
    if (tempDir) {
      await fsp.rm(tempDir, { recursive: true, force: true });
    }
    throw error;
  }
}

function getGitRepos() {
  const config = readAuthConfig();
  const git = config.git || {};

  // Explicit opt-out always wins.
  if (git.enabled === false) {
    return { enabled: false, repos: [] };
  }

  // New shape: a non-empty repos array implies enabled, regardless of the
  // git.enabled flag (which the operator may have omitted on purpose).
  if (Array.isArray(git.repos) && git.repos.length > 0) {
    return {
      enabled: true,
      repos: git.repos.map((raw, index) => normalizeRepoConfig(raw, index)),
    };
  }

  // Legacy single-repo shape requires the operator to opt in via enabled: true.
  if (git.enabled === true) {
    return {
      enabled: true,
      repos: [
        normalizeRepoConfig(
          {
            name: "app",
            repoPath: git.repoPath || ".",
            remote: git.remote,
            branch: git.branch,
            url: git.url,
          },
          0
        ),
      ],
    };
  }

  return { enabled: false, repos: [] };
}

function normalizeRepoConfig(raw, index) {
  const repoPath = String(raw.repoPath || ".").replace(/^[/\\]+/, "");
  const absolutePath = path.resolve(rootDir, repoPath);
  const fallbackName = `repo${index + 1}`;
  return {
    name: String(raw.name || path.basename(repoPath) || fallbackName),
    repoPath,
    absolutePath,
    remote: String(raw.remote || "origin"),
    branch: String(raw.branch || "main"),
    url: typeof raw.url === "string" && raw.url.trim() ? raw.url.trim() : null,
  };
}

async function withGitLock(task) {
  if (gitBusy) {
    const error = new Error("Git operation is already running.");
    error.status = 409;
    throw error;
  }

  gitBusy = true;
  try {
    return await task();
  } finally {
    gitBusy = false;
  }
}

function shortCommit(commit) {
  return commit ? commit.slice(0, 12) : "";
}

async function isGitRepository(absolutePath) {
  try {
    const stat = await fsp.stat(path.join(absolutePath, ".git"));
    return stat.isDirectory() || stat.isFile();
  } catch (error) {
    return false;
  }
}

async function cloneRepo(repo) {
  try {
    const parentDir = path.dirname(repo.absolutePath);
    if (parentDir && parentDir !== rootDir) {
      await fsp.mkdir(parentDir, { recursive: true });
    }

    if (await isGitRepository(repo.absolutePath)) {
      return { ok: true, alreadyCloned: true };
    }

    if (fs.existsSync(repo.absolutePath)) {
      const entries = await fsp.readdir(repo.absolutePath);
      if (entries.length > 0) {
        return {
          ok: false,
          error: `目标目录 ${repo.repoPath} 已存在且非空，请检查后重试。`,
        };
      }
    } else {
      await fsp.mkdir(repo.absolutePath, { recursive: true });
    }

    logInfo("git_clone_start", {
      name: repo.name,
      url: repo.url,
      dest: repo.repoPath,
    });
    await runGit(["clone", "--depth=1", repo.url, "."], repo.absolutePath);
    logInfo("git_clone_success", {
      name: repo.name,
      url: repo.url,
      dest: repo.repoPath,
    });
    return { ok: true, alreadyCloned: false };
  } catch (error) {
    logError("git_clone_failed", {
      name: repo.name,
      url: repo.url,
      error: error.message,
    });
    return { ok: false, error: error.message };
  }
}

async function syncRepo(repo, { allowClone = true } = {}) {
  const result = {
    name: repo.name,
    ok: false,
    updated: false,
    cloned: false,
    remote: repo.remote,
    branch: repo.branch,
    local: null,
    remoteHead: null,
    head: null,
    error: null,
  };

  try {
    if (!(await isGitRepository(repo.absolutePath))) {
      if (!allowClone) {
        result.error = "本地仓库尚未初始化。";
        return result;
      }
      if (!repo.url) {
        result.error = "本地仓库尚未初始化，且未配置克隆地址。";
        return result;
      }
      const cloned = await cloneRepo(repo);
      if (!cloned.ok) {
        result.error = cloned.error;
        return result;
      }
      result.cloned = true;
    }

    logInfo("git_repo_sync_start", {
      name: repo.name,
      repoPath: repo.repoPath,
      remote: repo.remote,
      branch: repo.branch,
    });
    await runGit(["fetch", repo.remote, repo.branch], repo.absolutePath);
    const local = await runGit(["rev-parse", "HEAD"], repo.absolutePath);
    const remote = await runGit(
      ["rev-parse", `${repo.remote}/${repo.branch}`],
      repo.absolutePath
    );
    result.local = shortCommit(local.stdout);
    result.remoteHead = shortCommit(remote.stdout);

    if (local.stdout !== remote.stdout) {
      logInfo("git_repo_pull_start", {
        name: repo.name,
        local: result.local,
        remoteHead: result.remoteHead,
      });
      await runGit(
        ["pull", "--ff-only", repo.remote, repo.branch],
        repo.absolutePath
      );
      const head = await runGit(["rev-parse", "HEAD"], repo.absolutePath);
      result.head = shortCommit(head.stdout);
      result.updated = true;
      logInfo("git_repo_pull_success", {
        name: repo.name,
        head: result.head,
      });
    } else {
      result.head = result.local;
      logInfo("git_repo_no_updates", {
        name: repo.name,
        head: result.head,
      });
    }

    result.ok = true;
    return result;
  } catch (error) {
    logError("git_repo_sync_failed", {
      name: repo.name,
      repoPath: repo.repoPath,
      error: error.message,
    });
    result.error = error.message;
    return result;
  }
}

async function syncGitUpdates({ allowClone = true } = {}) {
  const { enabled, repos } = getGitRepos();

  if (!enabled || repos.length === 0) {
    let hasGitConfig = false;
    try {
      hasGitConfig = Boolean(readAuthConfig().git);
    } catch (error) {
      // Config missing/invalid; log the underlying reason separately via requireAuth.
    }
    logWarn("git_sync_disabled", {
      hasGitConfig,
      reposCount: repos.length,
    });
    return { enabled: false, updated: false, partial: false, cloned: false, repos: [] };
  }

  logInfo("git_sync_start", { repoCount: repos.length });

  const repoResults = [];
  for (const repo of repos) {
    const result = await syncRepo(repo, { allowClone });
    repoResults.push(result);
  }

  const updated = repoResults.some((r) => r.updated);
  const cloned = repoResults.some((r) => r.cloned);
  const partial = repoResults.some((r) => !r.ok);

  logInfo("git_sync_complete", {
    repoCount: repoResults.length,
    updated,
    cloned,
    partial,
  });

  return {
    enabled: true,
    updated,
    cloned,
    partial,
    repos: repoResults,
  };
}

async function bootstrapGitRepos() {
  const { enabled, repos } = getGitRepos();
  if (!enabled || repos.length === 0) {
    return;
  }

  for (const repo of repos) {
    if (await isGitRepository(repo.absolutePath)) {
      continue;
    }
    if (!repo.url) {
      logWarn("git_repo_missing_no_url", {
        name: repo.name,
        repoPath: repo.repoPath,
      });
      continue;
    }
    logInfo("git_bootstrap_clone_start", {
      name: repo.name,
      url: repo.url,
      dest: repo.repoPath,
    });
    const cloned = await cloneRepo(repo);
    if (!cloned.ok) {
      logError("git_bootstrap_clone_failed", {
        name: repo.name,
        error: cloned.error,
      });
    }
  }
}

function scheduleServiceRestart(user) {
  logWarn("service_restart_scheduled", { user, command: "pm2 restart docs" });

  setTimeout(() => {
    logWarn("service_restart_start", { user, command: "pm2 restart docs" });
    const child = spawn("pm2", ["restart", "docs"], {
      detached: true,
      stdio: "ignore",
    });

    child.on("error", (error) => {
      logError("service_restart_spawn_failed", { user, error: error.message });
    });
    child.unref();
  }, 500);
}

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function parseCookies(cookieHeader = "") {
  const cookies = {};

  cookieHeader.split(";").forEach((cookie) => {
    const index = cookie.indexOf("=");
    if (index === -1) {
      return;
    }

    const name = cookie.slice(0, index).trim();
    const value = cookie.slice(index + 1).trim();
    if (name) {
      cookies[name] = decodeURIComponent(value);
    }
  });

  return cookies;
}

function readAuthConfig() {
  if (!fs.existsSync(authConfigPath)) {
    const error = new Error("Auth config is missing.");
    error.status = 503;
    throw error;
  }

  let config;
  try {
    config = JSON.parse(fs.readFileSync(authConfigPath, "utf8"));
  } catch (error) {
    const configError = new Error("Auth config is invalid JSON.");
    configError.status = 503;
    throw configError;
  }

  if (!config.sessionSecret || !Array.isArray(config.users) || config.users.length === 0) {
    const error = new Error("Auth config must include sessionSecret and users.");
    error.status = 503;
    throw error;
  }

  config.users.forEach((user) => readDenyRoots(user));

  return config;
}

// denyRoots 是 docs 下顶层目录名的数组；写错格式时直接报配置错误，避免黑名单悄悄失效
function readDenyRoots(user) {
  const raw = user.denyRoots;

  if (raw === undefined) {
    return [];
  }

  const isValid =
    Array.isArray(raw) &&
    raw.every((item) => typeof item === "string" && item !== "" && !/[/\\]/.test(item));

  if (!isValid) {
    const error = new Error(
      `denyRoots for user "${user.username}" must be an array of top-level directory names.`
    );
    error.status = 503;
    throw error;
  }

  return raw;
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function verifyPassword(user, password) {
  if (typeof user.password === "string") {
    return safeEqual(user.password, password);
  }

  if (typeof user.passwordSha256 === "string") {
    return safeEqual(user.passwordSha256, hashPassword(password));
  }

  return false;
}

function signPayload(payload, secret) {
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

function createSessionCookie(username, secret) {
  const payload = base64url(
    JSON.stringify({
      username,
      exp: Date.now() + sessionMaxAgeMs,
    })
  );
  const signature = signPayload(payload, secret);

  return `${payload}.${signature}`;
}

function verifySessionCookie(token, secret) {
  if (!token || !token.includes(".")) {
    return null;
  }

  try {
    const [payload, signature] = token.split(".");
    const expectedSignature = signPayload(payload, secret);

    if (!safeEqual(signature, expectedSignature)) {
      return null;
    }

    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.username || !session.exp || session.exp < Date.now()) {
      return null;
    }

    return session;
  } catch (error) {
    return null;
  }
}

function setSessionCookie(res, token) {
  res.cookie("docs_base_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    maxAge: sessionMaxAgeMs,
    path: "/",
  });
}

function clearSessionCookie(res) {
  res.clearCookie("docs_base_session", {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
  });
}

function redirectToLogin(res, reason) {
  const suffix = reason ? `?error=${encodeURIComponent(reason)}` : "";
  res.redirect(`/login${suffix}`);
}

function requireAuth(req, res, next) {
  let config;

  try {
    config = readAuthConfig();
  } catch (error) {
    logWarn("auth_config_error", { path: authConfigPath, error: error.message });
    if (req.path.startsWith("/api/")) {
      res.status(error.status || 500).json({ error: error.message });
      return;
    }

    redirectToLogin(res, "config");
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  const session = verifySessionCookie(cookies.docs_base_session, config.sessionSecret);

  if (!session) {
    logWarn("auth_session_missing_or_expired", { method: req.method, path: req.originalUrl });
    if (req.path.startsWith("/api/")) {
      res.status(401).json({ error: "Login required." });
      return;
    }

    redirectToLogin(res);
    return;
  }

  const user = config.users.find((item) => item.username === session.username);
  req.user = { username: session.username, denyRoots: user ? readDenyRoots(user) : [] };
  next();
}

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(requestLogger);
app.use("/assets", express.static(publicRoot, { index: false }));
app.use("/vendor/mermaid", express.static(mermaidRoot, { index: false }));
app.use("/vendor/xlsx", express.static(xlsxRoot, { index: false }));
app.use("/vendor/jszip", express.static(jszipRoot, { index: false }));
app.use("/vendor/docx-preview", express.static(docxPreviewRoot, { index: false }));
app.use("/vendor/prism", express.static(prismRoot, { index: false }));

app.get("/favicon.ico", (req, res) => {
  res.sendFile(path.join(publicRoot, "favicon.ico"));
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(publicRoot, "login.html"));
});

app.post("/login", (req, res) => {
  let config;

  try {
    config = readAuthConfig();
  } catch (error) {
    logWarn("login_config_error", { error: error.message });
    redirectToLogin(res, "config");
    return;
  }

  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const user = config.users.find((item) => item.username === username);

  if (!user || !verifyPassword(user, password)) {
    logWarn("login_failed", { username });
    redirectToLogin(res, "invalid");
    return;
  }

  logInfo("login_success", { username });
  setSessionCookie(res, createSessionCookie(username, config.sessionSecret));
  res.redirect("/");
});

app.post("/logout", (req, res) => {
  logInfo("logout");
  clearSessionCookie(res);
  res.redirect("/login");
});

// ============================================================
// Codeup webhook：docs 仓库 push 后自动 sync（复用刷新按钮逻辑）
// ============================================================
// 注意：阿里云 Codeup 使用明文 token（X-Codeup-Token），不是 HMAC。
// 安全建议：配合 HTTPS + 出口 IP 白名单（47.98.116.130 / 47.111.186.29）
const WEBHOOK_SECRET_TOKEN =
  process.env.CODEUP_WEBHOOK_TOKEN ||
  "661361da4a3039814333987a561450935d766449f2c680be22bda05a1155fedc";
const WEBHOOK_TARGET_REPO_URL = "git@codeup.aliyun.com:693625109add35de197c194a/flow/docs.git";
const WEBHOOK_TARGET_BRANCH = "refs/heads/main";

function safeTokenEqual(provided, expected) {
  if (typeof provided !== "string" || provided.length === 0) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

app.post(
  "/api/webhook/codeup",
  asyncHandler(async (req, res) => {
    // 1. 验证 token
    const token = req.get("X-Codeup-Token") || "";
    if (!safeTokenEqual(token, WEBHOOK_SECRET_TOKEN)) {
      logWarn("webhook_invalid_token", { ip: req.ip });
      res.status(401).json({ error: "invalid token" });
      return;
    }

    // 2. 解析 payload
    const payload = req.body || {};
    const repoUrl =
      (payload.repository && (payload.repository.git_ssh_url || payload.repository.url)) || "";
    const ref = payload.ref;

    // 3. 只处理 docs 仓库 + main 分支（这一步先做，能在事件不确定时直接拒掉非目标仓库的流量）
    if (repoUrl !== WEBHOOK_TARGET_REPO_URL) {
      logInfo("webhook_skipped_repo", { repoUrl, ref });
      res.json({ ok: true, skipped: "not target repo", repoUrl });
      return;
    }

    if (ref !== WEBHOOK_TARGET_BRANCH) {
      logInfo("webhook_skipped_ref", { repoUrl, ref });
      res.json({ ok: true, skipped: "not target branch", ref });
      return;
    }

    // 4. 只处理 push 类事件：Codeup 不发 event header，靠 payload 内的 object_kind 判定
    const objectKind = payload.object_kind || "";

    if (objectKind !== "push") {
      logInfo("webhook_skipped_event", { objectKind });
      res.json({ ok: true, skipped: "not push event", objectKind });
      return;
    }

    // 5. 复用刷新按钮逻辑：withGitLock(syncGitUpdates)
    const after = payload.after || "";
    logInfo("webhook_triggered_sync", { ref, after, repoUrl });

    try {
      const result = await withGitLock(syncGitUpdates);
      logInfo("webhook_sync_done", {
        updated: result.updated,
        reposCount: (result.repos || []).length,
      });
      res.json({ ok: true, triggered: true, sync: result });
    } catch (error) {
      logError("webhook_sync_failed", { error: error.message });
      res.status(500).json({ ok: false, error: error.message });
    }
  })
);

app.use(requireAuth);

// 原始文件（HTML、图片、PDF、Excel、Word）都从这里取，必须在 express.static 之前拦掉
app.use("/preview/docs", (req, res, next) => {
  assertDocAccess(req, ensureInside(docsRoot, path.posix.normalize(decodeUrlPathname(req.path))));
  next();
});

app.use(
  "/preview/docs",
  express.static(docsRoot, {
    dotfiles: "deny",
    etag: false,
    index: false,
    maxAge: 0,
  })
);

app.get("/api/me", (req, res) => {
  res.json({ username: req.user.username, sessionExpiresInDays: 7 });
});

app.post(
  "/api/git/sync",
  asyncHandler(async (req, res) => {
    res.json(await withGitLock(syncGitUpdates));
  })
);

app.post("/api/system/restart", (req, res) => {
  scheduleServiceRestart(req.user.username);
  res.json({ restarting: true, command: "pm2 restart docs" });
});

app.get(
  "/api/tree",
  asyncHandler(async (req, res) => {
    const docsTree = await scanDirectory(docsRoot, "docs");
    const roots = docsTree.children.filter((child) => !isDeniedRoot(req.user, child.path));

    // 目录树现在因用户而异，不允许中间代理缓存后串给其他用户
    res.set("Cache-Control", "private");
    res.json({
      roots,
      refreshedAt: new Date().toISOString(),
    });
    logInfo("tree_loaded", {
      docsChildren: roots.length,
    });
  })
);

app.get(
  "/api/changelog",
  asyncHandler(async (req, res) => {
    const source = await fsp.readFile(changelogPath, "utf8");

    res.json({
      title: "更新日志",
      html: md.render(source),
    });
    logInfo("changelog_loaded");
  })
);

app.get(
  "/api/markdown",
  asyncHandler(async (req, res) => {
    const relativePath = String(req.query.path || "");

    if (!isMarkdownFile(relativePath)) {
      res.status(400).json({ error: "Only Markdown files under docs can be previewed." });
      return;
    }

    const filePath = ensureInside(docsRoot, relativePath);
    assertDocAccess(req, filePath);
    let stat;

    try {
      stat = await fsp.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        logWarn("markdown_preview_missing", { path: relativePath });
        res.status(404).json({ error: "Markdown file not found." });
        return;
      }

      throw error;
    }

    if (!stat.isFile()) {
      logWarn("markdown_preview_not_file", { path: relativePath });
      res.status(404).json({ error: "Markdown file not found." });
      return;
    }

    const source = await fsp.readFile(filePath, "utf8");

    res.json({
      path: relativePath,
      title: path.basename(relativePath),
      html: md.render(source),
    });
    logInfo("markdown_preview_loaded", { path: relativePath });
  })
);

app.get(
  "/api/puml",
  asyncHandler(async (req, res) => {
    const relativePath = String(req.query.path || "");

    if (!isPumlFile(relativePath)) {
      res.status(400).json({ error: "Only PlantUML files under docs can be previewed." });
      return;
    }

    const filePath = ensureInside(docsRoot, relativePath);
    assertDocAccess(req, filePath);
    let stat;

    try {
      stat = await fsp.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        logWarn("puml_preview_missing", { path: relativePath });
        res.status(404).json({ error: "PlantUML file not found." });
        return;
      }

      throw error;
    }

    if (!stat.isFile()) {
      logWarn("puml_preview_not_file", { path: relativePath });
      res.status(404).json({ error: "PlantUML file not found." });
      return;
    }

    const source = stripPlantumlWrapper(await readTextFile(filePath));

    res.json({
      path: relativePath,
      title: path.basename(relativePath),
      source,
      imageUrl: plantumlImageUrl(source),
    });
    logInfo("puml_preview_loaded", { path: relativePath });
  })
);

app.get(
  "/api/markdown/raw",
  asyncHandler(async (req, res) => {
    const relativePath = String(req.query.path || "");

    if (!isMarkdownFile(relativePath)) {
      res.status(400).json({ error: "Only Markdown files under docs can be downloaded." });
      return;
    }

    const filePath = ensureInside(docsRoot, relativePath);
    assertDocAccess(req, filePath);
    let stat;

    try {
      stat = await fsp.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        logWarn("markdown_download_missing", { path: relativePath });
        res.status(404).json({ error: "Markdown file not found." });
        return;
      }

      throw error;
    }

    if (!stat.isFile()) {
      logWarn("markdown_download_not_file", { path: relativePath });
      res.status(404).json({ error: "Markdown file not found." });
      return;
    }

    logInfo("markdown_download_started", { path: relativePath });
    res.attachment(path.basename(relativePath));
    res.sendFile(filePath);
  })
);

app.post(
  "/api/markdown/pdf",
  asyncHandler(async (req, res, next) => {
    const relativePath = String(req.query.path || "");

    if (!isMarkdownFile(relativePath)) {
      res.status(400).json({ error: "Only Markdown files under docs can be exported as PDF." });
      return;
    }

    const filePath = ensureInside(docsRoot, relativePath);
    assertDocAccess(req, filePath);
    let stat;

    try {
      stat = await fsp.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        logWarn("markdown_pdf_missing", { path: relativePath });
        res.status(404).json({ error: "Markdown file not found." });
        return;
      }

      throw error;
    }

    if (!stat.isFile()) {
      logWarn("markdown_pdf_not_file", { path: relativePath });
      res.status(404).json({ error: "Markdown file not found." });
      return;
    }

    logInfo("markdown_pdf_started", { path: relativePath });
    const renderedHtml = String(req.body?.html || "").trim();
    if (renderedHtml.length > maxPdfHtmlLength) {
      res.status(413).json({ error: "Rendered document is too large to export as PDF." });
      return;
    }

    const bodyHtml = renderedHtml || md.render(await fsp.readFile(filePath, "utf8"));
    const body = preparePdfBodyHtml(bodyHtml, filePath);
    const { pdfPath, tempDir } = await renderMarkdownPdf({ body, relativePath, filePath });
    const basename = path.basename(relativePath, path.extname(relativePath));

    res.download(pdfPath, `${basename}.pdf`, (error) => {
      fsp.rm(tempDir, { recursive: true, force: true }).catch((cleanupError) => {
        logWarn("markdown_pdf_cleanup_failed", { path: relativePath, error: cleanupError.message });
      });

      if (error) {
        logError("markdown_pdf_download_failed", { path: relativePath, error: error.message });
        if (!res.headersSent) {
          next(error);
        }
        return;
      }

      logInfo("markdown_pdf_downloaded", { path: relativePath });
    });
  })
);

app.get(
  "/api/comments",
  asyncHandler(async (req, res) => {
    const documentPath = normalizeCommentDocPath(req.query.path);
    assertDocAccess(req, ensureInside(docsRoot, documentPath));
    const rows = commentsStmt.listByPath.all(documentPath);
    logInfo("comments_listed", { documentPath, count: rows.length });
    res.json({
      documentPath,
      comments: rows.map((row) => serializeComment(row, req.user.username)),
    });
  })
);

app.post(
  "/api/comments",
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const documentPath = normalizeCommentDocPath(body.documentPath);
    assertDocAccess(req, ensureInside(docsRoot, documentPath));
    const selectedText = readStringBodyField(body, "selectedText", maxSelectedTextLength);
    const content = readStringBodyField(body, "content", maxCommentContentLength);
    const anchorPrefix = readStringBodyField(body, "anchorPrefix", maxCommentAnchorLength, { allowEmpty: true });
    const anchorSuffix = readStringBodyField(body, "anchorSuffix", maxCommentAnchorLength, { allowEmpty: true });
    const textIndex = Number.isInteger(Number(body.textIndex)) ? Number(body.textIndex) : -1;
    const now = new Date().toISOString();

    const result = commentsStmt.insert.run(
      documentPath,
      selectedText,
      content,
      req.user.username,
      anchorPrefix,
      anchorSuffix,
      textIndex,
      now,
      now
    );
    const row = commentsStmt.findById.get(result.lastInsertRowid);
    logInfo("comment_created", {
      id: row.id,
      documentPath,
      author: req.user.username,
    });
    res.status(201).json(serializeComment(row, req.user.username));
  })
);

function parseCommentId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid comment id.");
    error.status = 400;
    throw error;
  }
  return id;
}

app.patch(
  "/api/comments/:id",
  asyncHandler(async (req, res) => {
    const id = parseCommentId(req.params.id);
    const existing = commentsStmt.findById.get(id);
    if (!existing) {
      res.status(404).json({ error: "Comment not found." });
      return;
    }
    assertDocAccess(req, ensureInside(docsRoot, existing.documentPath));
    if (existing.author !== req.user.username) {
      res.status(403).json({ error: "You can only edit your own comments." });
      return;
    }
    const content = readStringBodyField((req.body || {}), "content", maxCommentContentLength);
    const now = new Date().toISOString();
    commentsStmt.updateContent.run(content, now, id);
    const row = commentsStmt.findById.get(id);
    logInfo("comment_updated", { id, author: req.user.username });
    res.json(serializeComment(row, req.user.username));
  })
);

app.delete(
  "/api/comments/:id",
  asyncHandler(async (req, res) => {
    const id = parseCommentId(req.params.id);
    const existing = commentsStmt.findById.get(id);
    if (!existing) {
      res.status(404).json({ error: "Comment not found." });
      return;
    }
    assertDocAccess(req, ensureInside(docsRoot, existing.documentPath));
    if (existing.author !== req.user.username) {
      res.status(403).json({ error: "You can only delete your own comments." });
      return;
    }
    commentsStmt.deleteById.run(id);
    logInfo("comment_deleted", { id, author: req.user.username });
    res.json({ ok: true });
  })
);

app.get("/", (req, res) => {
  res.sendFile(path.join(publicRoot, "index.html"));
});

app.use((req, res) => {
  res.status(404).json({ error: "Not found." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const status = error.status || error.statusCode || 500;
  const responseBody = {
    error: status === 500 ? "Internal server error." : error.message,
  };
  if (error.clientCode) {
    responseBody.code = error.clientCode;
  }

  logError("request_failed", {
    method: req.method,
    path: req.originalUrl,
    status,
    error: error.message,
  });
  res.status(status).json(responseBody);
});

ensureContentDirs()
  .then(() => {
    app.listen(port, () => {
      console.log(`Docs preview service listening at http://localhost:${port}`);
      withGitLock(bootstrapGitRepos).catch((error) => {
        logError("git_bootstrap_failed", { error: error.message });
      });
    });
  })
  .catch((error) => {
    console.error("Failed to start docs preview service:", error);
    process.exit(1);
  });
