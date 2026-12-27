// NoMoreAnxiety - Admin iOS Home Screen Widget (Scriptable)
// Soft pink love-oriented theme!
// Setup on the ADMIN iPhone:
//   1. Install the free "Scriptable" app from the App Store.
//   2. Create a new script named "NMA Admin" and paste this file into it.
//   3. Update BASE_URL when hosted online.
//   4. Add a Small or Medium Scriptable widget to the Home Screen and pick "NMA Admin".

const BASE_URL = "https://nomoreanxiety.onrender.com";

function cleanBaseUrl(url) {
  return String(url || "").trim().replace(/\/+(admin|user)?\/?$/i, "");
}

const API_BASE = cleanBaseUrl(BASE_URL);

async function loadState() {
  const req = new Request(`${API_BASE}/api/state`);
  req.timeoutInterval = 30;
  const data = await req.loadJSON();
  if (!data || !data.alarm) {
    throw new Error("Unexpected response");
  }
  return data;
}

function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function softPinkGradient() {
  const g = new LinearGradient();
  g.colors = [new Color("#fff0f6"), new Color("#ffd4e5")];
  g.locations = [0, 1];
  return g;
}

function buildWidget(state, errorMsg) {
  const w = new ListWidget();
  w.url = `${API_BASE}/admin`;
  w.setPadding(14, 14, 14, 14);

  if (errorMsg) {
    w.backgroundGradient = softPinkGradient();
    const t = w.addText("💕 NMA Admin");
    t.font = Font.boldSystemFont(13);
    t.textColor = new Color("#4a2235");
    w.addSpacer(6);
    const e = w.addText(`Offline: ${errorMsg}`);
    e.font = Font.systemFont(11);
    e.textColor = new Color("#be185d");
    return w;
  }

  const alarmActive = Boolean(state.alarm && state.alarm.active);
  const items = state.items || [];
  const doneCount = items.filter((i) => i.completed).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
  const remaining = items.filter((i) => !i.completed);

  if (alarmActive) {
    w.backgroundColor = new Color("#be123c");
    const top = w.addStack();
    top.layoutHorizontally();
    const title = top.addText("🚨 RINGING");
    title.font = Font.heavySystemFont(14);
    title.textColor = Color.white();
    top.addSpacer();
    const time = top.addText(formatShortTime(state.alarm.triggeredAt));
    time.font = Font.mediumSystemFont(11);
    time.textColor = new Color("#fecdd3");

    w.addSpacer(6);
    const msg = w.addText(state.alarm.message || "Check in right now!");
    msg.font = Font.semiboldSystemFont(12);
    msg.textColor = new Color("#ffea00");
    msg.lineLimit = 2;

    w.addSpacer();
    const foot = w.addText(`${doneCount}/${items.length} done • Tap to manage`);
    foot.font = Font.systemFont(10);
    foot.textColor = Color.white();
    return w;
  }

  w.backgroundGradient = softPinkGradient();

  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const title = header.addText("💕 NMA Admin");
  title.font = Font.boldSystemFont(12);
  title.textColor = new Color("#be185d");
  header.addSpacer();

  const status = header.addText("QUIET");
  status.font = Font.boldSystemFont(10);
  status.textColor = new Color("#ec4899");

  w.addSpacer(7);

  const big = w.addText(`${doneCount}/${items.length} done (${pct}%)`);
  big.font = Font.boldSystemFont(15);
  big.textColor = new Color("#4a2235");

  w.addSpacer(5);

  if (items.length === 0) {
    const empty = w.addText("No items yet.");
    empty.font = Font.systemFont(11);
    empty.textColor = new Color("#8f6378");
  } else if (remaining.length === 0) {
    const doneTxt = w.addText("All done! 💗");
    doneTxt.font = Font.semiboldSystemFont(12);
    doneTxt.textColor = new Color("#db2777");
  } else {
    const maxLines = config.widgetFamily === "small" ? 2 : 3;
    for (const item of remaining.slice(0, maxLines)) {
      const row = w.addText(`♡ ${item.text}`);
      row.font = Font.mediumSystemFont(11);
      row.textColor = new Color("#4a2235");
      row.lineLimit = 1;
      w.addSpacer(2);
    }
    if (remaining.length > maxLines) {
      const more = w.addText(`+${remaining.length - maxLines} left`);
      more.font = Font.systemFont(10);
      more.textColor = new Color("#8f6378");
    }
  }

  w.addSpacer();
  const footText = state.alarm && state.alarm.stoppedAt
    ? `Off at ${formatShortTime(state.alarm.stoppedAt)} • Tap for alarm`
    : "Tap to open admin";
  const foot = w.addText(footText);
  foot.font = Font.mediumSystemFont(10);
  foot.textColor = new Color("#9f6d84");

  return w;
}

let widget;
try {
  const state = await loadState();
  widget = buildWidget(state, null);
} catch (err) {
  widget = buildWidget(null, String(err?.message || err));
}

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
