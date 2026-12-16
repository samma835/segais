import mermaid from "/vendor/mermaid/mermaid.esm.min.mjs";

const treeElement = document.querySelector("#tree");
const previewElement = document.querySelector("#preview");
const refreshButton = document.querySelector("#refreshTree");
const changelogButton = document.querySelector("#showChangelog");
const restartButton = document.querySelector("#restartService");
const collapseSidebarButton = document.querySelector("#collapseSidebar");
const restoreSidebarButton = document.querySelector("#restoreSidebar");
const refreshStatus = document.querySelector("#refreshStatus");
const shell = document.querySelector(".shell");
const resizer = document.querySelector("#resizer");

const minSidebarWidth = 220;
const maxSidebarRatio = 0.5;
const maxPreviewTextBytes = 5 * 1024 * 1024;
let activeItem = null;
let currentTree = [];
let previewRequestId = 0;
let imageViewer = null;
let currentUser = null;
let currentComments = [];
let commentUI = null;
let commentAnchors = new Map();
let activeCommentId = null;

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "default",
});

function setPreview(content) {
  previewElement.replaceChildren(content);
}

function showEmptyState(message = "选择左侧文档开始预览", detail = "支持 docs 下的 Markdown、HTML、Excel、Word、PDF、图片、文本、C 源码和 PlantUML 文件。") {
  const container = document.createElement("div");
  container.className = "empty-state";

  const title = document.createElement("h2");
  title.textContent = message;

  const paragraph = document.createElement("p");
  paragraph.textContent = detail;

  container.append(title, paragraph);
  setPreview(container);
}

function showError(message) {
  showEmptyState("预览失败", message);
}

function clearActivePreviewState() {
  document.querySelectorAll(".tree-item.is-active, .tree-summary-link.is-active").forEach((element) => {
    element.classList.remove("is-active");
  });
  changelogButton.classList.remove("is-active");
}

function encodePreviewPath(filePath) {
  return filePath
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function getItemFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const kind = params.get("type");
  const filePath = params.get("path");

  if (kind !== "docs" || !filePath) {
    return null;
  }

  return {
    id: `${kind}:${filePath}`,
    previewSearch: params.get("previewSearch") || "",
    previewHash: params.get("previewHash") || "",
  };
}

function isChangelogUrl() {
  return new URLSearchParams(window.location.search).get("view") === "changelog";
}

// URLSearchParams 默认把空格编码成 +，为了避免链接在 + 处被截断，统一改成 %20
function encodeSpacesInSearch(url) {
  url.search = url.search.replace(/\+/g, "%20");
  return url;
}

function updateUrlForItem(item) {
  const url = new URL(window.location.href);
  url.searchParams.delete("view");
  url.searchParams.set("type", item.kind);
  url.searchParams.set("path", item.path);
  url.searchParams.delete("previewSearch");
  url.searchParams.delete("previewHash");
  if (item.previewSearch) {
    url.searchParams.set("previewSearch", item.previewSearch);
  }
  if (item.previewHash) {
    url.searchParams.set("previewHash", item.previewHash);
  }
  window.history.pushState({ itemId: item.id }, "", encodeSpacesInSearch(url));
}

function updateUrlForChangelog() {
  const url = new URL(window.location.href);
  url.searchParams.delete("type");
  url.searchParams.delete("path");
  url.searchParams.set("view", "changelog");
  window.history.pushState({ view: "changelog" }, "", url);
}

function getItemHref(item) {
  const url = new URL("/", window.location.origin);
  url.searchParams.set("type", item.kind);
  url.searchParams.set("path", item.path);
  if (item.previewSearch) {
    url.searchParams.set("previewSearch", item.previewSearch);
  }
  if (item.previewHash) {
    url.searchParams.set("previewHash", item.previewHash);
  }
  const encodedUrl = encodeSpacesInSearch(url);
  return `${encodedUrl.pathname}${encodedUrl.search}`;
}

function shouldOpenInPreview(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function expandTreeForItem(item) {
  const activeButton = document.querySelector(`[data-node-id="${CSS.escape(item.id)}"]`);
  let current = activeButton?.parentElement;

  while (current) {
    if (current.tagName === "DETAILS") {
      current.open = true;
    }
    current = current.parentElement;
  }
}

function isCurrentPreview(requestId) {
  return requestId === previewRequestId;
}

async function loadMarkdown(item, requestId) {
  const response = await fetch(`/api/markdown?path=${encodeURIComponent(item.path)}`, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Markdown 加载失败");
  }

  const data = await response.json();
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const article = document.createElement("article");
  article.className = "markdown-body";
  article.innerHTML = data.html;
  article.prepend(createMarkdownToolbar(item));
  enhanceMarkdownLinks(article, item);
  enhanceMarkdownImages(article, item);
  setPreview(article);
  enhanceMarkdownTables(article);
  bindCommentSelection(article);

  await renderMermaidDiagrams(article, requestId);
  await renderPlantumlDiagrams(article, requestId);

  if (isCurrentPreview(requestId)) {
    await loadCommentsForActiveItem();
  }
}

async function renderMermaidDiagrams(root, requestId) {
  const diagrams = Array.from(root.querySelectorAll(".mermaid"));
  for (const diagram of diagrams) {
    if (!isCurrentPreview(requestId)) {
      return;
    }

    const source = diagram.textContent;
    try {
      await mermaid.run({ nodes: [diagram] });
    } catch (error) {
      console.error("Mermaid render failed:", error);
      diagram.classList.add("mermaid-error");
      diagram.dataset.error = error.message || "Mermaid 渲染失败";
      diagram.textContent = source;
    }
  }
}

async function renderPlantumlDiagrams(root, requestId) {
  const images = Array.from(root.querySelectorAll(".plantuml-img"));
  for (const image of images) {
    if (!isCurrentPreview(requestId)) {
      return;
    }

    // 已缓存（complete=true）的情况：直接判断 naturalWidth
    if (image.complete) {
      if (image.naturalWidth === 0) {
        replaceWithPlantumlFallback(image);
      }
      continue;
    }

    // 等加载完成（成功或失败都会触发其中一个）
    const outcome = await new Promise((resolve) => {
      image.addEventListener("load", () => resolve("load"), { once: true });
      image.addEventListener("error", () => resolve("error"), { once: true });
    });

    if (!isCurrentPreview(requestId)) {
      return;
    }

    if (outcome === "error" || image.naturalWidth === 0) {
      replaceWithPlantumlFallback(image);
    }
  }
}

function replaceWithPlantumlFallback(image) {
  const source = image.dataset.source || "";
  const container = document.createElement("div");
  container.className = "plantuml-fallback";
  const heading = document.createElement("p");
  heading.textContent = "⚠️ PlantUML 渲染失败，原始代码：";
  const pre = document.createElement("pre");
  pre.textContent = source;
  container.appendChild(heading);
  container.appendChild(pre);
  image.replaceWith(container);
}

function createMarkdownToolbar(item) {
  const toolbar = document.createElement("div");
  toolbar.className = "markdown-toolbar";

  const downloadButton = document.createElement("button");
  downloadButton.className = "markdown-download-link";
  downloadButton.type = "button";
  downloadButton.textContent = "下载原始 .md";
  downloadButton.addEventListener("click", () => downloadMarkdownSource(item, downloadButton));

  const pdfButton = document.createElement("button");
  pdfButton.className = "markdown-download-link";
  pdfButton.type = "button";
  pdfButton.textContent = "下载 PDF";
  pdfButton.addEventListener("click", () => downloadMarkdownPdf(item, pdfButton));

  toolbar.append(downloadButton, pdfButton);
  return toolbar;
}

async function downloadMarkdownSource(item, button) {
  await downloadMarkdownFile(item, button, {
    endpoint: "/api/markdown/raw",
    accept: "text/markdown",
    filename: item.name || item.path.split("/").pop() || "document.md",
    loadingText: "下载中...",
    errorMessage: "原始文档下载失败",
  });
}

async function downloadMarkdownPdf(item, button) {
  await downloadMarkdownFile(item, button, {
    endpoint: "/api/markdown/pdf",
    accept: "application/pdf",
    filename: getPdfFilename(item),
    loadingText: "生成中...",
    errorMessage: "PDF 下载失败",
    method: "POST",
    body: JSON.stringify({ html: getCurrentMarkdownPdfHtml() }),
    headers: { "Content-Type": "application/json" },
    onErrorResponse: async ({ response, data }) => {
      if (response.status < 500 && data.code !== "PDF_BROWSER_MISSING") {
        return false;
      }

      openMarkdownPrintDialog(item);
      showCommentToast("服务端 PDF 生成不可用，已打开浏览器打印，可选择另存为 PDF。");
      return true;
    },
  });
}

function getPdfFilename(item) {
  const filename = item.name || item.path.split("/").pop() || "document.md";
  return filename.replace(/\.(?:md|markdown)$/i, ".pdf");
}

async function downloadMarkdownFile(item, button, options) {
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = options.loadingText;
  try {
    const response = await fetch(`${options.endpoint}?path=${encodeURIComponent(item.path)}`, {
      method: options.method || "GET",
      headers: { Accept: options.accept, ...(options.headers || {}) },
      body: options.body,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      if (options.onErrorResponse && await options.onErrorResponse({ response, data })) {
        return;
      }
      throw new Error(data.error || options.errorMessage);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = options.filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Markdown download failed:", error);
    showCommentToast(`下载失败：${error.message}`, "error");
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

function openMarkdownPrintDialog(item) {
  const article = previewElement.querySelector(".markdown-body");
  if (!article) {
    throw new Error("当前没有可导出的 Markdown 文档");
  }

  const iframe = document.createElement("iframe");
  iframe.className = "pdf-print-frame";
  iframe.title = "PDF 导出";
  iframe.srcdoc = createPrintableMarkdownHtml(item, getCurrentMarkdownPdfHtml());
  document.body.append(iframe);

  const cleanup = () => {
    iframe.remove();
  };

  iframe.addEventListener("load", () => {
    const frameWindow = iframe.contentWindow;
    if (!frameWindow) {
      cleanup();
      return;
    }

    frameWindow.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(() => {
      frameWindow.focus();
      frameWindow.print();
      setTimeout(cleanup, 60000);
    }, 300);
  }, { once: true });
}

function createPrintableMarkdownHtml(item, html) {
  const title = escapeHtml(item.name || item.path.split("/").pop() || "document");
  const baseHref = escapeHtml(getMarkdownBaseHref(item.path));
  const stylesheetHref = new URL("/assets/styles.css", window.location.origin).href;

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <base href="${baseHref}">
    <title>${title}</title>
    <link rel="stylesheet" href="${stylesheetHref}">
    <style>
      @page { margin: 14mm; }
      html, body { width: auto; height: auto; }
      body { overflow: visible; background: #ffffff; }
      .markdown-body {
        width: auto;
        max-width: none;
        margin: 0;
        padding: 0;
      }
      .markdown-table-wrap { overflow: visible; }
      .markdown-toolbar,
      .column-resize-handle { display: none; }
      .mermaid svg {
        max-width: 100%;
        height: auto;
      }
    </style>
  </head>
  <body>
    <article class="markdown-body">${html}</article>
  </body>
</html>`;
}

function getMarkdownBaseHref(filePath) {
  const markdownDir = filePath.split("/").slice(0, -1).join("/");
  const basePath = markdownDir ? `/preview/docs/${encodePreviewPath(markdownDir)}/` : "/preview/docs/";
  return new URL(basePath, window.location.origin).href;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getCurrentMarkdownPdfHtml() {
  const article = previewElement.querySelector(".markdown-body");
  if (!article) {
    return "";
  }

  const clone = article.cloneNode(true);
  clone.querySelector(".markdown-toolbar")?.remove();
  clone.querySelectorAll(".column-resize-handle").forEach((handle) => handle.remove());
  return clone.innerHTML;
}

async function openChangelog({ updateUrl = true } = {}) {
  const requestId = ++previewRequestId;
  activeItem = null;
  if (updateUrl) {
    updateUrlForChangelog();
  }

  clearActivePreviewState();
  changelogButton.classList.add("is-active");

  try {
    const response = await fetch("/api/changelog", {
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "更新日志加载失败");
    }

    const data = await response.json();
    if (!isCurrentPreview(requestId)) {
      return;
    }

    const article = document.createElement("article");
    article.className = "markdown-body changelog-body";
    article.innerHTML = data.html;
    setPreview(article);
    enhanceMarkdownTables(article);
    clearCommentsPanel();
  } catch (error) {
    if (isCurrentPreview(requestId)) {
      console.error("Changelog load failed:", error);
      showError(error.message);
    }
  }
}

function enhanceMarkdownTables(root) {
  root.querySelectorAll("table").forEach((table) => {
    wrapScrollableTable(table);
    makeTableResizable(table);
  });
}

function wrapScrollableTable(table) {
  if (table.parentElement?.classList.contains("markdown-table-wrap")) {
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "markdown-table-wrap";
  table.parentNode.insertBefore(wrapper, table);
  wrapper.append(table);
}

function makeTableResizable(table) {
  if (table.dataset.resizable === "true") {
    return;
  }

  const sizingRow = table.tHead?.rows[0] || table.rows[0];
  if (!sizingRow) {
    return;
  }

  table.dataset.resizable = "true";
  const cells = Array.from(sizingRow.cells);
  const colgroup = document.createElement("colgroup");

  cells.forEach((cell) => {
    const col = document.createElement("col");
    col.style.width = `${Math.max(cell.getBoundingClientRect().width, 96)}px`;
    colgroup.append(col);
  });

  table.prepend(colgroup);
  table.style.width = `${Math.max(table.getBoundingClientRect().width, table.parentElement.clientWidth)}px`;
  table.style.tableLayout = "fixed";

  cells.forEach((cell, index) => {
    cell.classList.add("resizable-column");

    const handle = document.createElement("span");
    handle.className = "column-resize-handle";
    handle.setAttribute("aria-hidden", "true");
    handle.addEventListener("pointerdown", (event) => {
      startColumnResize(event, table, colgroup.children[index]);
    });
    cell.append(handle);
  });
}

function startColumnResize(event, table, col) {
  event.preventDefault();

  const startX = event.clientX;
  const startColWidth = Number.parseFloat(col.style.width) || 96;
  const startTableWidth = table.getBoundingClientRect().width;
  const minColWidth = 72;

  function resize(moveEvent) {
    const nextColWidth = Math.max(minColWidth, startColWidth + moveEvent.clientX - startX);
    col.style.width = `${nextColWidth}px`;
    table.style.width = `${Math.max(startTableWidth - startColWidth + nextColWidth, table.parentElement.clientWidth)}px`;
  }

  function stopResize() {
    document.body.classList.remove("is-column-resizing");
    window.removeEventListener("pointermove", resize);
    window.removeEventListener("pointerup", stopResize);
  }

  document.body.classList.add("is-column-resizing");
  window.addEventListener("pointermove", resize);
  window.addEventListener("pointerup", stopResize, { once: true });
}

function getDocumentFormat(filePath) {
  const cleanPath = filePath.split(/[?#]/)[0].toLowerCase();
  if (cleanPath.endsWith(".md") || cleanPath.endsWith(".markdown")) {
    return "markdown";
  }

  if (cleanPath.endsWith(".html") || cleanPath.endsWith(".htm")) {
    return "html";
  }

  if (cleanPath.endsWith(".xlsx")) {
    return "xlsx";
  }

  if (cleanPath.endsWith(".docx")) {
    return "docx";
  }

  if (cleanPath.endsWith(".txt")) {
    return "text";
  }

  if (cleanPath.endsWith(".c")) {
    return "c";
  }

  if (cleanPath.endsWith(".pdf")) {
    return "pdf";
  }

  if (cleanPath.endsWith(".puml") || cleanPath.endsWith(".plantuml")) {
    return "puml";
  }

  if (cleanPath.endsWith(".png") || cleanPath.endsWith(".jpg") || cleanPath.endsWith(".jpeg")) {
    return "image";
  }

  return null;
}

function decodePreviewPath(filePath) {
  try {
    return filePath
      .split("/")
      .map((part) => decodeURIComponent(part))
      .join("/");
  } catch (error) {
    return filePath;
  }
}

function resolveMarkdownDocumentLink(href, markdownPath) {
  if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href)) {
    return null;
  }

  const markdownDir = markdownPath.split("/").slice(0, -1).join("/");
  const basePath = markdownDir ? `/preview/docs/${encodePreviewPath(markdownDir)}/` : "/preview/docs/";
  const resolvedUrl = new URL(href, new URL(basePath, window.location.origin));
  const previewPrefix = "/preview/docs/";

  if (resolvedUrl.origin !== window.location.origin || !resolvedUrl.pathname.startsWith(previewPrefix)) {
    return null;
  }

  const targetPath = decodePreviewPath(resolvedUrl.pathname.slice(previewPrefix.length));
  const format = getDocumentFormat(targetPath);
  if (!format) {
    return null;
  }

  return {
    id: `docs:${targetPath}`,
    name: targetPath.split("/").pop(),
    type: "file",
    kind: "docs",
    format,
    path: targetPath,
    previewSearch: resolvedUrl.search,
    previewHash: resolvedUrl.hash,
  };
}

function enhanceMarkdownLinks(root, item) {
  root.querySelectorAll("a[href]").forEach((link) => {
    const target = resolveMarkdownDocumentLink(link.getAttribute("href") || "", item.path);
    if (!target) {
      return;
    }

    link.href = getItemHref(target);
    link.addEventListener("click", (event) => {
      if (!shouldOpenInPreview(event)) {
        return;
      }

      event.preventDefault();
      const treeItem = findNodeById(currentTree, target.id);
      openItem({ ...(treeItem || target), previewSearch: target.previewSearch, previewHash: target.previewHash });
    });
  });
}

function resolveMarkdownImageUrl(src, markdownPath) {
  if (!src || /^(?:[a-z][a-z\d+.-]*:|\/\/|\/|#)/i.test(src)) {
    return src;
  }

  const markdownDir = markdownPath.split("/").slice(0, -1).join("/");
  const basePath = markdownDir ? `/preview/docs/${encodePreviewPath(markdownDir)}/` : "/preview/docs/";
  const baseUrl = new URL(basePath, window.location.origin);
  const resolvedUrl = new URL(src, baseUrl);

  return `${resolvedUrl.pathname}${resolvedUrl.search}${resolvedUrl.hash}`;
}

function getImageName(src) {
  try {
    const url = new URL(src, window.location.href);
    return decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "image");
  } catch (error) {
    return "image";
  }
}

function enhanceMarkdownImages(root, item) {
  const images = Array.from(root.querySelectorAll("img"));
  const viewableImages = images.flatMap((image) => {
    const src = resolveMarkdownImageUrl(image.getAttribute("src") || "", item.path);
    if (!src) {
      return [];
    }

    image.src = src;
    image.classList.add("previewable-image");
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("title", "查看大图");

    return [{
      element: image,
      src,
      alt: image.getAttribute("alt") || "",
      name: getImageName(src),
    }];
  });

  viewableImages.forEach((imageItem, index) => {
    imageItem.element.addEventListener("click", (event) => {
      event.preventDefault();
      openImageViewer(viewableImages, index);
    });
    imageItem.element.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }

      event.preventDefault();
      openImageViewer(viewableImages, index);
    });
  });
}

function ensureImageViewer() {
  if (imageViewer) {
    return imageViewer;
  }

  const overlay = document.createElement("div");
  overlay.className = "image-viewer";
  overlay.hidden = true;

  const toolbar = document.createElement("div");
  toolbar.className = "image-viewer-toolbar";

  const counter = document.createElement("span");
  counter.className = "image-viewer-counter";

  const saveLink = document.createElement("a");
  saveLink.className = "image-viewer-action";
  saveLink.textContent = "保存";
  saveLink.target = "_blank";
  saveLink.rel = "noopener";

  const closeButton = document.createElement("button");
  closeButton.className = "image-viewer-action";
  closeButton.type = "button";
  closeButton.textContent = "关闭";
  closeButton.addEventListener("click", closeImageViewer);

  const prevButton = document.createElement("button");
  prevButton.className = "image-viewer-nav image-viewer-prev";
  prevButton.type = "button";
  prevButton.setAttribute("aria-label", "上一张");
  prevButton.textContent = "‹";
  prevButton.addEventListener("click", () => moveImageViewer(-1));

  const nextButton = document.createElement("button");
  nextButton.className = "image-viewer-nav image-viewer-next";
  nextButton.type = "button";
  nextButton.setAttribute("aria-label", "下一张");
  nextButton.textContent = "›";
  nextButton.addEventListener("click", () => moveImageViewer(1));

  const image = document.createElement("img");
  image.className = "image-viewer-image";
  image.alt = "";

  const caption = document.createElement("div");
  caption.className = "image-viewer-caption";

  toolbar.append(counter, saveLink, closeButton);
  overlay.append(toolbar, prevButton, image, nextButton, caption);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) {
      closeImageViewer();
    }
  });

  document.body.append(overlay);
  imageViewer = {
    overlay,
    image,
    caption,
    counter,
    saveLink,
    prevButton,
    nextButton,
    images: [],
    index: 0,
  };

  return imageViewer;
}

function renderImageViewer() {
  const viewer = ensureImageViewer();
  const item = viewer.images[viewer.index];

  viewer.image.src = item.src;
  viewer.image.alt = item.alt;
  viewer.caption.textContent = item.alt || item.name;
  viewer.counter.textContent = `${viewer.index + 1} / ${viewer.images.length}`;
  viewer.saveLink.href = item.src;
  viewer.saveLink.download = item.name;
  viewer.prevButton.disabled = viewer.images.length <= 1;
  viewer.nextButton.disabled = viewer.images.length <= 1;
}

function openImageViewer(images, index) {
  if (images.length === 0) {
    return;
  }

  const viewer = ensureImageViewer();
  viewer.images = images;
  viewer.index = index;
  renderImageViewer();
  viewer.overlay.hidden = false;
  document.body.classList.add("is-image-viewing");
}

function closeImageViewer() {
  if (!imageViewer) {
    return;
  }

  imageViewer.overlay.hidden = true;
  imageViewer.image.removeAttribute("src");
  document.body.classList.remove("is-image-viewing");
}

function moveImageViewer(offset) {
  if (!imageViewer || imageViewer.images.length <= 1) {
    return;
  }

  imageViewer.index = (imageViewer.index + offset + imageViewer.images.length) % imageViewer.images.length;
  renderImageViewer();
}

function loadHtml(item, requestId) {
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const frame = document.createElement("iframe");
  frame.className = "html-preview";
  frame.title = item.name;
  frame.sandbox = "allow-forms allow-modals allow-popups allow-same-origin allow-scripts";
  frame.src = `/preview/docs/${encodePreviewPath(item.path)}${item.previewSearch || ""}${item.previewHash || ""}`;
  setPreview(frame);
  clearCommentsPanel();
}

function createFileToolbar(item, label) {
  const toolbar = document.createElement("div");
  toolbar.className = "file-toolbar";

  const downloadLink = document.createElement("a");
  downloadLink.className = "file-download-link";
  downloadLink.textContent = label;
  downloadLink.href = `/preview/docs/${encodePreviewPath(item.path)}`;
  downloadLink.download = item.name;
  downloadLink.setAttribute("role", "button");

  toolbar.appendChild(downloadLink);
  return toolbar;
}

function decodeTextBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder("utf-8").decode(bytes);

  if (!utf8.includes("�")) {
    return utf8;
  }

  try {
    return new TextDecoder("gbk").decode(bytes);
  } catch (error) {
    return utf8;
  }
}

async function fetchTextFile(item) {
  const response = await fetch(`/preview/docs/${encodePreviewPath(item.path)}`, {
    headers: { Accept: "text/plain" },
  });

  if (!response.ok) {
    throw new Error(`文件加载失败（HTTP ${response.status}）`);
  }

  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > maxPreviewTextBytes) {
    throw new Error("文件过大，请下载后查看。");
  }

  return decodeTextBuffer(await response.arrayBuffer());
}

async function loadText(item, requestId) {
  const content = await fetchTextFile(item);
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("article");
  container.className = "text-preview-wrapper";
  container.appendChild(createFileToolbar(item, "下载原始文件"));

  const pre = document.createElement("pre");
  pre.className = "text-preview";
  pre.textContent = content;

  container.appendChild(pre);

  setPreview(container);
  clearCommentsPanel();
}

async function loadCCode(item, requestId) {
  const content = await fetchTextFile(item);
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("article");
  container.className = "text-preview-wrapper";
  container.appendChild(createFileToolbar(item, "下载原始文件"));

  const pre = document.createElement("pre");
  pre.className = "code-preview";

  const code = document.createElement("code");
  code.className = "language-c";
  code.textContent = content;
  pre.appendChild(code);

  container.appendChild(pre);

  setPreview(container);
  clearCommentsPanel();

  if (window.Prism) {
    window.Prism.highlightElement(code);
  }
}

function loadPdf(item, requestId) {
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("div");
  container.className = "pdf-preview-wrapper";
  container.appendChild(createFileToolbar(item, "下载原始 PDF"));

  const frame = document.createElement("iframe");
  frame.className = "pdf-preview";
  frame.title = item.name;
  frame.src = `/preview/docs/${encodePreviewPath(item.path)}`;
  container.appendChild(frame);

  setPreview(container);
  clearCommentsPanel();
}

function loadImage(item, requestId) {
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("div");
  container.className = "image-preview-wrapper";
  container.appendChild(createFileToolbar(item, "下载原始图片"));

  const image = document.createElement("img");
  image.className = "image-preview";
  image.alt = item.name;
  image.src = `/preview/docs/${encodePreviewPath(item.path)}`;

  const viewableImages = [{
    element: image,
    src: image.src,
    alt: item.name,
    name: item.name,
  }];

  image.classList.add("previewable-image");
  image.tabIndex = 0;
  image.setAttribute("role", "button");
  image.setAttribute("title", "查看大图");

  image.addEventListener("click", (event) => {
    event.preventDefault();
    openImageViewer(viewableImages, 0);
  });

  image.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    event.preventDefault();
    openImageViewer(viewableImages, 0);
  });

  container.appendChild(image);

  setPreview(container);
  clearCommentsPanel();
}

async function loadPuml(item, requestId) {
  const response = await fetch(`/api/puml?path=${encodeURIComponent(item.path)}`, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "PlantUML 加载失败");
  }

  const data = await response.json();
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("article");
  container.className = "puml-preview";
  container.appendChild(createFileToolbar(item, "下载原始文件"));

  const image = document.createElement("img");
  image.className = "plantuml-img";
  image.alt = "PlantUML diagram";
  image.src = data.imageUrl;
  image.dataset.source = data.source;
  image.loading = "lazy";
  container.appendChild(image);

  const details = document.createElement("details");
  details.className = "puml-source";

  const summary = document.createElement("summary");
  summary.textContent = "查看源码";

  const pre = document.createElement("pre");
  pre.className = "text-preview";
  pre.textContent = data.source;

  details.append(summary, pre);
  container.appendChild(details);

  setPreview(container);
  clearCommentsPanel();

  await renderPlantumlDiagrams(container, requestId);
}

async function loadXlsx(item, requestId) {
  if (!isCurrentPreview(requestId)) {
    return;
  }

  if (!window.XLSX) {
    throw new Error("Excel 解析库未加载，请刷新页面重试。");
  }

  const url = `/preview/docs/${encodePreviewPath(item.path)}`;
  const response = await fetch(url, { headers: { Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
  if (!response.ok) {
    throw new Error(`Excel 文件加载失败（HTTP ${response.status}）`);
  }

  const buffer = await response.arrayBuffer();
  if (!isCurrentPreview(requestId)) {
    return;
  }

  let workbook;
  try {
    workbook = window.XLSX.read(buffer, { type: "array", cellDates: true, cellNF: true, cellStyles: true });
  } catch (error) {
    console.error("XLSX parse failed:", error);
    throw new Error(`Excel 解析失败：${error.message || error}`);
  }

  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("article");
  container.className = "xlsx-preview";
  container.appendChild(createXlsxToolbar(item));
  container.appendChild(renderXlsxWorkbook(workbook));

  setPreview(container);
  clearCommentsPanel();
}

async function loadDocx(item, requestId) {
  if (!isCurrentPreview(requestId)) {
    return;
  }

  if (!window.docx || !window.JSZip) {
    throw new Error("Word 解析库未加载，请刷新页面重试。");
  }

  const response = await fetch(`/preview/docs/${encodePreviewPath(item.path)}`, {
    headers: { Accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  });
  if (!response.ok) {
    throw new Error(`Word 文件加载失败（HTTP ${response.status}）`);
  }

  const buffer = await response.arrayBuffer();
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const container = document.createElement("article");
  container.className = "docx-preview-wrapper";
  container.appendChild(createFileToolbar(item, "下载原始 Word"));

  const body = document.createElement("div");
  body.className = "docx-preview";
  container.appendChild(body);

  setPreview(container);
  clearCommentsPanel();

  try {
    await window.docx.renderAsync(buffer, body, body);
  } catch (error) {
    console.error("DOCX render failed:", error);
    throw new Error(`Word 文档解析失败：${error.message || error}`);
  }
}

function createXlsxToolbar(item) {
  const toolbar = document.createElement("div");
  toolbar.className = "xlsx-toolbar";

  const downloadLink = document.createElement("a");
  downloadLink.className = "xlsx-download-link";
  downloadLink.textContent = "下载原始 .xlsx";
  downloadLink.href = `/preview/docs/${encodePreviewPath(item.path)}`;
  downloadLink.download = item.name;
  downloadLink.setAttribute("role", "button");

  toolbar.append(downloadLink);
  return toolbar;
}

function renderXlsxWorkbook(workbook) {
  const wrapper = document.createElement("div");
  wrapper.className = "xlsx-workbook";

  const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
  if (sheetNames.length === 0) {
    const empty = document.createElement("p");
    empty.className = "xlsx-empty";
    empty.textContent = "这个 Excel 文件没有任何工作表。";
    wrapper.appendChild(empty);
    return wrapper;
  }

  if (sheetNames.length > 1) {
    const tabs = document.createElement("div");
    tabs.className = "xlsx-sheet-tabs";
    tabs.setAttribute("role", "tablist");

    const panels = document.createElement("div");
    panels.className = "xlsx-sheet-panels";

    sheetNames.forEach((sheetName, index) => {
      const tabId = `xlsx-sheet-${index}`;
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "xlsx-sheet-tab";
      tab.setAttribute("role", "tab");
      tab.id = `${tabId}-tab`;
      tab.setAttribute("aria-controls", tabId);
      tab.setAttribute("aria-selected", "false");
      tab.tabIndex = index === 0 ? 0 : -1;
      tab.textContent = sheetName || `Sheet${index + 1}`;
      tab.addEventListener("click", () => activateSheetTab(tabs, panels, index));

      tabs.appendChild(tab);

      const panel = document.createElement("section");
      panel.className = "xlsx-sheet-panel";
      panel.id = tabId;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", `${tabId}-tab`);
      panel.hidden = index !== 0;
      panel.appendChild(renderXlsxSheet(workbook.Sheets[sheetName]));

      panels.appendChild(panel);
    });

    wrapper.append(tabs, panels);
  } else {
    const panel = document.createElement("section");
    panel.className = "xlsx-sheet-panel";
    panel.appendChild(renderXlsxSheet(workbook.Sheets[sheetNames[0]]));
    wrapper.appendChild(panel);
  }

  return wrapper;
}

function activateSheetTab(tabsContainer, panelsContainer, activeIndex) {
  const tabs = Array.from(tabsContainer.children);
  const panels = Array.from(panelsContainer.children);

  tabs.forEach((tab, index) => {
    const isActive = index === activeIndex;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", isActive ? "true" : "false");
    tab.tabIndex = isActive ? 0 : -1;
  });

  panels.forEach((panel, index) => {
    panel.hidden = index !== activeIndex;
  });
}

function renderXlsxSheet(sheet) {
  const wrap = document.createElement("div");
  wrap.className = "xlsx-sheet";

  if (!sheet) {
    const empty = document.createElement("p");
    empty.className = "xlsx-empty";
    empty.textContent = "这个工作表为空。";
    wrap.appendChild(empty);
    return wrap;
  }

  const ref = sheet["!ref"];
  let range;
  try {
    range = window.XLSX.utils.decode_range(ref || "A1");
  } catch (error) {
    console.error("decode_range failed:", error);
    const empty = document.createElement("p");
    empty.className = "xlsx-empty";
    empty.textContent = `工作表解析失败：${error.message || error}`;
    wrap.appendChild(empty);
    return wrap;
  }

  if (!ref || !Number.isInteger(range.s.r) || !Number.isInteger(range.e.r)) {
    const empty = document.createElement("p");
    empty.className = "xlsx-empty";
    empty.textContent = "这个工作表为空。";
    wrap.appendChild(empty);
    return wrap;
  }

  const rows = [];
  for (let rowIndex = range.s.r; rowIndex <= range.e.r; rowIndex += 1) {
    const row = [];
    let hasValue = false;
    for (let colIndex = range.s.c; colIndex <= range.e.c; colIndex += 1) {
      const address = window.XLSX.utils.encode_cell({ r: rowIndex, c: colIndex });
      const cell = sheet[address];
      row.push(cell || null);
      if (cell && cell.v !== undefined && cell.v !== null && cell.v !== "") {
        hasValue = true;
      }
    }
    if (rowIndex === range.s.r || hasValue) {
      rows.push(row);
    }
  }

  if (rows.length === 0 || rows.every((row) => row.every((cell) => !cell))) {
    const empty = document.createElement("p");
    empty.className = "xlsx-empty";
    empty.textContent = "这个工作表为空。";
    wrap.appendChild(empty);
    return wrap;
  }

  const tableWrap = document.createElement("div");
  tableWrap.className = "xlsx-table-wrap";

  const table = document.createElement("table");
  table.className = "xlsx-table";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  rows[0].forEach((cell) => {
    const th = document.createElement("th");
    applyXlsxCellStyle(th, cell);
    th.textContent = formatXlsxCell(cell);
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const tr = document.createElement("tr");
    rows[rowIndex].forEach((cell) => {
      const td = document.createElement("td");
      applyXlsxCellStyle(td, cell);
      td.textContent = formatXlsxCell(cell);
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  tableWrap.appendChild(table);
  wrap.appendChild(tableWrap);
  return wrap;
}

function applyXlsxCellStyle(element, cell) {
  const style = buildXlsxCellStyle(cell);
  if (style) {
    element.setAttribute("style", style);
  }
}

function buildXlsxCellStyle(cell) {
  if (!cell || !cell.s) {
    return null;
  }

  const declarations = [];

  const fillColor = normalizeXlsxColor(cell.s.fgColor);
  if (fillColor) {
    declarations.push(`background-color:${fillColor}`);
  }

  const fontColor = normalizeXlsxColor(cell.s.color);
  if (fontColor) {
    declarations.push(`color:${fontColor}`);
  }

  const font = cell.s.font || {};
  if (font.bold) {
    declarations.push("font-weight:700");
  }
  if (font.italic) {
    declarations.push("font-style:italic");
  }
  if (font.underline) {
    declarations.push("text-decoration:underline");
  }
  if (font.strike) {
    declarations.push("text-decoration:line-through");
  }
  if (Number.isFinite(font.sz) && font.sz > 0) {
    declarations.push(`font-size:${font.sz}pt`);
  }

  const alignment = cell.s.alignment || {};
  if (alignment.horizontal === "left" || alignment.horizontal === "center" || alignment.horizontal === "right") {
    declarations.push(`text-align:${alignment.horizontal}`);
  }
  if (alignment.vertical === "top" || alignment.vertical === "middle" || alignment.vertical === "bottom") {
    declarations.push(`vertical-align:${alignment.vertical}`);
  }
  if (alignment.wrapText) {
    declarations.push("white-space:pre-wrap");
  }

  return declarations.length > 0 ? declarations.join(";") : null;
}

function normalizeXlsxColor(color) {
  if (!color || typeof color !== "object") {
    return null;
  }

  const raw = color.rgb;
  if (typeof raw === "string") {
    const trimmed = raw.replace(/^#/, "");
    if (/^[0-9a-fA-F]{8}$/.test(trimmed)) {
      return `#${trimmed.slice(2)}`;
    }
    if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
      return `#${trimmed}`;
    }
  }

  if (typeof raw === "string" && /^#?[0-9a-fA-F]{6}$/.test(raw)) {
    return `#${raw.replace(/^#/, "")}`;
  }

  return null;
}

function formatXlsxCell(cell) {
  if (!cell) {
    return "";
  }

  if (cell.w !== undefined && cell.w !== null && cell.w !== "") {
    return String(cell.w);
  }

  const value = cell.v;
  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return "";
    }
    const pad = (n) => String(n).padStart(2, "0");
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error) {
      return String(value);
    }
  }

  return String(value);
}

async function openItem(item, { updateUrl = true } = {}) {
  if (item.type !== "file") {
    return;
  }

  const requestId = ++previewRequestId;
  activeItem = item;
  if (updateUrl) {
    updateUrlForItem(item);
  }

  expandTreeForItem(item);
  clearActivePreviewState();
  document.querySelector(`[data-node-id="${CSS.escape(item.id)}"]`)?.classList.add("is-active");

  try {
    if (item.format === "html") {
      loadHtml(item, requestId);
    } else if (item.format === "xlsx") {
      await loadXlsx(item, requestId);
    } else if (item.format === "docx") {
      await loadDocx(item, requestId);
    } else if (item.format === "text") {
      await loadText(item, requestId);
    } else if (item.format === "c") {
      await loadCCode(item, requestId);
    } else if (item.format === "pdf") {
      loadPdf(item, requestId);
    } else if (item.format === "puml") {
      await loadPuml(item, requestId);
    } else if (item.format === "image") {
      loadImage(item, requestId);
    } else {
      await loadMarkdown(item, requestId);
    }
  } catch (error) {
    if (isCurrentPreview(requestId)) {
      console.error("Preview failed:", error);
      showError(error.message);
    }
  }
}

function renderDirectoryView(node) {
  const container = document.createElement("article");
  container.className = "directory-view";

  const title = document.createElement("h2");
  title.textContent = node.name;
  container.append(title);

  const children = Array.isArray(node.children) ? node.children : [];

  if (children.length === 0) {
    const empty = document.createElement("p");
    empty.className = "directory-empty";
    empty.textContent = "该目录下暂无文档";
    container.append(empty);
    return container;
  }

  const list = document.createElement("ul");
  list.className = "directory-list";

  children.forEach((child) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.className = child.type === "directory" ? "directory-entry is-directory" : "directory-entry";
    link.href = getItemHref(child);
    link.textContent = child.name;
    link.addEventListener("click", (event) => {
      if (!shouldOpenInPreview(event)) {
        return;
      }

      event.preventDefault();
      if (child.type === "directory") {
        openDirectory(child);
      } else {
        openItem(child);
      }
    });

    item.append(link);
    list.append(item);
  });

  container.append(list);
  return container;
}

function openDirectory(node, { updateUrl = true, expand = true } = {}) {
  ++previewRequestId;
  activeItem = node;

  if (updateUrl) {
    updateUrlForItem(node);
  }

  if (expand) {
    expandTreeForItem(node);
  }

  clearActivePreviewState();
  document.querySelector(`[data-node-id="${CSS.escape(node.id)}"]`)?.classList.add("is-active");

  setPreview(renderDirectoryView(node));
  clearCommentsPanel();
}

async function openItemFromUrl({ replaceMissing = false } = {}) {
  if (isChangelogUrl()) {
    await openChangelog({ updateUrl: false });
    return true;
  }

  const route = getItemFromUrl();
  if (!route) {
    return false;
  }

  const item = findNodeById(currentTree, route.id);
  if (!item) {
    if (replaceMissing) {
      activeItem = null;
      showEmptyState("链接中的文件或目录不存在", "请刷新目录或选择左侧目录中的其他文档。");
    }
    return false;
  }

  const target = { ...item, previewSearch: route.previewSearch, previewHash: route.previewHash };
  if (target.type === "directory") {
    openDirectory(target, { updateUrl: false });
  } else {
    await openItem(target, { updateUrl: false });
  }
  return true;
}

function createTreeNode(node) {
  const wrapper = document.createElement("div");
  wrapper.className = "tree-node";

  if (node.type === "directory") {
    const details = document.createElement("details");
    details.open = node.path === "";

    const summary = document.createElement("summary");
    summary.className = "tree-summary";

    const link = document.createElement("a");
    link.className = "tree-summary-link";
    link.href = getItemHref(node);
    link.dataset.nodeId = node.id;
    link.textContent = node.name;
    link.addEventListener("click", (event) => {
      if (!shouldOpenInPreview(event)) {
        return;
      }

      // 展开/收起在这里统一处理，避免各浏览器对 summary 内链接的默认行为不一致
      event.preventDefault();
      event.stopPropagation();
      const details = link.closest("details");
      if (details) {
        details.open = !details.open;
      }
      openDirectory(node, { expand: false });
    });

    summary.append(link);

    const group = document.createElement("div");
    group.className = "tree-group";

    if (node.children.length === 0) {
      const empty = document.createElement("div");
      empty.className = "tree-empty";
      empty.textContent = "暂无文件";
      group.append(empty);
    } else {
      node.children.forEach((child) => {
        group.append(createTreeNode(child));
      });
    }

    details.append(summary, group);
    wrapper.append(details);
    return wrapper;
  }

  const link = document.createElement("a");
  link.className = "tree-item";
  link.href = getItemHref(node);
  link.dataset.nodeId = node.id;
  link.textContent = node.name;
  link.addEventListener("click", (event) => {
    if (!shouldOpenInPreview(event)) {
      return;
    }

    event.preventDefault();
    openItem(node);
  });

  wrapper.append(link);
  return wrapper;
}

function findNodeById(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    if (node.children) {
      const child = findNodeById(node.children, id);
      if (child) {
        return child;
      }
    }
  }

  return null;
}

async function loadTree({ reloadPreview = false } = {}) {
  try {
    const response = await fetch("/api/tree", { headers: { Accept: "application/json" } });

    if (!response.ok) {
      throw new Error("目录加载失败");
    }

    const data = await response.json();
    currentTree = data.roots;
    if (currentTree.length === 0) {
      const empty = document.createElement("div");
      empty.className = "tree-empty";
      empty.textContent = "暂无文件";
      treeElement.replaceChildren(empty);
    } else {
      treeElement.replaceChildren(...currentTree.map(createTreeNode));
    }

    if (reloadPreview) {
      const openedFromUrl = await openItemFromUrl({ replaceMissing: true });
      if (openedFromUrl) {
        return;
      }
    }

    if (activeItem && reloadPreview) {
      const freshItem = findNodeById(currentTree, activeItem.id);
      if (!freshItem) {
        activeItem = null;
        showEmptyState("当前文件或目录已不存在", "请选择左侧目录中的其他文档。");
      } else if (freshItem.type === "directory") {
        openDirectory(freshItem);
      } else {
        await openItem(freshItem);
      }
    }
  } catch (error) {
    console.error("Tree load failed:", error);
    refreshStatus.textContent = `刷新失败：${error.message}`;
    showError(error.message);
  }
}

async function syncGitUpdates() {
  const response = await fetch("/api/git/sync", {
    method: "POST",
    headers: { Accept: "application/json" },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Git 同步失败");
  }

  return data;
}

async function refreshDocs() {
  cancelRefreshStatusClear();
  refreshButton.disabled = true;
  refreshStatus.textContent = "检查更新中...";

  try {
    const syncResult = await syncGitUpdates();

    if (syncResult.enabled && (syncResult.updated || syncResult.cloned)) {
      refreshStatus.textContent = "已拉取更新，刷新目录中...";
    } else {
      refreshStatus.textContent = "刷新目录中...";
    }

    await loadTree({ reloadPreview: true });
    refreshStatus.textContent = summarizeSyncResult(syncResult);
    scheduleRefreshStatusClear(2000);
  } catch (error) {
    console.error("Refresh failed:", error);
    refreshStatus.textContent = `刷新失败：${error.message}`;
  } finally {
    refreshButton.disabled = false;
  }
}

let refreshStatusClearTimer = null;
function scheduleRefreshStatusClear(delay) {
  cancelRefreshStatusClear();
  refreshStatusClearTimer = window.setTimeout(() => {
    refreshStatus.textContent = "";
    refreshStatusClearTimer = null;
  }, delay);
}
function cancelRefreshStatusClear() {
  if (refreshStatusClearTimer !== null) {
    clearTimeout(refreshStatusClearTimer);
    refreshStatusClearTimer = null;
  }
}

function summarizeSyncResult(result) {
  if (!result || !result.enabled) {
    return "";
  }
  const repos = Array.isArray(result.repos) ? result.repos : [];
  if (repos.length === 0) {
    return "";
  }
  const okRepos = repos.filter((repo) => repo && repo.ok);
  const failedRepos = repos.filter((repo) => repo && !repo.ok);
  const parts = [];
  okRepos.forEach((repo) => {
    if (repo.cloned) {
      parts.push(`${repo.name} 已克隆到 ${repo.head || ""}`.trim());
    } else if (repo.updated) {
      parts.push(`${repo.name} 已更新到 ${repo.head || ""}`.trim());
    } else {
      parts.push(`${repo.name} 无更新（${repo.head || ""}）`.trim());
    }
  });
  failedRepos.forEach((repo) => {
    parts.push(`${repo.name} 同步失败：${repo.error || "未知错误"}`);
  });
  return parts.join("；");
}

async function restartService() {
  if (!window.confirm("确定要重启服务吗？")) {
    return;
  }

  cancelRefreshStatusClear();
  restartButton.disabled = true;
  refreshStatus.textContent = "正在发起服务重启...";

  try {
    const response = await fetch("/api/system/restart", {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "服务重启失败");
    }

    refreshStatus.textContent = "服务正在重启，请稍后...";
    window.setTimeout(() => {
      window.location.reload();
    }, 5000);
  } catch (error) {
    console.error("Restart failed:", error);
    refreshStatus.textContent = `重启失败：${error.message}`;
    restartButton.disabled = false;
  }
}

function setSidebarWidth(width) {
  const maxWidth = Math.floor(window.innerWidth * maxSidebarRatio);
  const nextWidth = Math.min(Math.max(width, minSidebarWidth), maxWidth);
  shell.style.setProperty("--sidebar-width", `${nextWidth}px`);
  localStorage.setItem("docsBaseSidebarWidth", String(nextWidth));
}

function restoreSidebarWidth() {
  const storedWidth = Number(localStorage.getItem("docsBaseSidebarWidth"));
  if (storedWidth > 0) {
    setSidebarWidth(storedWidth);
  }
}

function setSidebarCollapsed(collapsed) {
  shell.classList.toggle("is-sidebar-collapsed", collapsed);
  localStorage.setItem("docsBaseSidebarCollapsed", collapsed ? "1" : "0");
  collapseSidebarButton.setAttribute("aria-expanded", String(!collapsed));
  restoreSidebarButton.setAttribute("aria-expanded", String(!collapsed));
}

function restoreSidebarCollapsed() {
  setSidebarCollapsed(localStorage.getItem("docsBaseSidebarCollapsed") === "1");
}

function bindResizer() {
  let dragging = false;

  resizer.addEventListener("pointerdown", (event) => {
    dragging = true;
    resizer.setPointerCapture(event.pointerId);
    document.body.classList.add("is-resizing");
  });

  resizer.addEventListener("pointermove", (event) => {
    if (!dragging) {
      return;
    }

    setSidebarWidth(event.clientX);
  });

  resizer.addEventListener("pointerup", (event) => {
    dragging = false;
    resizer.releasePointerCapture(event.pointerId);
    document.body.classList.remove("is-resizing");
  });

  window.addEventListener("resize", () => {
    const width = Number.parseInt(getComputedStyle(shell).getPropertyValue("--sidebar-width"), 10);
    setSidebarWidth(width || Math.floor(window.innerWidth * 0.2));
  });
}

async function loadCommentsForActiveItem() {
  if (!activeItem || activeItem.format !== "markdown") {
    clearCommentsPanel();
    return;
  }

  try {
    const response = await fetch(`/api/comments?path=${encodeURIComponent(activeItem.path)}`, {
      headers: { Accept: "application/json" },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "评论加载失败");
    }
    currentComments = Array.isArray(data.comments) ? data.comments : [];
  } catch (error) {
    console.error("Comments load failed:", error);
    currentComments = [];
  }
  refreshCommentDisplay();
}

function clearCommentsPanel() {
  const panel = document.querySelector(".comments-panel");
  if (panel) {
    panel.remove();
  }
  document.querySelector(".comment-navigator")?.remove();
  closeCommentPopover();
  clearCommentHighlights();
  commentAnchors = new Map();
  activeCommentId = null;
  currentComments = [];
  hideCommentUI();
}

function refreshCommentDisplay({ focusCommentId = null } = {}) {
  applyCommentHighlights();
  renderCommentNavigator();
  renderCommentsPanel();
  if (focusCommentId) {
    window.requestAnimationFrame(() => {
      focusComment(focusCommentId);
    });
  }
}

function renderCommentsPanel() {
  if (!activeItem || activeItem.format !== "markdown") {
    clearCommentsPanel();
    return;
  }

  let panel = document.querySelector(".comments-panel");
  if (!panel) {
    panel = document.createElement("section");
    panel.className = "comments-panel";
    previewElement.append(panel);
  }

  panel.replaceChildren();

  const header = document.createElement("header");
  header.className = "comments-header";
  const title = document.createElement("h2");
  title.textContent = `评论（${currentComments.length}）`;
  header.append(title);
  panel.append(header);

  if (currentComments.length === 0) {
    const empty = document.createElement("p");
    empty.className = "comments-empty";
    empty.textContent = "还没有评论。在文档中选中一段文字，即可添加评论。";
    panel.append(empty);
    return;
  }

  const list = document.createElement("div");
  list.className = "comments-list";
  currentComments.forEach((comment) => {
    list.append(renderCommentItem(comment, isCommentLocated(comment.id)));
  });
  panel.append(list);
}

function renderCommentItem(comment, located) {
  const item = document.createElement("article");
  item.className = `comment-item${located ? "" : " is-unlocated"}`;
  item.dataset.commentId = String(comment.id);
  if (located) {
    item.title = "点击定位到正文评论位置";
    item.addEventListener("click", (event) => {
      if (event.target.closest("button, textarea")) {
        return;
      }
      focusComment(comment.id);
    });
  }

  const quote = document.createElement("blockquote");
  quote.className = "comment-quote";
  quote.textContent = comment.selectedText;

  const content = document.createElement("div");
  content.className = "comment-content";
  content.textContent = comment.content;

  const meta = document.createElement("div");
  meta.className = "comment-meta";
  const author = document.createElement("span");
  author.className = "comment-author";
  author.textContent = comment.author;
  const time = document.createElement("time");
  time.className = "comment-time";
  time.textContent = formatTimestamp(comment.createdAt);
  time.dateTime = comment.createdAt;
  meta.append(author, " · ", time);
  if (comment.updatedAt && comment.updatedAt !== comment.createdAt) {
    const edited = document.createElement("span");
    edited.className = "comment-edited";
    edited.textContent = "（已编辑）";
    meta.append(" ", edited);
  }
  if (!located) {
    const unlocated = document.createElement("span");
    unlocated.className = "comment-unlocated";
    unlocated.textContent = "未定位";
    meta.append(" · ", unlocated);
  }

  item.append(quote, content, meta);

  if (comment.canEdit) {
    const actions = document.createElement("div");
    actions.className = "comment-actions";
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "编辑";
    editButton.addEventListener("click", () => startEditComment(comment, item));
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "删除";
    deleteButton.addEventListener("click", () => deleteComment(comment));
    actions.append(editButton, deleteButton);
    item.append(actions);
  }

  return item;
}

function getCommentArticle() {
  return previewElement.querySelector("article.markdown-body:not(.changelog-body)");
}

function clearCommentHighlights(root = getCommentArticle()) {
  if (!root) {
    return;
  }

  root.querySelectorAll(".comment-highlight").forEach((highlight) => {
    highlight.replaceWith(document.createTextNode(highlight.textContent || ""));
  });
  root.normalize();
}

function applyCommentHighlights() {
  const article = getCommentArticle();
  commentAnchors = new Map();
  activeCommentId = null;
  closeCommentPopover();

  if (!article || currentComments.length === 0) {
    clearCommentHighlights(article);
    return;
  }

  clearCommentHighlights(article);
  currentComments.forEach((comment) => {
    const index = buildCommentTextIndex(article);
    const match = findCommentMatch(comment, index);
    if (!match) {
      return;
    }

    const elements = highlightCommentRange(index, match.start, match.end, comment);
    if (elements.length > 0) {
      commentAnchors.set(Number(comment.id), { comment, elements });
    }
  });
}

function isCommentLocated(commentId) {
  return commentAnchors.has(Number(commentId));
}

function isCommentTextNodeAllowed(node) {
  const parent = node.parentElement;
  if (!parent || !node.nodeValue) {
    return false;
  }

  return !parent.closest(".markdown-toolbar, button, textarea, script, style, svg");
}

const COMMENT_BLOCK_TAGS = new Set([
  "p", "li", "td", "th", "h1", "h2", "h3", "h4", "h5", "h6",
  "blockquote", "pre", "div", "section", "article", "header", "footer",
  "details", "summary", "figcaption", "figure",
]);

function getCommentBlockAncestor(node) {
  let current = node;
  while (current) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      const tag = current.tagName ? current.tagName.toLowerCase() : "";
      if (COMMENT_BLOCK_TAGS.has(tag)) {
        return current;
      }
    }
    current = current.parentElement;
  }
  return null;
}

function buildCommentTextIndex(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return isCommentTextNodeAllowed(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const pieces = [];
  let rawText = "";
  let node = walker.nextNode();
  let lastBlockAncestor = null;

  while (node) {
    // 跨块元素（表格单元格、列表项、段落等）的边界补一个空白，
    // 否则 selection.toString() 在跨块选区里会带空白字符，但 DOM 中相邻文本节点之间没有空白。
    const blockAncestor = getCommentBlockAncestor(node.parentNode);
    if (lastBlockAncestor && blockAncestor && blockAncestor !== lastBlockAncestor) {
      rawText += " ";
    }

    const start = rawText.length;
    rawText += node.nodeValue;
    pieces.push({
      node,
      start,
      end: rawText.length,
    });
    lastBlockAncestor = blockAncestor;
    node = walker.nextNode();
  }

  return {
    rawText,
    pieces,
    ...normalizeTextWithMap(rawText),
  };
}

function normalizeTextWithMap(text) {
  let normalized = "";
  const map = [];
  let lastWasSpace = true;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (/\s/.test(char)) {
      if (!lastWasSpace && normalized) {
        normalized += " ";
        map.push(index);
        lastWasSpace = true;
      }
      continue;
    }

    normalized += char;
    map.push(index);
    lastWasSpace = false;
  }

  if (normalized.endsWith(" ")) {
    normalized = normalized.slice(0, -1);
    map.pop();
  }

  return { normalized, map };
}

function normalizeForCommentMatch(text) {
  return normalizeTextWithMap(String(text || "")).normalized;
}

function findAllOccurrences(text, searchText) {
  const positions = [];
  let index = text.indexOf(searchText);
  while (index !== -1) {
    positions.push(index);
    index = text.indexOf(searchText, index + Math.max(searchText.length, 1));
  }
  return positions;
}

function findCommentMatch(comment, index) {
  const selectedText = normalizeForCommentMatch(comment.selectedText);
  if (!selectedText || !index.normalized) {
    return null;
  }

  const anchorPrefix = normalizeForCommentMatch(comment.anchorPrefix);
  const anchorSuffix = normalizeForCommentMatch(comment.anchorSuffix);
  const textIndex = Number.isInteger(comment.textIndex) ? comment.textIndex : -1;
  const hasContext = Boolean(anchorPrefix || anchorSuffix);

  // 第 1 档：原文 + 上下文锚点同时匹配（前后定位）。
  if (hasContext) {
    const match = tryFindCommentCandidate(index, selectedText, {
      anchorPrefix,
      anchorSuffix,
      textIndex,
      requireContext: true,
    });
    if (match) {
      return match;
    }
  }

  // 第 2 档：原文匹配，不要求上下文锚点完全一致。
  // 用于"前后有改动但选区文字还在"的情况。
  const exactMatch = tryFindCommentCandidate(index, selectedText, {
    anchorPrefix,
    anchorSuffix,
    textIndex,
    requireContext: false,
  });
  if (exactMatch) {
    return exactMatch;
  }

  // 第 3 档：模糊匹配。从选区两端各截掉 10%~25% 后再尝试。
  // 用于"选区文字略有变化"的情况，按 textIndex 选最接近的位置。
  if (selectedText.length > 24) {
    const trimPercents = [0.1, 0.15, 0.2, 0.25];
    for (const trimPercent of trimPercents) {
      const trimAmount = Math.floor(selectedText.length * trimPercent);
      if (trimAmount < 1) {
        continue;
      }
      const trimmed = selectedText.slice(trimAmount, selectedText.length - trimAmount);
      if (trimmed.length < 6) {
        break;
      }

      const adjustedTextIndex = textIndex >= 0 ? textIndex + trimAmount : -1;
      const fuzzyMatch = tryFindCommentCandidate(index, trimmed, {
        anchorPrefix,
        anchorSuffix,
        textIndex: adjustedTextIndex,
        requireContext: false,
      });
      if (fuzzyMatch) {
        return fuzzyMatch;
      }
    }
  }

  return null;
}

function tryFindCommentCandidate(index, searchText, options) {
  const candidates = findAllOccurrences(index.normalized, searchText);
  if (candidates.length === 0) {
    return null;
  }

  let candidatesToScore = candidates;
  if (options.requireContext && (options.anchorPrefix || options.anchorSuffix)) {
    candidatesToScore = candidates.filter((position) =>
      isCommentContextMatch(index.normalized, searchText, position, {
        anchorPrefix: options.anchorPrefix,
        anchorSuffix: options.anchorSuffix,
      })
    );
    if (candidatesToScore.length === 0) {
      return null;
    }
  }

  const best = candidatesToScore
    .map((position) => ({
      position,
      score: scoreCommentMatch(index.normalized, searchText, position, {
        anchorPrefix: options.anchorPrefix,
        anchorSuffix: options.anchorSuffix,
        textIndex: options.textIndex,
      }),
    }))
    .sort((left, right) => left.score - right.score)[0];

  const normalizedEnd = best.position + searchText.length;
  if (normalizedEnd - 1 >= index.map.length) {
    return null;
  }

  const start = index.map[best.position];
  const end = index.map[normalizedEnd - 1] + 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) {
    return null;
  }

  return { start, end };
}

function isCommentContextMatch(normalizedText, selectedText, position, anchor) {
  const before = normalizedText.slice(0, position);
  const after = normalizedText.slice(position + selectedText.length);

  if (anchor.anchorPrefix && !before.endsWith(anchor.anchorPrefix)) {
    return false;
  }
  if (anchor.anchorSuffix && !after.startsWith(anchor.anchorSuffix)) {
    return false;
  }
  return true;
}

function scoreCommentMatch(normalizedText, selectedText, position, anchor) {
  let score = 0;
  const before = normalizedText.slice(0, position);
  const after = normalizedText.slice(position + selectedText.length);

  if (anchor.anchorPrefix) {
    score += before.endsWith(anchor.anchorPrefix) ? 0 : 1000;
  }
  if (anchor.anchorSuffix) {
    score += after.startsWith(anchor.anchorSuffix) ? 0 : 1000;
  }
  if (anchor.textIndex >= 0) {
    score += Math.abs(position - anchor.textIndex);
  }

  return score;
}

function highlightCommentRange(index, start, end, comment) {
  const elements = [];
  const pieces = index.pieces
    .filter((piece) => piece.end > start && piece.start < end)
    .reverse();

  pieces.forEach((piece) => {
    const localStart = Math.max(0, start - piece.start);
    const localEnd = Math.min(piece.node.nodeValue.length, end - piece.start);
    if (localEnd <= localStart) {
      return;
    }

    const text = piece.node.nodeValue;
    const before = text.slice(0, localStart);
    const selected = text.slice(localStart, localEnd);
    const after = text.slice(localEnd);
    const highlight = document.createElement("mark");
    highlight.className = "comment-highlight";
    highlight.dataset.commentId = String(comment.id);
    highlight.tabIndex = 0;
    highlight.setAttribute("role", "button");
    highlight.setAttribute("title", "查看评论");
    highlight.textContent = selected;
    highlight.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      focusComment(comment.id, { showPopover: true });
    });
    highlight.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }
      event.preventDefault();
      focusComment(comment.id, { showPopover: true });
    });

    if (before) {
      piece.node.parentNode.insertBefore(document.createTextNode(before), piece.node);
    }
    piece.node.parentNode.insertBefore(highlight, piece.node);
    if (after) {
      piece.node.parentNode.insertBefore(document.createTextNode(after), piece.node);
    }
    piece.node.remove();
    elements.unshift(highlight);
  });

  return elements;
}

function createSelectionAnchor(article, range, selectedText) {
  const index = buildCommentTextIndex(article);
  const selected = normalizeForCommentMatch(selectedText);
  if (!selected) {
    return null;
  }

  const beforeRange = document.createRange();
  beforeRange.setStart(article, 0);
  beforeRange.setEnd(range.startContainer, range.startOffset);
  const approximateIndex = normalizeForCommentMatch(beforeRange.toString()).length;
  beforeRange.detach();

  const candidates = findAllOccurrences(index.normalized, selected);
  if (candidates.length === 0) {
    return null;
  }

  const textIndex = candidates
    .map((position) => ({ position, distance: Math.abs(position - approximateIndex) }))
    .sort((left, right) => left.distance - right.distance)[0].position;

  return {
    anchorPrefix: index.normalized.slice(Math.max(0, textIndex - 120), textIndex),
    anchorSuffix: index.normalized.slice(textIndex + selected.length, textIndex + selected.length + 120),
    textIndex,
  };
}

function renderCommentNavigator() {
  document.querySelector(".comment-navigator")?.remove();
  if (!activeItem || activeItem.format !== "markdown" || currentComments.length === 0) {
    return;
  }

  const navigator = document.createElement("div");
  navigator.className = "comment-navigator";

  const summary = document.createElement("span");
  summary.className = "comment-navigator-summary";
  summary.textContent = getCommentNavigatorSummary();

  const nextButton = document.createElement("button");
  nextButton.type = "button";
  nextButton.textContent = "下一个评论";
  nextButton.disabled = getLocatedComments().length === 0;
  nextButton.addEventListener("click", () => {
    focusNextComment();
  });

  navigator.append(summary, nextButton);
  previewElement.append(navigator);
}

function getCommentNavigatorSummary() {
  const locatedComments = getLocatedComments();
  const locatedCount = locatedComments.length;
  const totalCount = currentComments.length;
  const unlocatedCount = Math.max(0, totalCount - locatedCount);
  const currentIndex = locatedComments.findIndex((comment) => Number(comment.id) === Number(activeCommentId));
  const position = currentIndex >= 0 ? `${currentIndex + 1}` : "–";
  const base = `评论 ${position}/${locatedCount}`;
  return unlocatedCount > 0 ? `${base} · 未定位 ${unlocatedCount}` : base;
}

function refreshCommentNavigatorSummary() {
  const summary = document.querySelector(".comment-navigator-summary");
  if (summary) {
    summary.textContent = getCommentNavigatorSummary();
  }
}

function getLocatedComments() {
  return currentComments.filter((comment) => isCommentLocated(comment.id));
}

function focusNextComment() {
  const locatedComments = getLocatedComments();
  if (locatedComments.length === 0) {
    showCommentToast("当前没有可定位的评论。", "error");
    return;
  }

  const currentIndex = locatedComments.findIndex((comment) => Number(comment.id) === Number(activeCommentId));
  const nextComment = locatedComments[(currentIndex + 1) % locatedComments.length];
  focusComment(nextComment.id, { showPopover: true });
}

function focusComment(commentId, { showPopover = true } = {}) {
  const anchor = commentAnchors.get(Number(commentId));
  if (!anchor) {
    showCommentToast("这条评论暂时无法在正文中定位。", "error");
    return;
  }

  activeCommentId = Number(commentId);
  updateActiveCommentState();
  refreshCommentNavigatorSummary();
  anchor.elements[0].scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  if (showPopover) {
    window.setTimeout(() => {
      if (activeCommentId === Number(commentId)) {
        showCommentPopover(anchor.comment, anchor.elements[0]);
      }
    }, 600);
  }
}

function updateActiveCommentState() {
  document.querySelectorAll(".comment-highlight.is-active").forEach((element) => {
    element.classList.remove("is-active");
  });
  document.querySelectorAll(".comment-item.is-active").forEach((element) => {
    element.classList.remove("is-active");
  });

  if (!activeCommentId) {
    return;
  }

  document.querySelectorAll(`.comment-highlight[data-comment-id="${CSS.escape(String(activeCommentId))}"]`).forEach((element) => {
    element.classList.add("is-active");
  });
  document.querySelector(`.comment-item[data-comment-id="${CSS.escape(String(activeCommentId))}"]`)?.classList.add("is-active");
}

function showCommentPopover(comment, target) {
  closeCommentPopover();

  const popover = document.createElement("aside");
  popover.className = "comment-popover";
  popover.dataset.commentId = String(comment.id);

  const header = document.createElement("div");
  header.className = "comment-popover-header";
  const author = document.createElement("strong");
  author.textContent = comment.author;
  const actions = document.createElement("div");
  actions.className = "comment-popover-actions";
  if (comment.canEdit) {
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "comment-popover-delete";
    deleteButton.textContent = "删除";
    deleteButton.addEventListener("click", () => deleteComment(comment));
    actions.append(deleteButton);
  }
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.textContent = "关闭";
  closeButton.addEventListener("click", closeCommentPopover);
  actions.append(closeButton);
  header.append(author, actions);

  const content = document.createElement("div");
  content.className = "comment-popover-content";
  content.textContent = comment.content;

  const meta = document.createElement("time");
  meta.className = "comment-popover-meta";
  meta.dateTime = comment.createdAt;
  meta.textContent = formatTimestamp(comment.createdAt);

  popover.append(header, content, meta);
  document.body.append(popover);
  positionCommentPopover(popover, target);
}

function positionCommentPopover(popover, target) {
  const rect = target.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 24);
  const left = clamp(rect.left, 12, window.innerWidth - width - 12);
  const top = clamp(rect.bottom + 8, 12, window.innerHeight - 180);

  popover.style.width = `${width}px`;
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function closeCommentPopover() {
  document.querySelector(".comment-popover")?.remove();
}

function formatTimestamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function startEditComment(comment, itemElement) {
  if (itemElement.querySelector(".comment-edit-text")) {
    return;
  }

  const contentEl = itemElement.querySelector(".comment-content");
  const actionsEl = itemElement.querySelector(".comment-actions");
  const originalContent = comment.content;

  const textarea = document.createElement("textarea");
  textarea.className = "comment-edit-text";
  textarea.value = originalContent;

  const editActions = document.createElement("div");
  editActions.className = "comment-edit-actions";
  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.textContent = "保存";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "取消";
  editActions.append(saveButton, cancelButton);

  contentEl.replaceWith(textarea);
  if (actionsEl) {
    actionsEl.replaceWith(editActions);
  } else {
    textarea.after(editActions);
  }
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);

  saveButton.addEventListener("click", async () => {
    const newContent = textarea.value.trim();
    if (!newContent) {
      showCommentToast("评论内容不能为空。", "error");
      textarea.focus();
      return;
    }
    saveButton.disabled = true;
    cancelButton.disabled = true;
    try {
      const response = await fetch(`/api/comments/${comment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ content: newContent }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "评论更新失败");
      }
      currentComments = currentComments.map((entry) => (entry.id === comment.id ? data : entry));
      refreshCommentDisplay({ focusCommentId: comment.id });
      showCommentToast("评论已更新", "success");
    } catch (error) {
      console.error("Comment update failed:", error);
      showCommentToast(`评论更新失败：${error.message}`, "error");
      saveButton.disabled = false;
      cancelButton.disabled = false;
      textarea.focus();
    }
  });

  cancelButton.addEventListener("click", () => {
    renderCommentsPanel();
  });
}

async function deleteComment(comment) {
  if (!window.confirm("确定要删除这条评论吗？")) {
    return;
  }
  try {
    const response = await fetch(`/api/comments/${comment.id}`, {
      method: "DELETE",
      headers: { Accept: "application/json" },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "评论删除失败");
    }
    currentComments = currentComments.filter((entry) => entry.id !== comment.id);
    refreshCommentDisplay();
    showCommentToast("评论已删除", "success");
  } catch (error) {
    console.error("Comment delete failed:", error);
    showCommentToast(`评论删除失败：${error.message}`, "error");
  }
}

function ensureCommentUI() {
  if (commentUI) {
    return commentUI;
  }

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "comment-trigger";
  trigger.hidden = true;
  trigger.textContent = "💬 评论";
  trigger.setAttribute("aria-label", "添加评论");
  trigger.addEventListener("mousedown", (event) => event.preventDefault());
  trigger.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openCommentComposer();
  });

  const overlay = document.createElement("div");
  overlay.className = "comment-input-overlay";
  overlay.hidden = true;
  overlay.addEventListener("mousedown", (event) => {
    if (event.target === overlay) {
      event.preventDefault();
      closeCommentComposer();
    }
  });

  const panel = document.createElement("div");
  panel.className = "comment-input";
  panel.addEventListener("mousedown", (event) => event.stopPropagation());

  const quote = document.createElement("div");
  quote.className = "comment-input-quote";

  const textarea = document.createElement("textarea");
  textarea.className = "comment-input-text";
  textarea.placeholder = "写下你的评论…";
  textarea.rows = 4;
  textarea.maxLength = 4000;

  const actions = document.createElement("div");
  actions.className = "comment-input-actions";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "comment-input-cancel";
  cancelButton.textContent = "取消";
  const submitButton = document.createElement("button");
  submitButton.type = "button";
  submitButton.className = "comment-input-submit";
  submitButton.textContent = "提交";
  actions.append(cancelButton, submitButton);

  const hint = document.createElement("p");
  hint.className = "comment-input-hint";
  hint.textContent = "Cmd / Ctrl + Enter 提交 · Esc 取消";

  panel.append(quote, textarea, actions, hint);
  overlay.append(panel);
  document.body.append(trigger, overlay);

  cancelButton.addEventListener("click", (event) => {
    event.preventDefault();
    closeCommentComposer();
  });

  submitButton.addEventListener("click", (event) => {
    event.preventDefault();
    submitComment();
  });

  textarea.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeCommentComposer();
    } else if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      submitComment();
    }
  });

  trigger.addEventListener("mousedown", (event) => event.stopPropagation());

  commentUI = {
    trigger,
    overlay,
    panel,
    quote,
    textarea,
    submitButton,
    cancelButton,
    pendingText: "",
    pendingAnchor: null,
  };
  return commentUI;
}

function bindCommentSelection(article) {
  if (article.dataset.commentBound === "true") {
    return;
  }
  article.dataset.commentBound = "true";
  article.addEventListener("mouseup", handleSelectionMouseUp);
  article.addEventListener("keyup", handleSelectionMouseUp);
}

function handleSelectionMouseUp(event) {
  const article = event.currentTarget;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) {
    hideCommentUI();
    return;
  }
  const text = selection.toString();
  if (!text || !text.trim()) {
    hideCommentUI();
    return;
  }
  if (!selection.anchorNode || !article.contains(selection.anchorNode) || !article.contains(selection.focusNode)) {
    hideCommentUI();
    return;
  }
  const range = selection.getRangeAt(0);
  if (range.collapsed) {
    hideCommentUI();
    return;
  }
  showCommentTrigger(range.getBoundingClientRect(), text.trim(), createSelectionAnchor(article, range, text.trim()));
}

function showCommentTrigger(rect, text, anchor) {
  if (!activeItem || activeItem.format !== "markdown") {
    return;
  }
  const ui = ensureCommentUI();
  ui.pendingText = text;
  ui.pendingAnchor = anchor;
  ui.trigger.dataset.text = text;
  ui.trigger.hidden = false;
  const left = clamp(rect.right - 8, 12, window.innerWidth - 12 - estimateTriggerWidth());
  const top = clamp(rect.top - 38, 12, window.innerHeight - 50);
  ui.trigger.style.left = `${left}px`;
  ui.trigger.style.top = `${top}px`;
  if (!ui.overlay.hidden) {
    closeCommentComposer();
  }
}

function hideCommentUI() {
  if (!commentUI) {
    return;
  }
  commentUI.trigger.hidden = true;
  commentUI.overlay.hidden = true;
}

function openCommentComposer() {
  if (!activeItem || activeItem.format !== "markdown") {
    return;
  }
  const ui = ensureCommentUI();
  if (!ui.pendingText) {
    return;
  }
  ui.quote.textContent = truncateText(ui.pendingText, 220);
  ui.quote.title = ui.pendingText;
  ui.textarea.value = "";
  ui.textarea.disabled = false;
  ui.submitButton.disabled = false;
  ui.cancelButton.disabled = false;
  ui.overlay.hidden = false;
  ui.trigger.hidden = true;

  window.getSelection()?.removeAllRanges();
  ui.textarea.focus();
}

function closeCommentComposer() {
  if (!commentUI) {
    return;
  }
  commentUI.overlay.hidden = true;
  commentUI.textarea.value = "";
  commentUI.pendingText = "";
  commentUI.pendingAnchor = null;
}

async function submitComment() {
  if (!activeItem || activeItem.format !== "markdown") {
    return;
  }
  const ui = ensureCommentUI();
  const content = ui.textarea.value.trim();
  if (!content) {
    ui.textarea.focus();
    return;
  }
  const selectedText = ui.pendingText;
  const anchor = ui.pendingAnchor || {};
  ui.submitButton.disabled = true;
  ui.cancelButton.disabled = true;
  ui.textarea.disabled = true;
  try {
    const response = await fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        documentPath: activeItem.path,
        selectedText,
        content,
        anchorPrefix: anchor.anchorPrefix || "",
        anchorSuffix: anchor.anchorSuffix || "",
        textIndex: Number.isInteger(anchor.textIndex) ? anchor.textIndex : -1,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "评论提交失败");
    }
    currentComments = [...currentComments, data];
    closeCommentComposer();
    refreshCommentDisplay({ focusCommentId: data.id });
    showCommentToast("评论已添加", "success");
  } catch (error) {
    console.error("Comment submit failed:", error);
    showCommentToast(`评论提交失败：${error.message}`, "error");
    ui.submitButton.disabled = false;
    ui.cancelButton.disabled = false;
    ui.textarea.disabled = false;
    ui.textarea.focus();
  }
}

function showCommentToast(message, variant = "success") {
  const toast = document.createElement("div");
  toast.className = `comment-toast${variant === "error" ? " comment-toast-error" : ""}`;
  toast.textContent = message;
  document.body.append(toast);
  toast.offsetHeight; // force reflow so transition triggers
  toast.classList.add("is-visible");
  window.setTimeout(() => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 220);
  }, 1800);
}

function truncateText(text, max) {
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max)}…`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function estimateTriggerWidth() {
  if (!commentUI) {
    return 100;
  }
  return commentUI.trigger.offsetWidth || 100;
}

async function fetchCurrentUser() {
  try {
    const response = await fetch("/api/me", { headers: { Accept: "application/json" } });
    if (!response.ok) {
      return;
    }
    const data = await response.json();
    if (data && typeof data.username === "string") {
      currentUser = data.username;
    }
  } catch (error) {
    console.error("Current user fetch failed:", error);
  }
}

document.addEventListener("mousedown", (event) => {
  const popover = document.querySelector(".comment-popover");
  if (popover && !popover.contains(event.target) && !event.target.closest(".comment-highlight")) {
    closeCommentPopover();
  }

  if (!commentUI || commentUI.overlay.hidden) {
    return;
  }
  if (commentUI.overlay.contains(event.target) || commentUI.trigger.contains(event.target)) {
    return;
  }
  closeCommentComposer();
}, true);

window.addEventListener("scroll", () => {
  if (!commentUI) {
    return;
  }
  if (!commentUI.trigger.hidden || !commentUI.overlay.hidden) {
    hideCommentUI();
  }
  closeCommentPopover();
}, true);

window.addEventListener("resize", () => {
  hideCommentUI();
  closeCommentPopover();
});

refreshButton.addEventListener("click", refreshDocs);
changelogButton.addEventListener("click", () => openChangelog());
restartButton.addEventListener("click", restartService);
collapseSidebarButton.addEventListener("click", () => setSidebarCollapsed(true));
restoreSidebarButton.addEventListener("click", () => setSidebarCollapsed(false));
window.addEventListener("popstate", () => {
  openItemFromUrl({ replaceMissing: true });
});
window.addEventListener("keydown", (event) => {
  if (!imageViewer || imageViewer.overlay.hidden) {
    return;
  }

  if (event.key === "Escape") {
    closeImageViewer();
  } else if (event.key === "ArrowLeft") {
    moveImageViewer(-1);
  } else if (event.key === "ArrowRight") {
    moveImageViewer(1);
  }
});

restoreSidebarWidth();
restoreSidebarCollapsed();
bindResizer();
fetchCurrentUser();
loadTree()
  .then(() => openItemFromUrl());
