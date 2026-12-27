const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";

const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "state.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

const DEFAULT_STATE = {
  alarm: {
    active: false,
    message: "Check in right now!",
    triggeredAt: null,
    stoppedAt: null,
  },
  adminPin: "", // Empty = no PIN required until configured in Admin
  items: [
    {
      id: "sample-1",
      text: "Take a slow deep breath",
      note: "4 seconds in, 4 seconds out",
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    },
    {
      id: "sample-2",
      text: "Drink a glass of water",
      note: "",
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    },
    {
      id: "sample-3",
      text: "Confirm you're okay on the app",
      note: "",
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    },
  ],
  updatedAt: new Date().toISOString(),
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadState() {
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_STATE, null, 2), "utf8");
    return structuredClone(DEFAULT_STATE);
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      alarm: { ...DEFAULT_STATE.alarm, ...(parsed.alarm || {}) },
      adminPin: typeof parsed.adminPin === "string" ? parsed.adminPin : "",
      items: Array.isArray(parsed.items) ? parsed.items : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch (err) {
    console.error("Failed to read state.json, starting with default state:", err.message);
    return structuredClone(DEFAULT_STATE);
  }
}

let state = loadState();
const sseClients = new Set();

function publicState() {
  return {
    alarm: state.alarm,
    hasAdminPin: state.adminPin.length > 0,
    items: state.items,
    updatedAt: state.updatedAt,
  };
}

function saveAndBroadcast() {
  state.updatedAt = new Date().toISOString();
  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf8");

  const payload = `event: state\ndata: ${JSON.stringify(publicState())}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Keep SSE connections alive on mobile Safari / Wi-Fi
setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(": ping\n\n");
    } catch {
      sseClients.delete(res);
    }
  }
}, 20000);

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function isAdminAuthorized(req, body) {
  if (!state.adminPin) return true;
  const headerPin = req.headers["x-admin-pin"];
  const provided = typeof headerPin === "string" ? headerPin : String(body?.pin || "");
  return provided === state.adminPin;
}

function serveStaticFile(res, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=60",
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;
  const method = req.method || "GET";

  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,X-Admin-Pin",
    });
    res.end();
    return;
  }

  try {
    // --- Real-time SSE stream ---
    if (method === "GET" && pathname === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });
      res.write(`event: state\ndata: ${JSON.stringify(publicState())}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    // --- State endpoint (also used by the Scriptable iOS widget) ---
    if (method === "GET" && pathname === "/api/state") {
      sendJson(res, 200, publicState());
      return;
    }

    // --- Verify admin PIN ---
    if (method === "POST" && pathname === "/api/admin/verify") {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: isAdminAuthorized(req, body) });
      return;
    }

    // --- Update / clear admin PIN ---
    if (method === "POST" && pathname === "/api/admin/pin") {
      const body = await readJsonBody(req);
      if (!isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }
      const newPin = String(body.newPin || "").trim().slice(0, 12);
      state.adminPin = newPin;
      saveAndBroadcast();
      sendJson(res, 200, { ok: true, hasAdminPin: newPin.length > 0 });
      return;
    }

    // --- Trigger loud alarm (Admin) ---
    if (method === "POST" && pathname === "/api/alarm/trigger") {
      const body = await readJsonBody(req);
      if (!isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }
      const message = String(body.message || state.alarm.message || "Check in right now!")
        .trim()
        .slice(0, 160);
      state.alarm = {
        active: true,
        message: message || "Check in right now!",
        triggeredAt: new Date().toISOString(),
        stoppedAt: state.alarm.stoppedAt,
      };
      saveAndBroadcast();
      sendJson(res, 200, publicState());
      return;
    }

    // --- Stop alarm (User or Admin) ---
    if (method === "POST" && pathname === "/api/alarm/stop") {
      state.alarm.active = false;
      state.alarm.stoppedAt = new Date().toISOString();
      saveAndBroadcast();
      sendJson(res, 200, publicState());
      return;
    }

    // --- Add checklist item (Admin) ---
    if (method === "POST" && pathname === "/api/items") {
      const body = await readJsonBody(req);
      if (!isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }
      const text = String(body.text || "").trim().slice(0, 180);
      const note = String(body.note || "").trim().slice(0, 300);
      if (!text) {
        sendJson(res, 400, { error: "Checklist item text is required" });
        return;
      }
      const item = {
        id: crypto.randomUUID(),
        text,
        note,
        completed: false,
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      state.items.push(item);
      saveAndBroadcast();
      sendJson(res, 201, { item, state: publicState() });
      return;
    }

    // --- Reset all checkmarks (Admin) ---
    if (method === "POST" && pathname === "/api/items/reset") {
      const body = await readJsonBody(req);
      if (!isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }
      state.items = state.items.map((item) => ({
        ...item,
        completed: false,
        completedAt: null,
      }));
      saveAndBroadcast();
      sendJson(res, 200, publicState());
      return;
    }

    // --- Reorder checklist item (Admin) ---
    if (method === "POST" && pathname === "/api/items/reorder") {
      const body = await readJsonBody(req);
      if (!isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }
      const id = String(body.id || "");
      const direction = body.direction === "up" ? -1 : 1;
      const idx = state.items.findIndex((i) => i.id === id);
      const targetIdx = idx + direction;
      if (idx !== -1 && targetIdx >= 0 && targetIdx < state.items.length) {
        const [moved] = state.items.splice(idx, 1);
        state.items.splice(targetIdx, 0, moved);
        saveAndBroadcast();
      }
      sendJson(res, 200, publicState());
      return;
    }

    // --- Update item (User can toggle completed; Admin can edit text/note too) ---
    const itemMatch = pathname.match(/^\/api\/items\/([^/]+)$/);
    if (itemMatch && method === "PATCH") {
      const id = decodeURIComponent(itemMatch[1]);
      const body = await readJsonBody(req);
      const item = state.items.find((i) => i.id === id);
      if (!item) {
        sendJson(res, 404, { error: "Item not found" });
        return;
      }

      const editingContent = typeof body.text === "string" || typeof body.note === "string";
      if (editingContent && !isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }

      if (typeof body.text === "string") {
        const trimmed = body.text.trim().slice(0, 180);
        if (!trimmed) {
          sendJson(res, 400, { error: "Checklist item text cannot be empty" });
          return;
        }
        item.text = trimmed;
      }
      if (typeof body.note === "string") {
        item.note = body.note.trim().slice(0, 300);
      }
      if (typeof body.completed === "boolean") {
        item.completed = body.completed;
        item.completedAt = body.completed ? new Date().toISOString() : null;
      }

      saveAndBroadcast();
      sendJson(res, 200, { item, state: publicState() });
      return;
    }

    // --- Delete item (Admin) ---
    if (itemMatch && method === "DELETE") {
      const id = decodeURIComponent(itemMatch[1]);
      const body = await readJsonBody(req);
      if (!isAdminAuthorized(req, body)) {
        sendJson(res, 403, { error: "Incorrect admin PIN" });
        return;
      }
      const prevLen = state.items.length;
      state.items = state.items.filter((i) => i.id !== id);
      if (state.items.length === prevLen) {
        sendJson(res, 404, { error: "Item not found" });
        return;
      }
      saveAndBroadcast();
      sendJson(res, 200, publicState());
      return;
    }

    // --- Clean page routes ---
    if (method === "GET" && pathname === "/") {
      serveStaticFile(res, "index.html");
      return;
    }
    if (method === "GET" && pathname === "/admin") {
      serveStaticFile(res, "admin.html");
      return;
    }
    if (method === "GET" && pathname === "/user") {
      serveStaticFile(res, "user.html");
      return;
    }

    // --- Static assets ---
    if (method === "GET") {
      serveStaticFile(res, pathname.slice(1));
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 400, { error: err.message || "Bad request" });
  }
});

function getLocalIPv4() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

server.listen(PORT, HOST, () => {
  console.log(`\n  NoMoreAnxiety server running!`);
  console.log(`  Local PC:   http://localhost:${PORT}`);
  for (const ip of getLocalIPv4()) {
    console.log(`  iPhone URL: http://${ip}:${PORT}`);
  }
  console.log(`  Admin page: /admin`);
  console.log(`  User page:  /user\n`);
});
