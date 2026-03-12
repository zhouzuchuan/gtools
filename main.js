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
    text = isGzipPath(filePath)
      ? await gzipReadText(filePath, encoding)
      : await readTextFile(filePath, encoding);
  } catch (err) {
    return { canceled: false, error: "Failed to read or decode content." };
  }

  const recent = await touchRecent(filePath);
  return { canceled: false, path: filePath, text, recent };
});

ipcMain.handle("gzip:openPath", async (_event, payload) => {
  const { filePath, encoding } = payload || {};
  if (!filePath) return { canceled: false, error: "Missing file path." };

  let text;
  try {
    text = isGzipPath(filePath)
      ? await gzipReadText(filePath, encoding || "utf8")
      : await readTextFile(filePath, encoding || "utf8");
  } catch {
    return { canceled: false, error: "Failed to read or decode content." };
  }

  const recent = await touchRecent(filePath);
  return { canceled: false, path: filePath, text, recent };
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
