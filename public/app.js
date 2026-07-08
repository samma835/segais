import mermaid from "/vendor/mermaid/mermaid.esm.min.mjs";

const treeElement = document.querySelector("#tree");
const previewElement = document.querySelector("#preview");
const refreshButton = document.querySelector("#refreshTree");
const gitUpdateButton = document.querySelector("#gitUpdate");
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
let gitStatusChecking = false;

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "default",
});

function setPreview(content) {
  previewElement.replaceChildren(content);
}

function showEmptyState(message = "选择左侧文档开始预览", detail = "支持 docs 下的 Markdown 和 html 下的静态 HTML。") {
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

  if ((kind !== "docs" && kind !== "html") || !filePath) {
    return null;
  }

  return { id: `${kind}:${filePath}` };
}

function updateUrlForItem(item) {
  const url = new URL(window.location.href);
  url.searchParams.set("type", item.kind);
  url.searchParams.set("path", item.path);
  window.history.pushState({ itemId: item.id }, "", url);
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
  setPreview(article);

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

function loadHtml(item, requestId) {
  if (!isCurrentPreview(requestId)) {
    return;
  }

  const frame = document.createElement("iframe");
  frame.className = "html-preview";
  frame.title = item.name;
  frame.sandbox = "allow-forms allow-modals allow-popups allow-same-origin allow-scripts";
  frame.src = `/preview/html/${encodePreviewPath(item.path)}`;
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
  document.querySelectorAll(".tree-item.is-active").forEach((element) => {
    element.classList.remove("is-active");
  });
  document.querySelector(`[data-node-id="${CSS.escape(item.id)}"]`)?.classList.add("is-active");

  try {
    if (item.kind === "docs") {
      await loadMarkdown(item, requestId);
    } else {
      loadHtml(item, requestId);
    }
  } catch (error) {
    if (isCurrentPreview(requestId)) {
      console.error("Preview failed:", error);
      showError(error.message);
    }
  }
}

async function openItemFromUrl({ replaceMissing = false } = {}) {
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

  await openItem(item, { updateUrl: false });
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

  const button = document.createElement("button");
  button.className = "tree-item";
  button.type = "button";
  button.dataset.nodeId = node.id;
  button.textContent = node.name;
  button.addEventListener("click", () => openItem(node));

  wrapper.append(button);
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
  refreshButton.disabled = true;
  refreshStatus.textContent = "刷新中...";

  try {
    const response = await fetch("/api/tree", { headers: { Accept: "application/json" } });

    if (!response.ok) {
      throw new Error("目录加载失败");
    }

    const data = await response.json();
    currentTree = data.roots;
    treeElement.replaceChildren(...currentTree.map(createTreeNode));
    refreshStatus.textContent = `已刷新 ${new Date(data.refreshedAt).toLocaleTimeString()}`;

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
    refreshStatus.textContent = "刷新失败";
    showError(error.message);
  } finally {
    refreshButton.disabled = false;
  }
}

function setGitUpdateVisible(visible) {
  gitUpdateButton.hidden = !visible;
}

async function checkGitStatus() {
  if (gitStatusChecking) {
    return;
  }

  gitStatusChecking = true;
  gitUpdateButton.disabled = true;

  try {
    const response = await fetch("/api/git/status", { headers: { Accept: "application/json" } });

    if (!response.ok) {
      console.warn("Git status check failed:", response.status);
      setGitUpdateVisible(false);
      return;
    }

    const status = await response.json();
    if (!status.enabled) {
      setGitUpdateVisible(false);
      return;
    }

    if (status.busy) {
      setGitUpdateVisible(true);
      gitUpdateButton.disabled = true;
      gitUpdateButton.title = "Git 操作执行中";
      refreshStatus.textContent = "Git 操作执行中...";
      return;
    }

    setGitUpdateVisible(status.hasUpdates);
    gitUpdateButton.disabled = false;
    gitUpdateButton.title = status.hasUpdates
      ? `拉取 ${status.branch} 更新：${status.local} → ${status.remoteHead}`
      : "没有可拉取更新";
  } catch (error) {
    console.error("Git status check failed:", error);
    setGitUpdateVisible(false);
  } finally {
    gitStatusChecking = false;
    if (gitUpdateButton.hidden) {
      gitUpdateButton.disabled = false;
    }
  }
}

async function pullGitUpdates() {
  gitUpdateButton.disabled = true;
  refreshStatus.textContent = "正在拉取更新...";

  try {
    const response = await fetch("/api/git/pull", {
      method: "POST",
      headers: { Accept: "application/json" },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "拉取更新失败");
    }

    refreshStatus.textContent = `已更新到 ${data.head}`;
    setGitUpdateVisible(false);
    await loadTree({ reloadPreview: true });
    await checkGitStatus();
  } catch (error) {
    console.error("Git pull failed:", error);
    refreshStatus.textContent = `拉取更新失败：${error.message}`;
    setGitUpdateVisible(false);
    gitUpdateButton.disabled = false;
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

refreshButton.addEventListener("click", () => loadTree({ reloadPreview: true }));
gitUpdateButton.addEventListener("click", pullGitUpdates);
collapseSidebarButton.addEventListener("click", () => setSidebarCollapsed(true));
restoreSidebarButton.addEventListener("click", () => setSidebarCollapsed(false));
window.addEventListener("popstate", () => {
  openItemFromUrl({ replaceMissing: true });
});

restoreSidebarWidth();
restoreSidebarCollapsed();
bindResizer();
loadTree()
  .then(() => openItemFromUrl())
  .then(() => checkGitStatus());
