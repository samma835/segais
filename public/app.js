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
let activeItem = null;
let currentTree = [];
let previewRequestId = 0;
let imageViewer = null;

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "default",
});

function setPreview(content) {
  previewElement.replaceChildren(content);
}

function showEmptyState(message = "选择左侧文档开始预览", detail = "支持 docs 下的 Markdown 文档。") {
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
  document.querySelectorAll(".tree-item.is-active").forEach((element) => {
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
  window.history.pushState({ itemId: item.id }, "", url);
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
  return `${url.pathname}${url.search}`;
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
  enhanceMarkdownLinks(article, item);
  enhanceMarkdownImages(article, item);
  setPreview(article);
  enhanceMarkdownTables(article);

  const diagrams = article.querySelectorAll(".mermaid");
  if (diagrams.length > 0) {
    try {
      await mermaid.run({ nodes: diagrams });
    } catch (error) {
      if (isCurrentPreview(requestId)) {
        throw error;
      }
    }
  }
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
  if (!item || item.type !== "file") {
    if (replaceMissing) {
      activeItem = null;
      showEmptyState("链接中的文件不存在", "请刷新目录或选择左侧目录中的其他文档。");
    }
    return false;
  }

  await openItem({ ...item, previewSearch: route.previewSearch, previewHash: route.previewHash }, { updateUrl: false });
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
    summary.textContent = node.name;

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
      if (freshItem) {
        await openItem(freshItem);
      } else {
        activeItem = null;
        showEmptyState("当前文件已不存在", "请选择左侧目录中的其他文档。");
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
  refreshButton.disabled = true;
  refreshStatus.textContent = "检查更新中...";

  try {
    const syncResult = await syncGitUpdates();

    if (syncResult.enabled && syncResult.updated) {
      refreshStatus.textContent = "已拉取更新，刷新目录中...";
    } else {
      refreshStatus.textContent = "刷新目录中...";
    }

    await loadTree({ reloadPreview: true });
    refreshStatus.textContent = syncResult.enabled && syncResult.updated ? `已更新到 ${syncResult.head}` : "";
  } catch (error) {
    console.error("Refresh failed:", error);
    refreshStatus.textContent = `刷新失败：${error.message}`;
  } finally {
    refreshButton.disabled = false;
  }
}

async function restartService() {
  if (!window.confirm("确定要重启服务吗？")) {
    return;
  }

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
loadTree()
  .then(() => openItemFromUrl());
