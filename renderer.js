const openBtn = document.getElementById("openBtn");
const saveBtn = document.getElementById("saveBtn");
const saveAsBtn = document.getElementById("saveAsBtn");
const editorHost = document.getElementById("editor");
const statusEl = document.getElementById("status");
const tabsEl = document.getElementById("tabs");
const recentListEl = document.getElementById("recentList");
const encodingSelect = document.getElementById("encodingSelect");
const statusLangBtn = document.getElementById("statusLangBtn");
const statusLangMenu = document.getElementById("statusLangMenu");
const searchInput = document.getElementById("searchInput");
const searchPrevBtn = document.getElementById("searchPrev");
const searchNextBtn = document.getElementById("searchNext");
const searchCountEl = document.getElementById("searchCount");
const searchCaseEl = document.getElementById("searchCase");
const searchWholeEl = document.getElementById("searchWhole");
const statusEncodingBtn = document.getElementById("statusEncodingBtn");
const statusEncodingMenu = document.getElementById("statusEncodingMenu");
const contextMenu = document.getElementById("contextMenu");
const newFolderBtn = document.getElementById("newFolderBtn");
const sidebarResizer = document.getElementById("sidebarResizer");
const textPrompt = document.getElementById("textPrompt");
const textPromptTitle = document.getElementById("textPromptTitle");
const textPromptInput = document.getElementById("textPromptInput");
const textPromptOk = document.getElementById("textPromptOk");
const textPromptCancel = document.getElementById("textPromptCancel");
const unsavedPrompt = document.getElementById("unsavedPrompt");
const unsavedSave = document.getElementById("unsavedSave");
const unsavedDiscard = document.getElementById("unsavedDiscard");
const unsavedCancel = document.getElementById("unsavedCancel");
let suppressDocChange = false;

let monacoEditor;
let docs = [];
let activeId = null;
let currentLang = "en";
let lastStatusKey = "status.ready";
let lastStatusIsError = false;
let searchMatches = [];
let searchIndex = 0;
let searchQuery = "";
let searchDecorations = [];
let emptyModel = null;
let recentGroups = [];
let editorReady = false;
let promptResolve = null;
let unsavedResolve = null;

const i18n = {
  en: {
    "document.title": "Gtools",
    "skip.main": "Skip to main content",
    "brand.title": "Gtools",
    "brand.subtitle": "Multi-tool workspace",
    "nav.tools": "Tools",
    "nav.quick": "Quick Actions",
    "nav.aria": "Tool navigation",
    "sidebar.explorer": "Explorer",
    "tool.gz.name": "GZ Editor",
    "tool.gz.desc": "Open and edit .gz text files",
    "tool.lp.name": "Log Parser",
    "tool.df.name": "Diff Viewer",
    "tool.coming": "Coming soon",
    "action.open": "Open .gz",
    "action.openUnified": "Open",
    "action.save": "Save",
    "action.saveAs": "Save As",
    "action.refresh": "Refresh",
    "action.clear": "Clear",
    "top.title": "GZ Editor",
    "top.subtitle": "Inspect, edit, and recompress text inside .gz files",
    "status.label": "Status",
    "status.tool": "GZ Editor",
    "search.placeholder": "Search in file",
    "search.prev": "Prev",
    "search.next": "Next",
    "search.case": "Aa",
    "search.whole": "Word",
    "status.ready": "Ready",
    "hero.active.label": "Active Tool",
    "hero.active.title": "GZ Editor",
    "hero.active.subtitle":
      "Decompress, review, and modify archived logs without leaving the toolkit. Switch tools from the sidebar when more utilities are enabled.",
    "hero.active.tag1": "Text-first",
    "hero.active.tag2": "Multi-tab",
    "hero.active.tag3": "Recent history",
    "hero.shell.label": "Workspace",
    "hero.shell.title": "Ready for more",
    "hero.shell.subtitle":
      "This GT shell is built to host multiple tools. The layout keeps navigation and quick actions persistent while each tool uses the main canvas.",
    "hero.shell.tag1": "Tool Slots: 1/6",
    "hero.shell.tag2": "Theme: Ember",
    "download.placeholder": "Paste a .gz URL (https://...)",
    "folder.new": "New Folder",
    "folder.unnamed": "Untitled Folder",
    "folder.uncategorized": "Unsorted",
    "menu.remove": "Remove from list",
    "menu.openFolder": "Open containing folder",
    "menu.copyPath": "Copy path",
    "menu.rename": "Rename file",
    "menu.deleteFolder": "Delete folder",
    "menu.renameFolder": "Rename folder",
    "prompt.ok": "OK",
    "prompt.cancel": "Cancel",
    "prompt.unsavedTitle": "Unsaved changes",
    "prompt.unsavedBody": "Save changes before closing?",
    "prompt.save": "Save",
    "prompt.discard": "Discard",
    "dmp.decode": "Decode",
    "dmp.decode.hint": "Decoding .dmp...",
    "dmp.decode.error": "Decode failed.",
    "recent.title": "Recent Files",
    "recent.empty": "No recent files",
    "file.label": "Current File",
    "file.none": "No file loaded",
    "encoding.label": "Encoding",
    "lang.label": "Language",
    "lang.aria": "Language selector",
    "doc.untitled": "Untitled",
    "doc.unsaved": "Unsaved",
    "status.opening": "Opening...",
    "status.openCanceled": "Open canceled.",
    "status.loaded": "Loaded.",
    "status.alreadyOpen": "Already open.",
    "status.urlMissing": "Please enter a URL.",
    "status.downloading": "Downloading...",
    "status.downloadCanceled": "Download canceled.",
    "status.downloaded": "Downloaded.",
    "status.saving": "Saving...",
    "status.saveCanceled": "Save canceled.",
    "status.saved": "Saved.",
    "status.recentLoadFailed": "Failed to load recent list.",
    "status.recentClearFailed": "Failed to clear recent list.",
    "status.recentCleared": "Recent list cleared.",
    "status.encodingSet": "Encoding set for next save.",
    "status.reloadedEncoding": "Reloaded with new encoding."
  },
  zh: {
    "document.title": "Gtools",
    "skip.main": "跳转到主内容",
    "brand.title": "Gtools",
    "brand.subtitle": "多工具工作台",
    "nav.tools": "工具",
    "nav.quick": "快捷操作",
    "nav.aria": "工具导航",
    "sidebar.explorer": "资源管理器",
    "tool.gz.name": "GZ 编辑器",
    "tool.gz.desc": "打开并编辑 .gz 文本文件",
    "tool.lp.name": "日志解析",
    "tool.df.name": "差异查看",
    "tool.coming": "即将上线",
    "action.open": "打开 .gz",
    "action.openUnified": "打开",
    "action.save": "保存",
    "action.saveAs": "另存为",
    "action.refresh": "刷新",
    "action.clear": "清空",
    "top.title": "GZ 编辑器",
    "top.subtitle": "解压、编辑并重新压缩 .gz 文件中的文本",
    "status.label": "状态",
    "status.tool": "GZ 编辑器",
    "search.placeholder": "在文件中搜索",
    "search.prev": "上一个",
    "search.next": "下一个",
    "search.case": "Aa",
    "search.whole": "全词",
    "status.ready": "就绪",
    "hero.active.label": "当前工具",
    "hero.active.title": "GZ 编辑器",
    "hero.active.subtitle":
      "无需离开工具箱即可解压、查看和修改归档日志。更多工具启用后可在侧边栏切换。",
    "hero.active.tag1": "文本优先",
    "hero.active.tag2": "多标签",
    "hero.active.tag3": "最近记录",
    "hero.shell.label": "工作台",
    "hero.shell.title": "已就位",
    "hero.shell.subtitle":
      "GT 外壳为多工具而生，侧边导航与快捷操作常驻，主区域专注当前工具。",
    "hero.shell.tag1": "工具槽位：1/6",
    "hero.shell.tag2": "主题：余烬",
    "download.placeholder": "粘贴 .gz URL（https://...）",
    "folder.new": "新建目录",
    "folder.unnamed": "未命名目录",
    "folder.uncategorized": "未归类",
    "menu.remove": "从列表移除",
    "menu.openFolder": "打开所在文件夹",
    "menu.copyPath": "复制路径",
    "menu.rename": "重命名文件",
    "menu.deleteFolder": "删除目录",
    "menu.renameFolder": "重命名目录",
    "prompt.ok": "确定",
    "prompt.cancel": "取消",
    "prompt.unsavedTitle": "未保存更改",
    "prompt.unsavedBody": "关闭前是否保存？",
    "prompt.save": "保存",
    "prompt.discard": "不保存",
    "dmp.decode": "解码",
    "dmp.decode.hint": "正在解码 .dmp...",
    "dmp.decode.error": "解码失败。",
    "recent.title": "最近文件",
    "recent.empty": "暂无最近文件",
    "file.label": "当前文件",
    "file.none": "未加载文件",
    "encoding.label": "编码",
    "lang.label": "语言",
    "lang.aria": "语言选择",
    "doc.untitled": "未命名",
    "doc.unsaved": "未保存",
    "status.opening": "正在打开...",
    "status.openCanceled": "已取消打开。",
    "status.loaded": "已加载。",
    "status.alreadyOpen": "已打开。",
    "status.urlMissing": "请输入 URL。",
    "status.downloading": "正在下载...",
    "status.downloadCanceled": "已取消下载。",
    "status.downloaded": "已下载。",
    "status.saving": "正在保存...",
    "status.saveCanceled": "已取消保存。",
    "status.saved": "已保存。",
    "status.recentLoadFailed": "加载最近文件失败。",
    "status.recentClearFailed": "清空最近文件失败。",
    "status.recentCleared": "已清空最近文件。",
    "status.encodingSet": "编码已设置为下次保存生效。",
    "status.reloadedEncoding": "已按新编码重新加载。"
  }
};

function t(key) {
  return i18n[currentLang]?.[key] ?? i18n.en[key] ?? key;
}

function applyI18n(lang) {
  currentLang = i18n[lang] ? lang : "en";
  document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
  document.title = t("document.title");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const value = t(key);
    if (value) el.textContent = value;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    const value = t(key);
    if (value) el.setAttribute("placeholder", value);
  });

  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    const value = t(key);
    if (value) el.setAttribute("aria-label", value);
  });

  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    const value = t(key);
    if (value) el.setAttribute("title", value);
  });

  if (statusLangBtn) {
    statusLangBtn.textContent = currentLang === "zh" ? "中文" : "EN";
  }

  if (recentListEl && recentListEl.classList.contains("empty")) {
    recentListEl.textContent = t("recent.empty");
  }
  if (lastStatusKey) {
    setStatusKey(lastStatusKey, lastStatusIsError);
  }
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
  lastStatusKey = null;
  lastStatusIsError = isError;
}

function setStatusKey(key, isError = false) {
  setStatus(t(key), isError);
  lastStatusKey = key;
  lastStatusIsError = isError;
}

function updateButtons() {
  const doc = getActiveDoc();
  saveBtn.disabled = !doc || !doc.path || !doc.dirty || doc.isDmp;
  saveAsBtn.disabled = !doc;
}

function getActiveDoc() {
  return docs.find((doc) => doc.id === activeId) || null;
}

function docNameFromPath(filePath) {
  if (!filePath) return t("doc.untitled");
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

function docDisplayName(doc) {
  if (doc.path) return docNameFromPath(doc.path);
  if (doc.suggestedName) return doc.suggestedName;
  return t("doc.untitled");
}

function docLocationLabel(doc) {
  return doc.path || doc.sourceUrl || t("doc.unsaved");
}

function splitMiddleEllipsis(text, tailChars = 12) {
  if (!text) return { head: "", tail: "" };
  if (text.length <= tailChars + 3) return { head: text, tail: "" };
  return { head: text.slice(0, text.length - tailChars), tail: text.slice(-tailChars) };
}

function isDmpDoc(doc) {
  if (!doc) return false;
  if (doc.isDmp) return true;
  if (doc.path) return doc.path.toLowerCase().endsWith(".dmp");
  return false;
}

function setStatusEncodingLabel(value) {
  if (!statusEncodingBtn) return;
  if (value === "gbk") {
    statusEncodingBtn.textContent = "GBK";
  } else if (value === "latin1") {
    statusEncodingBtn.textContent = "Latin-1";
  } else {
    statusEncodingBtn.textContent = "UTF-8";
  }
}

function ensureEmptyModel() {
  if (!emptyModel) {
    emptyModel = window.monaco.editor.createModel("", "plaintext");
  }
  return emptyModel;
}

function showTextPrompt({ title, value }) {
  return new Promise((resolve) => {
    if (!textPrompt || !textPromptInput || !textPromptTitle || !textPromptOk || !textPromptCancel) {
      resolve(null);
      return;
    }
    promptResolve = resolve;
    textPromptTitle.textContent = title || "";
    textPromptInput.value = value || "";
    textPrompt.classList.add("open");
    textPrompt.setAttribute("aria-hidden", "false");
    textPromptInput.focus();
    textPromptInput.select();
  });
}

function closeTextPrompt(result) {
  if (!textPrompt) return;
  textPrompt.classList.remove("open");
  textPrompt.setAttribute("aria-hidden", "true");
  if (promptResolve) {
    promptResolve(result);
    promptResolve = null;
  }
}

function showUnsavedPrompt() {
  return new Promise((resolve) => {
    if (!unsavedPrompt) {
      resolve("cancel");
      return;
    }
    unsavedResolve = resolve;
    unsavedPrompt.classList.add("open");
    unsavedPrompt.setAttribute("aria-hidden", "false");
  });
}

function closeUnsavedPrompt(result) {
  if (!unsavedPrompt) return;
  unsavedPrompt.classList.remove("open");
  unsavedPrompt.setAttribute("aria-hidden", "true");
  if (unsavedResolve) {
    unsavedResolve(result);
    unsavedResolve = null;
  }
}

function loadGroups() {
  try {
    const raw = localStorage.getItem("gt-recent-groups");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: item.id,
      name: item.name || t("folder.unnamed"),
      paths: Array.isArray(item.paths) ? item.paths : [],
      collapsed: !!item.collapsed
    }));
  } catch {
    return [];
  }
}

function saveGroups() {
  localStorage.setItem("gt-recent-groups", JSON.stringify(recentGroups));
}

function createFolder(name) {
  const id = `grp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const folderName = name || t("folder.unnamed");
  recentGroups.push({ id, name: folderName, paths: [], collapsed: false });
  saveGroups();
  renderRecentList();
}

function renameFolder(id, name) {
  const folder = recentGroups.find((item) => item.id === id);
  if (!folder) return;
  folder.name = name || t("folder.unnamed");
  saveGroups();
  renderRecentList();
}

function deleteFolder(id) {
  recentGroups = recentGroups.filter((item) => item.id !== id);
  saveGroups();
  renderRecentList();
}

function addToFolder(id, filePath) {
  const folder = recentGroups.find((item) => item.id === id);
  if (!folder || !filePath) return;
  if (!folder.paths.includes(filePath)) {
    folder.paths.push(filePath);
    saveGroups();
  }
  renderRecentList();
}

function removeFromFolder(filePath) {
  let changed = false;
  recentGroups.forEach((folder) => {
    const next = folder.paths.filter((item) => item !== filePath);
    if (next.length !== folder.paths.length) {
      folder.paths = next;
      changed = true;
    }
  });
  if (changed) {
    saveGroups();
    renderRecentList();
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function updateSearchCount() {
  if (!searchCountEl) return;
  if (!searchMatches.length) {
    searchCountEl.textContent = "0/0";
    return;
  }
  const displayIndex = Math.min(searchIndex + 1, searchMatches.length);
  searchCountEl.textContent = `${displayIndex}/${searchMatches.length}`;
}

function jumpToMatch(index) {
  if (!monacoEditor || !searchMatches.length) {
    updateSearchCount();
    return;
  }
  const clamped = (index + searchMatches.length) % searchMatches.length;
  searchIndex = clamped;
  const match = searchMatches[searchIndex];
  monacoEditor.setSelection(match.range);
  monacoEditor.revealRangeInCenter(match.range);
  updateSearchCount();
}

function updateSearchMatches(shouldJump = false) {
  if (!searchInput || !monacoEditor) return;
  const doc = getActiveDoc();
  if (!doc) {
    searchMatches = [];
    if (monacoEditor) {
      searchDecorations = monacoEditor.deltaDecorations(searchDecorations, []);
    }
    updateSearchCount();
    return;
  }

  const query = searchInput.value.trim();
  searchQuery = query;
  if (!query) {
    searchMatches = [];
    searchDecorations = monacoEditor.deltaDecorations(searchDecorations, []);
    updateSearchCount();
    return;
  }

  const matchCase = !!searchCaseEl?.checked;
  const wholeWord = !!searchWholeEl?.checked;
  const isRegex = wholeWord;
  const pattern = wholeWord ? `\\b${escapeRegExp(query)}\\b` : query;

  searchMatches = doc.model.findMatches(
    pattern,
    false,
    isRegex,
    matchCase,
    null,
    false,
    10000
  );

  searchDecorations = monacoEditor.deltaDecorations(
    searchDecorations,
    searchMatches.map((match) => ({
      range: match.range,
      options: {
        inlineClassName: "search-highlight"
      }
    }))
  );

  if (shouldJump && searchMatches.length) {
    searchIndex = 0;
    jumpToMatch(searchIndex);
  } else {
    updateSearchCount();
  }
}

async function ensureDmpText(doc) {
  if (!doc || !isDmpDoc(doc)) return "";
  if (doc.dmpAnalysisText) return doc.dmpAnalysisText;
  setStatus(t("dmp.decode.hint"));
  const result = await window.gzipApi.analyzeDmp({
    filePath: doc.path,
    format: "text"
  });
  const output = result.error ? result.error : result.output || "";
  doc.dmpAnalysisText = output || t("dmp.decode.error");
  return doc.dmpAnalysisText;
}

async function decodeDmpToEditor(doc) {
  if (!doc || !isDmpDoc(doc)) return;
  suppressDocChange = true;
  doc.model.setValue(t("dmp.decode.hint"));
  suppressDocChange = false;
  const text = await ensureDmpText(doc);
  suppressDocChange = true;
  doc.model.setValue(text);
  suppressDocChange = false;
}

function updateDmpUI() {
  const doc = getActiveDoc();
  if (!doc || !isDmpDoc(doc)) return;
  decodeDmpToEditor(doc);
}

function renderTabs() {
  tabsEl.innerHTML = "";
  docs.forEach((doc) => {
    const tab = document.createElement("button");
    tab.className = "tab" + (doc.id === activeId ? " active" : "") + (doc.dirty ? " dirty" : "");
    tab.setAttribute("title", docLocationLabel(doc));

    const label = document.createElement("span");
    label.className = "tab-label";
    const name = docDisplayName(doc);
    const parts = splitMiddleEllipsis(name, 12);
    if (!parts.tail) {
      label.textContent = name;
    } else {
      const head = document.createElement("span");
      head.className = "tab-label-head";
      head.textContent = parts.head;
      const dots = document.createElement("span");
      dots.className = "tab-label-ellipsis";
      dots.textContent = "...";
      const tail = document.createElement("span");
      tail.className = "tab-label-tail";
      tail.textContent = parts.tail;
      label.appendChild(head);
      label.appendChild(dots);
      label.appendChild(tail);
    }
    tab.appendChild(label);

    const closeBtn = document.createElement("button");
    closeBtn.className = "tab-close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "Close tab");
    closeBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      closeDoc(doc.id);
    });
    tab.appendChild(closeBtn);

    tab.addEventListener("click", () => activateDoc(doc.id));
    tabsEl.appendChild(tab);
  });
}

function activateDoc(docId) {
  const doc = docs.find((d) => d.id === docId);
  if (!doc) return;
  activeId = docId;
  if (doc.path && doc.path.toLowerCase().endsWith(".dmp")) {
    doc.isDmp = true;
  }
  monacoEditor.setModel(doc.model);
  if (isDmpDoc(doc) && doc.model.getValue()) {
    doc.model.setValue("");
  }
  monacoEditor.updateOptions({ readOnly: isDmpDoc(doc) });
  encodingSelect.value = doc.encoding || "utf8";
  setStatusEncodingLabel(doc.encoding || "utf8");
  renderTabs();
  updateButtons();
  updateSearchMatches(false);
  updateDmpUI();
}

function closeDoc(docId) {
  const index = docs.findIndex((doc) => doc.id === docId);
  if (index === -1) return;
  const doc = docs[index];
  if (doc?.dirty) {
    showUnsavedPrompt().then(async (choice) => {
      if (choice === "save") {
        const saved = await saveActive(doc.path || null);
        if (saved) removeDoc(docId);
      } else if (choice === "discard") {
        removeDoc(docId);
      }
    });
    return;
  }
  removeDoc(docId);
}

function removeDoc(docId) {
  const index = docs.findIndex((doc) => doc.id === docId);
  if (index === -1) return;
  const [doc] = docs.splice(index, 1);
  if (doc?.model) doc.model.dispose();

  if (activeId === docId) {
    const nextDoc = docs[index] || docs[index - 1] || null;
    activeId = nextDoc ? nextDoc.id : null;
    if (nextDoc) {
      monacoEditor.setModel(nextDoc.model);
      encodingSelect.value = nextDoc.encoding || "utf8";
      setStatusEncodingLabel(nextDoc.encoding || "utf8");
    } else {
      monacoEditor.setModel(ensureEmptyModel());
    }
  }

  renderTabs();
  updateButtons();
  updateSearchMatches(false);
  updateDmpUI();
}

function markDirty(docId, dirty) {
  const doc = docs.find((d) => d.id === docId);
  if (!doc) return;
  if (isDmpDoc(doc)) return;
  doc.dirty = dirty;
  renderTabs();
  updateButtons();
}

function createDoc({ path, text, encoding, suggestedName, sourceUrl, isDmp }) {
  const content = isDmp ? "" : text || "";
  const model = window.monaco.editor.createModel(content, "plaintext");
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const doc = {
    id,
    path: path || "",
    suggestedName: suggestedName || "",
    sourceUrl: sourceUrl || "",
    encoding: encoding || "utf8",
    model,
    dirty: false,
    isDmp: !!isDmp
  };

  model.onDidChangeContent(() => {
    if (!suppressDocChange) markDirty(id, true);
    if (searchQuery) updateSearchMatches(false);
  });
  docs.push(doc);
  return doc;
}

async function loadMonaco() {
  return new Promise((resolve) => {
    window.require.config({ paths: { vs: "node_modules/monaco-editor/min/vs" } });
    window.require(["vs/editor/editor.main"], () => {
      resolve(window.monaco);
    });
  });
}

async function initEditor() {
  await loadMonaco();

  monacoEditor = window.monaco.editor.create(editorHost, {
    value: "",
    language: "plaintext",
    theme: "vs-dark",
    fontFamily: "JetBrains Mono",
    fontSize: 14,
    minimap: { enabled: false },
    automaticLayout: true
  });

  editorReady = true;
  setStatusKey("status.ready");
  updateButtons();
}

async function openWithDialog() {
  if (!editorReady) await initEditor();
  setStatusKey("status.opening");
  const encoding = encodingSelect.value || "utf8";
  const result = await window.gzipApi.open({ encoding });

  if (result.canceled) {
    setStatusKey("status.openCanceled");
    return;
  }
  if (result.error) {
    setStatus(result.error, true);
    return;
  }

  const doc = createDoc({ path: result.path, text: result.text, encoding, isDmp: result.isDmp });
  activateDoc(doc.id);
  markDirty(doc.id, false);
  updateRecent(result.recent);
  setStatusKey("status.loaded");
}

async function openFromPath(filePath) {
  const existing = docs.find((doc) => doc.path === filePath);
  if (existing) {
    activateDoc(existing.id);
    setStatusKey("status.alreadyOpen");
    return;
  }
  setStatusKey("status.opening");
  const encoding = encodingSelect.value || "utf8";
  const result = await window.gzipApi.openPath({ filePath, encoding });
  if (result.canceled) {
    setStatusKey("status.openCanceled");
    return;
  }
  if (result.error) {
    setStatus(result.error, true);
    return;
  }
  const doc = createDoc({ path: result.path, text: result.text, encoding, isDmp: result.isDmp });
  activateDoc(doc.id);
  markDirty(doc.id, false);
  updateRecent(result.recent);
  setStatusKey("status.loaded");
}

async function saveActive(targetPath) {
  const doc = getActiveDoc();
  if (!doc) return false;
  if (isDmpDoc(doc)) return false;

  setStatusKey("status.saving");
  const result = await window.gzipApi.save({
    text: doc.model.getValue(),
    targetPath: targetPath || null,
    sourcePath: doc.path || doc.suggestedName || null,
    encoding: doc.encoding || "utf8"
  });

  if (result.canceled) {
    setStatusKey("status.saveCanceled");
    return false;
  }
  if (result.error) {
    setStatus(result.error, true);
    return false;
  }

  doc.path = result.path;
  doc.suggestedName = "";
  doc.sourceUrl = "";
  markDirty(doc.id, false);
  activateDoc(doc.id);
  updateRecent(result.recent);
  setStatusKey("status.saved");
  return true;
}

async function saveDmpAsText() {
  const doc = getActiveDoc();
  if (!doc || !isDmpDoc(doc)) return;
  const base = doc.path
    ? doc.path.replace(/\.dmp$/i, ".txt")
    : "untitled.txt";
  const pick = await window.gzipApi.pickSavePath({
    defaultPath: base,
    filters: [
      { name: "Text", extensions: ["txt"] },
      { name: "All Files", extensions: ["*"] }
    ]
  });
  if (pick?.canceled || !pick?.path) return;
  const text = await ensureDmpText(doc);
  const result = await window.gzipApi.save({
    text,
    targetPath: pick.path,
    sourcePath: base,
    encoding: "utf8"
  });
  if (result?.error) {
    setStatus(result.error, true);
  } else if (result?.canceled) {
    setStatusKey("status.saveCanceled");
  } else {
    setStatusKey("status.saved");
  }
}

let recentCache = [];

function fileIconLabel(filePath) {
  const name = docNameFromPath(filePath);
  const parts = name.split(".");
  const ext = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : "FILE";
  return ext.slice(0, 4);
}

function renderRecentItem(filePath) {
  const item = document.createElement("div");
  item.className = "recent-item";
  item.setAttribute("draggable", "true");
  item.setAttribute("data-path", filePath);

  const icon = document.createElement("div");
  icon.className = "file-icon";
  icon.textContent = fileIconLabel(filePath);

  const info = document.createElement("div");
  info.className = "recent-info";

  const name = document.createElement("div");
  name.className = "name";
  name.textContent = docNameFromPath(filePath);
  const pathEl = document.createElement("div");
  pathEl.className = "path";
  pathEl.textContent = filePath;
  info.appendChild(name);
  info.appendChild(pathEl);
  item.appendChild(icon);
  item.appendChild(info);
  item.addEventListener("click", () => openFromPath(filePath));
  item.addEventListener("dragstart", (event) => {
    item.classList.add("dragging");
    event.dataTransfer?.setData("text/plain", filePath);
  });
  item.addEventListener("dragend", () => item.classList.remove("dragging"));
  item.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    showContextMenu(event.clientX, event.clientY, [
      { label: t("menu.openFolder"), action: () => openFolder(filePath) },
      { label: t("menu.copyPath"), action: () => copyPath(filePath) },
      { label: t("menu.rename"), action: () => renamePath(filePath) },
      "sep",
      { label: t("menu.remove"), action: () => removeRecent(filePath) }
    ]);
  });
  return item;
}

function renderFolder(folder) {
  const container = document.createElement("div");
  container.className = "folder-item";
  container.setAttribute("data-folder", folder.id);

  const header = document.createElement("div");
  header.className = "folder-header";
  header.addEventListener("click", () => {
    folder.collapsed = !folder.collapsed;
    saveGroups();
    renderRecentList();
  });
  const title = document.createElement("div");
  title.textContent = folder.name;
  const caret = document.createElement("span");
  caret.className = "folder-caret";
  caret.textContent = folder.collapsed ? "▸" : "▾";
  const actions = document.createElement("button");
  actions.className = "btn subtle";
  actions.textContent = "⋯";
  actions.addEventListener("click", (event) => {
    event.stopPropagation();
    showContextMenu(event.clientX, event.clientY, [
      { label: t("menu.renameFolder"), action: () => renameFolderPrompt(folder.id, folder.name) },
      { label: t("menu.deleteFolder"), action: () => deleteFolder(folder.id) }
    ]);
  });
  header.appendChild(caret);
  header.appendChild(title);
  header.appendChild(actions);

  const body = document.createElement("div");
  body.className = "folder-body folder-drop";
  if (folder.collapsed) {
    body.style.display = "none";
  }
  body.addEventListener("dragover", (event) => {
    event.preventDefault();
    body.classList.add("drag-over");
  });
  body.addEventListener("dragleave", () => body.classList.remove("drag-over"));
  body.addEventListener("drop", (event) => {
    event.preventDefault();
    body.classList.remove("drag-over");
    const filePath = event.dataTransfer?.getData("text/plain");
    if (filePath) addToFolder(folder.id, filePath);
  });

  folder.paths.forEach((filePath) => {
    const item = renderRecentItem(filePath);
    body.appendChild(item);
  });

  container.appendChild(header);
  container.appendChild(body);
  return container;
}

function renderRecentList() {
  if (!recentListEl) return;
  recentListEl.classList.remove("empty");
  recentListEl.innerHTML = "";

  const grouped = new Set(recentGroups.flatMap((folder) => folder.paths));
  recentGroups.forEach((folder) => {
    recentListEl.appendChild(renderFolder(folder));
  });

  const rest = recentCache.filter((path) => !grouped.has(path));
  if (rest.length) {
    const header = document.createElement("div");
    header.className = "panel-title";
    header.textContent = t("folder.uncategorized");
    recentListEl.appendChild(header);
    rest.forEach((filePath) => {
      recentListEl.appendChild(renderRecentItem(filePath));
    });
  }

  if (!recentGroups.length && !rest.length) {
    recentListEl.classList.add("empty");
    recentListEl.textContent = t("recent.empty");
  }
}

function updateRecent(list) {
  recentCache = Array.isArray(list) ? list : [];
  renderRecentList();
}

async function refreshRecent() {
  const result = await window.gzipApi.recent();
  if (!result || result.error) {
    setStatusKey("status.recentLoadFailed", true);
    return;
  }
  updateRecent(result.recent);
}

async function removeRecent(filePath) {
  const result = await window.gzipApi.recentRemove({ filePath });
  if (!result || result.error) {
    setStatus(result?.error || "Failed to remove recent file.", true);
    return;
  }
  removeFromFolder(filePath);
  updateRecent(result.recent);
}

async function openFolder(filePath) {
  await window.gzipApi.openFolder({ filePath });
}

async function copyPath(filePath) {
  await window.gzipApi.copyPath({ filePath });
}

async function renamePath(filePath) {
  const base = docNameFromPath(filePath);
  const next = await showTextPrompt({ title: t("menu.rename"), value: base });
  if (!next || next === base) return;
  const result = await window.gzipApi.renamePath({ filePath, newName: next });
  if (result.error) {
    setStatus(result.error, true);
    return;
  }
  if (result.path) {
    docs.forEach((doc) => {
      if (doc.path === filePath) doc.path = result.path;
    });
  }
  updateRecent(result.recent);
}

encodingSelect.addEventListener("change", async () => {
  const doc = getActiveDoc();
  if (!doc) return;
  const nextEncoding = encodingSelect.value || "utf8";

  if (doc.encoding === nextEncoding) return;
  if (doc.dirty || !doc.path) {
    doc.encoding = nextEncoding;
    setStatusEncodingLabel(nextEncoding);
    setStatusKey("status.encodingSet");
    return;
  }

  const result = await window.gzipApi.openPath({ filePath: doc.path, encoding: nextEncoding });
  if (result.error) {
    setStatus(result.error, true);
    return;
  }

  doc.encoding = nextEncoding;
  setStatusEncodingLabel(nextEncoding);
  doc.model.setValue(result.text);
  markDirty(doc.id, false);
  setStatusKey("status.reloadedEncoding");
});

if (openBtn) {
  openBtn.addEventListener("click", openWithDialog);
}

function showContextMenu(x, y, items) {
  if (!contextMenu) return;
  contextMenu.innerHTML = "";
  items.forEach((item) => {
    if (item === "sep") {
      const sep = document.createElement("div");
      sep.className = "context-menu-sep";
      contextMenu.appendChild(sep);
      return;
    }
    const btn = document.createElement("button");
    btn.className = "context-menu-item";
    btn.textContent = item.label;
    btn.addEventListener("click", () => {
      hideContextMenu();
      item.action();
    });
    contextMenu.appendChild(btn);
  });
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
  contextMenu.classList.add("open");
  contextMenu.setAttribute("aria-hidden", "false");
}

function hideContextMenu() {
  if (!contextMenu) return;
  contextMenu.classList.remove("open");
  contextMenu.setAttribute("aria-hidden", "true");
}

document.addEventListener("click", () => hideContextMenu());
document.addEventListener("scroll", () => hideContextMenu(), true);

function renameFolderPrompt(id, currentName) {
  showTextPrompt({ title: t("menu.renameFolder"), value: currentName || "" }).then((next) => {
    if (!next) return;
    renameFolder(id, next);
  });
}

if (newFolderBtn) {
  newFolderBtn.addEventListener("click", () => {
    showTextPrompt({ title: t("folder.new"), value: t("folder.unnamed") }).then((name) => {
      if (name === null) return;
      createFolder(name);
    });
  });
}

if (sidebarResizer) {
  let resizing = false;
  sidebarResizer.addEventListener("mousedown", () => {
    resizing = true;
    document.body.style.cursor = "col-resize";
  });
  document.addEventListener("mouseup", () => {
    if (!resizing) return;
    resizing = false;
    document.body.style.cursor = "";
  });
  document.addEventListener("mousemove", (event) => {
    if (!resizing) return;
    const min = 180;
    const max = 420;
    const width = Math.max(min, Math.min(max, event.clientX - 56));
    document.documentElement.style.setProperty("--sidebar-width", `${width}px`);
    localStorage.setItem("gt-sidebar-width", `${width}`);
  });
}

if (searchInput) {
  searchInput.addEventListener("input", () => updateSearchMatches(true));
  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      if (event.shiftKey) {
        jumpToMatch(searchIndex - 1);
      } else {
        jumpToMatch(searchIndex + 1);
      }
    }
  });
}

if (searchPrevBtn) {
  searchPrevBtn.addEventListener("click", () => jumpToMatch(searchIndex - 1));
}

if (searchNextBtn) {
  searchNextBtn.addEventListener("click", () => jumpToMatch(searchIndex + 1));
}

if (searchCaseEl) {
  searchCaseEl.addEventListener("change", () => updateSearchMatches(true));
}

if (searchWholeEl) {
  searchWholeEl.addEventListener("change", () => updateSearchMatches(true));
}

if (editorHost) {
  editorHost.addEventListener("dragover", (event) => {
    event.preventDefault();
  });
  editorHost.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const file = event.dataTransfer?.files?.[0];
    if (!file || !file.path) return;
    openFromPath(file.path);
  });
}

document.addEventListener("dragover", (event) => {
  if (event.dataTransfer?.types?.includes("Files")) {
    event.preventDefault();
  }
});

document.addEventListener("drop", (event) => {
  if (event.defaultPrevented) return;
  const file = event.dataTransfer?.files?.[0];
  if (!file || !file.path) return;
  event.preventDefault();
  openFromPath(file.path);
});

function closeEncodingMenu() {
  if (!statusEncodingMenu || !statusEncodingBtn) return;
  statusEncodingMenu.classList.remove("open");
  statusEncodingMenu.setAttribute("aria-hidden", "true");
  statusEncodingBtn.setAttribute("aria-expanded", "false");
}

function toggleEncodingMenu() {
  if (!statusEncodingMenu || !statusEncodingBtn) return;
  const isOpen = statusEncodingMenu.classList.contains("open");
  if (isOpen) {
    closeEncodingMenu();
  } else {
    statusEncodingMenu.classList.add("open");
    statusEncodingMenu.setAttribute("aria-hidden", "false");
    statusEncodingBtn.setAttribute("aria-expanded", "true");
  }
}

if (statusEncodingBtn) {
  statusEncodingBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleEncodingMenu();
  });
}

if (statusEncodingMenu) {
  statusEncodingMenu.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const encoding = target.getAttribute("data-encoding");
    if (!encoding) return;
    encodingSelect.value = encoding;
    encodingSelect.dispatchEvent(new Event("change", { bubbles: true }));
    closeEncodingMenu();
  });
}

function closeLangMenu() {
  if (!statusLangMenu || !statusLangBtn) return;
  statusLangMenu.classList.remove("open");
  statusLangMenu.setAttribute("aria-hidden", "true");
  statusLangBtn.setAttribute("aria-expanded", "false");
}

function toggleLangMenu() {
  if (!statusLangMenu || !statusLangBtn) return;
  const isOpen = statusLangMenu.classList.contains("open");
  if (isOpen) {
    closeLangMenu();
  } else {
    statusLangMenu.classList.add("open");
    statusLangMenu.setAttribute("aria-hidden", "false");
    statusLangBtn.setAttribute("aria-expanded", "true");
  }
}

if (statusLangBtn) {
  statusLangBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleLangMenu();
  });
}

if (statusLangMenu) {
  statusLangMenu.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const lang = target.getAttribute("data-lang");
    if (!lang) return;
    localStorage.setItem("gt-lang", lang);
    applyI18n(lang);
    closeLangMenu();
  });
}

document.addEventListener("click", (event) => {
  if (statusEncodingMenu && statusEncodingBtn) {
    if (!statusEncodingMenu.contains(event.target) && !statusEncodingBtn.contains(event.target)) {
      closeEncodingMenu();
    }
  }
  if (statusLangMenu && statusLangBtn) {
    if (!statusLangMenu.contains(event.target) && !statusLangBtn.contains(event.target)) {
      closeLangMenu();
    }
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeEncodingMenu();
    closeLangMenu();
  }
});

saveBtn.addEventListener("click", () => {
  const doc = getActiveDoc();
  if (!doc) return;
  saveActive(doc.path || null);
});

saveAsBtn.addEventListener("click", () => {
  const doc = getActiveDoc();
  if (doc && isDmpDoc(doc)) {
    saveDmpAsText();
  } else {
    saveActive(null);
  }
});


window.addEventListener("DOMContentLoaded", async () => {
  const savedLang = localStorage.getItem("gt-lang");
  const inferred = navigator.language && navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
  const initialLang = savedLang || inferred;
  applyI18n(initialLang);
  setStatusEncodingLabel(encodingSelect?.value || "utf8");
  recentGroups = loadGroups();
  const savedWidth = Number(localStorage.getItem("gt-sidebar-width"));
  if (savedWidth) {
    document.documentElement.style.setProperty("--sidebar-width", `${savedWidth}px`);
  }
  if (textPrompt) {
    textPrompt.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.getAttribute("data-prompt-close") === "true") {
        closeTextPrompt(null);
      }
    });
  }
  if (textPromptOk) {
    textPromptOk.addEventListener("click", () => closeTextPrompt(textPromptInput?.value || ""));
  }
  if (textPromptCancel) {
    textPromptCancel.addEventListener("click", () => closeTextPrompt(null));
  }
  if (textPromptInput) {
    textPromptInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        closeTextPrompt(textPromptInput.value || "");
      }
      if (event.key === "Escape") {
        closeTextPrompt(null);
      }
    });
  }
  if (unsavedPrompt) {
    unsavedPrompt.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.getAttribute("data-unsaved-close") === "true") {
        closeUnsavedPrompt("cancel");
      }
    });
  }
  if (unsavedSave) {
    unsavedSave.addEventListener("click", () => closeUnsavedPrompt("save"));
  }
  if (unsavedDiscard) {
    unsavedDiscard.addEventListener("click", () => closeUnsavedPrompt("discard"));
  }
  if (unsavedCancel) {
    unsavedCancel.addEventListener("click", () => closeUnsavedPrompt("cancel"));
  }
  await initEditor();
  await refreshRecent();
});
