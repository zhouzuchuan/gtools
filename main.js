const { app, BrowserWindow, dialog, ipcMain, shell, clipboard } = require("electron");
const path = require("path");
const fs = require("fs");
const zlib = require("zlib");
const iconv = require("iconv-lite");
const { pipeline } = require("stream/promises");
const { Readable } = require("stream");
const http = require("http");
const https = require("https");
const { URL } = require("url");
const { execFile } = require("child_process");
const os = require("os");
const AdmZip = require("adm-zip");
const tar = require("tar");

let mainWindow;
const RECENT_LIMIT = 12;

if (process.env.NODE_ENV === "development") {
  try {
    const electronPath = path.join(
      __dirname,
      "node_modules",
      ".bin",
      process.platform === "win32" ? "electron.cmd" : "electron"
    );
    require("electron-reload")(__dirname, {
      electron: electronPath,
      forceHardReset: true,
      hardResetMethod: "exit"
    });
  } catch (err) {
    console.warn("Hot reload disabled:", err);
  }
}


function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));
}

function recentFilePath() {
  return path.join(app.getPath("userData"), "recent.json");
}

async function loadRecent() {
  try {
    const raw = await fs.promises.readFile(recentFilePath(), "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveRecent(list) {
  try {
    await fs.promises.writeFile(recentFilePath(), JSON.stringify(list, null, 2), "utf8");
  } catch {
    // Best-effort; ignore errors for recent list.
  }
}

async function touchRecent(filePath) {
  const list = await loadRecent();
  const normalized = path.resolve(filePath);
  const next = [normalized, ...list.filter((item) => item !== normalized)];
  await saveRecent(next.slice(0, RECENT_LIMIT));
  return next.slice(0, RECENT_LIMIT);
}

function isGzipPath(filePath) {
  return filePath.toLowerCase().endsWith(".gz");
}

function isDmpPath(filePath) {
  return filePath.toLowerCase().endsWith(".dmp");
}

async function gzipReadText(filePath, encoding) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = fs
      .createReadStream(filePath)
      .pipe(zlib.createGunzip())
      .pipe(iconv.decodeStream(encoding));

    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(chunks.join("")));
  });
}

async function gzipWriteText(filePath, text, encoding) {
  const source = Readable.from([text]);
  const encode = iconv.encodeStream(encoding);
  const gzip = zlib.createGzip();
  const output = fs.createWriteStream(filePath);

  await pipeline(source, encode, gzip, output);
}

async function readTextFile(filePath, encoding) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = fs.createReadStream(filePath).pipe(iconv.decodeStream(encoding));
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(chunks.join("")));
  });
}

async function writeTextFile(filePath, text, encoding) {
  const source = Readable.from([text]);
  const encode = iconv.encodeStream(encoding);
  const output = fs.createWriteStream(filePath);
  await pipeline(source, encode, output);
}

async function readBinarySlice(filePath, maxBytes) {
  const handle = await fs.promises.open(filePath, "r");
  try {
    const size = (await handle.stat()).size;
    const readSize = Math.min(size, maxBytes);
    const buffer = Buffer.alloc(readSize);
    await handle.read(buffer, 0, readSize, 0);
    return buffer;
  } finally {
    await handle.close();
  }
}

function bufferToHexDump(buffer) {
  const lines = [];
  for (let i = 0; i < buffer.length; i += 16) {
    const slice = buffer.slice(i, i + 16);
    const hex = Array.from(slice)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join(" ");
    const ascii = Array.from(slice)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : "."))
      .join("");
    lines.push(`${i.toString(16).padStart(8, "0")}  ${hex.padEnd(47, " ")}  ${ascii}`);
  }
  return lines.join("\n");
}

function extractAsciiStrings(buffer, minLength) {
  const strings = [];
  let current = "";
  let start = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const byte = buffer[i];
    if (byte >= 32 && byte <= 126) {
      if (!current) start = i;
      current += String.fromCharCode(byte);
    } else {
      if (current.length >= minLength) {
        strings.push({ offset: start, text: current, encoding: "ascii" });
      }
      current = "";
    }
  }
  if (current.length >= minLength) {
    strings.push({ offset: start, text: current, encoding: "ascii" });
  }
  return strings;
}

function extractUtf16LeStrings(buffer, minLength) {
  const strings = [];
  let i = 0;
  while (i < buffer.length - 1) {
    const byte = buffer[i];
    const next = buffer[i + 1];
    if (byte >= 32 && byte <= 126 && next === 0) {
      const start = i;
      let text = "";
      while (i < buffer.length - 1) {
        const b = buffer[i];
        const n = buffer[i + 1];
        if (b >= 32 && b <= 126 && n === 0) {
          text += String.fromCharCode(b);
          i += 2;
        } else {
          break;
        }
      }
      if (text.length >= minLength) {
        strings.push({ offset: start, text, encoding: "utf16le" });
      }
      continue;
    }
    i += 1;
  }
  return strings;
}

const MINIDUMP_STACKWALK_URLS = {
  darwin: "https://s3.amazonaws.com/getsentry-builds/getsentry/breakpad-tools/breakpad-tools-macos.zip",
  win32: "https://s3.amazonaws.com/getsentry-builds/getsentry/breakpad-tools/windows/breakpad-tools-windows.zip"
};

async function findFileRecursive(rootDir, filename, maxDepth = 6) {
  if (maxDepth < 0) return null;
  const entries = await fs.promises.readdir(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isFile() && entry.name === filename) {
      return fullPath;
    }
    if (entry.isDirectory()) {
      const found = await findFileRecursive(fullPath, filename, maxDepth - 1);
      if (found) return found;
    }
  }
  return null;
}

async function ensureMinidumpStackwalk() {
  const platform = process.platform;
  const url = MINIDUMP_STACKWALK_URLS[platform];
  if (!url) {
    throw new Error("Unsupported platform for minidump_stackwalk download.");
  }

  const binName = platform === "win32" ? "minidump_stackwalk.exe" : "minidump_stackwalk";
  const toolRoot = path.join(app.getPath("userData"), "tools", "minidump_stackwalk");
  const cachedPath = path.join(toolRoot, binName);

  try {
    await fs.promises.access(cachedPath, fs.constants.X_OK);
    return cachedPath;
  } catch {}

  await fs.promises.mkdir(toolRoot, { recursive: true });
  const ext = url.endsWith(".zip") ? ".zip" : ".tar.gz";
  const archivePath = path.join(os.tmpdir(), `minidump_stackwalk-${Date.now()}${ext}`);
  await downloadToFileWithProgress(url, archivePath, () => {});

  const extractDir = path.join(toolRoot, `extract-${Date.now()}`);
  await fs.promises.mkdir(extractDir, { recursive: true });
  if (ext === ".zip") {
    const zip = new AdmZip(archivePath);
    zip.extractAllTo(extractDir, true);
  } else {
    await tar.x({ file: archivePath, cwd: extractDir });
  }

  const found = await findFileRecursive(extractDir, binName);
  if (!found) {
    throw new Error("minidump_stackwalk binary not found after extraction.");
  }
  await fs.promises.copyFile(found, cachedPath);
  if (platform !== "win32") {
    await fs.promises.chmod(cachedPath, 0o755);
  }
  return cachedPath;
}

async function downloadToFileWithProgress(urlString, destPath, onProgress) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(urlString);
    } catch (err) {
      reject(new Error("Invalid URL."));
      return;
    }

    const client = url.protocol === "https:" ? https : url.protocol === "http:" ? http : null;
    if (!client) {
      reject(new Error("Only http/https URLs are supported."));
      return;
    }

    const request = client.get(url, (response) => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        downloadToFileWithProgress(response.headers.location, destPath, onProgress).then(resolve).catch(reject);
        return;
      }

      if (response.statusCode !== 200) {
        reject(new Error(`Download failed with status ${response.statusCode}.`));
        return;
      }

      const total = Number(response.headers["content-length"]) || 0;
      let received = 0;
      const fileStream = fs.createWriteStream(destPath);
      response.on("data", (chunk) => {
        received += chunk.length;
        if (onProgress) {
          onProgress({ received, total });
        }
      });
      response.pipe(fileStream);
      fileStream.on("finish", () => fileStream.close(resolve));
      fileStream.on("error", reject);
    });

    request.on("error", reject);
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("gzip:open", async (_event, payload) => {
  const encoding = payload?.encoding || "utf8";
  const owner = BrowserWindow.fromWebContents(_event.sender) || mainWindow;
  const result = await (owner
    ? dialog.showOpenDialog(owner, {
        title: "Open File",
        properties: ["openFile"],
        filters: [
          { name: "All Files", extensions: ["*"] },
          { name: "GZip", extensions: ["gz"] },
          { name: "Text", extensions: ["txt", "log", "json", "md", "csv", "xml", "yaml", "yml"] }
        ]
      })
    : dialog.showOpenDialog({
        title: "Open File",
        properties: ["openFile"],
        filters: [
          { name: "All Files", extensions: ["*"] },
          { name: "GZip", extensions: ["gz"] },
          { name: "Text", extensions: ["txt", "log", "json", "md", "csv", "xml", "yaml", "yml"] }
        ]
      }));

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }

  const filePath = result.filePaths[0];

  let text;
  try {
    if (isDmpPath(filePath)) {
      text = "";
    } else {
      text = isGzipPath(filePath)
        ? await gzipReadText(filePath, encoding)
        : await readTextFile(filePath, encoding);
    }
  } catch (err) {
    return { canceled: false, error: "Failed to read or decode content." };
  }

  const recent = await touchRecent(filePath);
  return { canceled: false, path: filePath, text, recent, isDmp: isDmpPath(filePath) };
});

ipcMain.handle("gzip:openPath", async (_event, payload) => {
  const { filePath, encoding } = payload || {};
  if (!filePath) return { canceled: false, error: "Missing file path." };

  let text;
  try {
    if (isDmpPath(filePath)) {
      text = "";
    } else {
      text = isGzipPath(filePath)
        ? await gzipReadText(filePath, encoding || "utf8")
        : await readTextFile(filePath, encoding || "utf8");
    }
  } catch {
    return { canceled: false, error: "Failed to read or decode content." };
  }

  const recent = await touchRecent(filePath);
  return { canceled: false, path: filePath, text, recent, isDmp: isDmpPath(filePath) };
});

ipcMain.handle("gzip:save", async (_event, payload) => {
  const { text, targetPath, sourcePath, encoding } = payload || {};
  if (typeof text !== "string") {
    return { canceled: false, error: "No text to save." };
  }

  let finalPath = targetPath;
  if (!finalPath) {
    const suggested = sourcePath || "untitled.txt";
    const owner = BrowserWindow.fromWebContents(_event.sender) || mainWindow;
    const saveResult = await (owner
      ? dialog.showSaveDialog(owner, {
          title: "Save File",
          defaultPath: suggested,
          filters: [
            { name: "All Files", extensions: ["*"] },
            { name: "GZip", extensions: ["gz"] },
            { name: "Text", extensions: ["txt", "log", "json", "md", "csv", "xml", "yaml", "yml"] }
          ]
        })
      : dialog.showSaveDialog({
          title: "Save File",
          defaultPath: suggested,
          filters: [
            { name: "All Files", extensions: ["*"] },
            { name: "GZip", extensions: ["gz"] },
            { name: "Text", extensions: ["txt", "log", "json", "md", "csv", "xml", "yaml", "yml"] }
          ]
        }));
    if (saveResult.canceled || !saveResult.filePath) {
      return { canceled: true };
    }
    finalPath = saveResult.filePath;
  }

  try {
    if (isGzipPath(finalPath)) {
      await gzipWriteText(finalPath, text, encoding || "utf8");
    } else {
      await writeTextFile(finalPath, text, encoding || "utf8");
    }
  } catch (err) {
    return { canceled: false, error: "Failed to write file." };
  }

  const recent = await touchRecent(finalPath);
  return { canceled: false, path: finalPath, recent };
});

ipcMain.handle("file:pickSavePath", async (_event, payload) => {
  const { defaultPath, filters } = payload || {};
  const owner = BrowserWindow.fromWebContents(_event.sender) || mainWindow;
  const options = {
    title: "Save File",
    defaultPath: defaultPath || "untitled.txt",
    filters:
      filters && filters.length
        ? filters
        : [
            { name: "All Files", extensions: ["*"] },
            { name: "JSON", extensions: ["json"] }
          ]
  };
  const result = await (owner ? dialog.showSaveDialog(owner, options) : dialog.showSaveDialog(options));
  if (result.canceled || !result.filePath) return { canceled: true };
  return { canceled: false, path: result.filePath };
});

ipcMain.handle("gzip:recent", async () => {
  const list = await loadRecent();
  return { canceled: false, recent: list };
});

ipcMain.handle("gzip:recentClear", async () => {
  await saveRecent([]);
  return { canceled: false, recent: [] };
});

ipcMain.handle("gzip:recentRemove", async (_event, payload) => {
  const filePath = payload?.filePath;
  if (!filePath) return { canceled: false, error: "Missing file path." };
  const list = await loadRecent();
  const next = list.filter((item) => item !== filePath);
  await saveRecent(next);
  return { canceled: false, recent: next };
});

ipcMain.handle("gzip:openFolder", async (_event, payload) => {
  const filePath = payload?.filePath;
  if (!filePath) return { canceled: false, error: "Missing file path." };
  shell.showItemInFolder(filePath);
  return { canceled: false };
});

ipcMain.handle("gzip:copyPath", async (_event, payload) => {
  const filePath = payload?.filePath;
  if (!filePath) return { canceled: false, error: "Missing file path." };
  clipboard.writeText(filePath);
  return { canceled: false };
});

ipcMain.handle("gzip:renamePath", async (_event, payload) => {
  const filePath = payload?.filePath;
  const newName = payload?.newName;
  if (!filePath || !newName) {
    return { canceled: false, error: "Missing rename parameters." };
  }
  const dir = path.dirname(filePath);
  const nextPath = path.join(dir, newName);
  try {
    await fs.promises.rename(filePath, nextPath);
    const list = await loadRecent();
    const updated = list.map((item) => (item === filePath ? nextPath : item));
    await saveRecent(updated);
    return { canceled: false, path: nextPath, recent: updated };
  } catch (err) {
    return { canceled: false, error: err.message || "Rename failed." };
  }
});

ipcMain.handle("gzip:download", async (_event, payload) => {
  const { url, encoding, clientId } = payload || {};
  if (!url || typeof url !== "string") {
    return { canceled: false, error: "Missing download URL." };
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { canceled: false, error: "Invalid URL." };
  }

  const baseName = path.basename(parsed.pathname || "") || "download.gz";
  const tempPath = path.join(app.getPath("temp"), `gz-editor-${Date.now()}-${baseName}`);

  try {
    const sender = _event.sender;
    sender.send("gzip:downloadProgress", {
      id: clientId,
      received: 0,
      total: 0,
      percent: 0,
      status: "start"
    });
    await downloadToFileWithProgress(url, tempPath, ({ received, total }) => {
      const percent = total ? Math.min(100, Math.round((received / total) * 100)) : 0;
      sender.send("gzip:downloadProgress", { id: clientId, received, total, percent, status: "progress" });
    });
    const text = await gzipReadText(tempPath, encoding || "utf8");
    sender.send("gzip:downloadProgress", {
      id: clientId,
      received: 0,
      total: 0,
      percent: 100,
      status: "done"
    });
    return { canceled: false, text, suggestedName: baseName, sourceUrl: url };
  } catch (err) {
    _event.sender.send("gzip:downloadProgress", {
      id: clientId,
      received: 0,
      total: 0,
      percent: 0,
      status: "error",
      message: err.message || "Download failed."
    });
    return { canceled: false, error: err.message || "Download failed." };
  }
});

ipcMain.handle("dmp:readHex", async (_event, payload) => {
  const { filePath, maxBytes } = payload || {};
  if (!filePath) return { canceled: false, error: "Missing file path." };
  try {
    const buffer = await readBinarySlice(filePath, maxBytes || 65536);
    return { canceled: false, hex: bufferToHexDump(buffer) };
  } catch (err) {
    return { canceled: false, error: err.message || "Failed to read file." };
  }
});

ipcMain.handle("dmp:readStrings", async (_event, payload) => {
  const { filePath, maxBytes, minLength } = payload || {};
  if (!filePath) return { canceled: false, error: "Missing file path." };
  try {
    const buffer = await readBinarySlice(filePath, maxBytes || 1024 * 1024);
    const min = minLength || 4;
    const strings = [...extractAsciiStrings(buffer, min), ...extractUtf16LeStrings(buffer, min)];
    strings.sort((a, b) => a.offset - b.offset);
    return { canceled: false, strings };
  } catch (err) {
    return { canceled: false, error: err.message || "Failed to read file." };
  }
});

ipcMain.handle("dmp:analyze", async (_event, payload) => {
  const { filePath, toolPath, symbolPath, format } = payload || {};
  if (!filePath) return { canceled: false, error: "Missing file path." };

  let resolvedTool = toolPath;
  try {
    if (!resolvedTool) {
      resolvedTool = await ensureMinidumpStackwalk();
    }
  } catch (err) {
    return { canceled: false, error: err.message || "Failed to prepare minidump_stackwalk." };
  }

  const args = [];
  if (format === "json") {
    args.push("--json");
  }
  args.push(filePath);
  if (symbolPath) args.push(symbolPath);
  return new Promise((resolve) => {
    execFile(
      resolvedTool,
      args,
      { timeout: 60000, maxBuffer: 5 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          const base = stderr || err.message || "Analyze failed.";
          const hint = format === "json" ? " JSON output may not be supported by this tool." : "";
          resolve({ canceled: false, error: base + hint });
          return;
        }
        resolve({ canceled: false, output: stdout || stderr });
      }
    );
  });
});
