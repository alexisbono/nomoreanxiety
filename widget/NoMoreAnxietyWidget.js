// NoMoreAnxiety - User iOS Home Screen Widget (Scriptable)
// Soft pink love-oriented theme!
// Setup:
//   1. Install the free "Scriptable" app on your iPhone from the App Store.
//   2. Create a new script named "NoMoreAnxiety" and paste this file into it.
//   3. Update BASE_URL when hosted online.
//   4. Add a Small or Medium Scriptable widget to your Home Screen and select it.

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

function softPinkGradient() {
  const g = new LinearGradient();
  g.colors = [new Color("#fff5f8"), new Color("#ffdbe8")];
  g.locations = [0, 1];
  return g;
}

function buildWidget(state, errorMsg) {
  const w = new ListWidget();
  w.url = `${API_BASE}/user`;
  w.setPadding(14, 14, 14, 14);

  if (errorMsg) {
    w.backgroundGradient = softPinkGradient();
    const t = w.addText("💗 NoMoreAnxiety");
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
  const remaining = items.filter((i) => !i.completed);

  if (alarmActive) {
    w.backgroundColor = new Color("#e11d48");
    const alertTitle = w.addText("🚨 ALARM ACTIVE");
    alertTitle.font = Font.heavySystemFont(14);
    alertTitle.textColor = Color.white();
    w.addSpacer(6);
    const msg = w.addText(state.alarm.message || "Check in right now!");
    msg.font = Font.semiboldSystemFont(13);
    msg.textColor = new Color("#ffea00");
    w.addSpacer();
    const tap = w.addText("Tap to turn off →");
    tap.font = Font.boldSystemFont(11);
    tap.textColor = Color.white();
    return w;
  }

  w.backgroundGradient = softPinkGradient();

  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const title = header.addText("💗 NoMoreAnxiety");
  title.font = Font.boldSystemFont(12);
  title.textColor = new Color("#be185d");
  header.addSpacer();

  const badge = header.addText(`${doneCount}/${items.length}`);
  badge.font = Font.boldSystemFont(12);
  badge.textColor = new Color("#4a2235");

  w.addSpacer(8);

  if (items.length === 0) {
    const empty = w.addText("No items yet 💕");
    empty.font = Font.systemFont(12);
    empty.textColor = new Color("#8f6378");
  } else if (remaining.length === 0) {
    const allDone = w.addText("All done, love! 💗");
    allDone.font = Font.boldSystemFont(14);
    allDone.textColor = new Color("#db2777");
  } else {
    const maxLines = config.widgetFamily === "small" ? 3 : 4;
    for (const item of remaining.slice(0, maxLines)) {
      const row = w.addText(`♡ ${item.text}`);
      row.font = Font.semiboldSystemFont(12);
      row.textColor = new Color("#4a2235");
      row.lineLimit = 1;
      w.addSpacer(3);
    }
    if (remaining.length > maxLines) {
      const more = w.addText(`+${remaining.length - maxLines} more`);
      more.font = Font.systemFont(10);
      more.textColor = new Color("#8f6378");
    }
  }

  w.addSpacer();
  const foot = w.addText("Tap to open checklist");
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
