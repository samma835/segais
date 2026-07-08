const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const express = require("express");
const MarkdownIt = require("markdown-it");

const app = express();
const port = Number(process.env.PORT || 3000);

const rootDir = __dirname;
const docsRoot = path.join(rootDir, "docs");
const htmlRoot = path.join(rootDir, "html");
const publicRoot = path.join(rootDir, "public");
const mermaidRoot = path.join(rootDir, "node_modules", "mermaid", "dist");

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
});

const defaultFence = md.renderer.rules.fence;

md.renderer.rules.fence = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const language = token.info.trim().split(/\s+/)[0].toLowerCase();

  if (language === "mermaid") {
    return `<div class="mermaid">${md.utils.escapeHtml(token.content)}</div>`;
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

function toPosixPath(filePath) {
  return filePath.split(path.sep).join("/");
}

function isSupportedFile(kind, filename) {
  const ext = path.extname(filename).toLowerCase();
  if (kind === "docs") {
    return ext === ".md" || ext === ".markdown";
  }
  return ext === ".html" || ext === ".htm";
}

async function scanDirectory(baseDir, kind, relativePath = "") {
  const currentDir = ensureInside(baseDir, relativePath);
  const entries = await fsp.readdir(currentDir, { withFileTypes: true });
  const children = [];

  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) {
      return a.isDirectory() ? -1 : 1;
    }
    return a.name.localeCompare(b.name, "zh-Hans-CN");
  });

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    const childRelativePath = toPosixPath(path.join(relativePath, entry.name));

    if (entry.isDirectory()) {
      const nested = await scanDirectory(baseDir, kind, childRelativePath);
      if (nested.children.length > 0) {
        children.push(nested);
      }
      continue;
    }

    if (entry.isFile() && isSupportedFile(kind, entry.name)) {
      children.push({
        id: `${kind}:${childRelativePath}`,
        name: entry.name,
        type: "file",
        kind,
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
  await fsp.mkdir(htmlRoot, { recursive: true });
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

app.use("/assets", express.static(publicRoot, { index: false }));
app.use("/vendor/mermaid", express.static(mermaidRoot, { index: false }));
app.use(
  "/preview/html",
  express.static(htmlRoot, {
    dotfiles: "deny",
    etag: false,
    index: false,
    maxAge: 0,
  })
);

app.get(
  "/api/tree",
  asyncHandler(async (req, res) => {
    const [docsTree, htmlTree] = await Promise.all([
      scanDirectory(docsRoot, "docs"),
      scanDirectory(htmlRoot, "html"),
    ]);

    res.json({
      roots: [docsTree, htmlTree],
      refreshedAt: new Date().toISOString(),
    });
  })
);

app.get(
  "/api/markdown",
  asyncHandler(async (req, res) => {
    const relativePath = String(req.query.path || "");

    if (!isSupportedFile("docs", relativePath)) {
      res.status(400).json({ error: "Only Markdown files under docs can be previewed." });
      return;
    }

    const filePath = ensureInside(docsRoot, relativePath);
    const stat = await fsp.stat(filePath);

    if (!stat.isFile()) {
      res.status(404).json({ error: "Markdown file not found." });
      return;
    }

    const source = await fsp.readFile(filePath, "utf8");

    res.json({
      path: relativePath,
      title: path.basename(relativePath),
      html: md.render(source),
    });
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
  res.status(status).json({
    error: status === 500 ? "Internal server error." : error.message,
  });
});

ensureContentDirs()
  .then(() => {
    app.listen(port, () => {
      console.log(`Docs preview service listening at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start docs preview service:", error);
    process.exit(1);
  });
