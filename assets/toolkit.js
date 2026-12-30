const toolkitSchema = "thehobokingdom-tool-record";
const toolkitSchemaVersion = 1;

const toolkitCopy = async (output, status) => {
  const text = output?.textContent.trim();
  if (!text) {
    status.textContent = "Create the record first.";
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = "Copied.";
  } catch {
    status.textContent = "The browser blocked clipboard access. Select and copy the text instead.";
  }
};

const toolkitFilename = (value, fallback) => {
  const cleaned = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || fallback;
};

const toolkitDownload = (filename, value) => {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const toolkitEnvelope = (tool, data) => ({
  schema: toolkitSchema,
  schemaVersion: toolkitSchemaVersion,
  tool,
  exportedAt: new Date().toISOString(),
  data,
});

const toolkitStorageLoad = (key) => {
  try {
    return JSON.parse(window.localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};

const toolkitStorageSave = (key, data, status) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
    window.thkStorageMarkUpdated?.(key);
    status.textContent = "Saved in this browser.";
  } catch {
    status.textContent = "Browser storage is unavailable. Export the record before leaving this page.";
  }
};

const toolkitFieldValues = (fields) => Object.fromEntries(fields.map((field) => [field.name, field.value]));

const toolkitApplyFields = (fields, values = {}) => {
  for (const field of fields) {
    if (Object.hasOwn(values, field.name) && ["string", "number"].includes(typeof values[field.name])) {
      field.value = values[field.name];
    }
  }
};

const toolkitValue = (value, fallback = "Not recorded.") => String(value || "").trim() || fallback;

const toolkitWireRecord = ({
  root,
  tool,
  storageKey,
  getData,
  setData,
  build,
  reset,
  filename,
  liveBuild = true,
}) => {
  const output = document.querySelector("[data-record-output]");
  const status = document.querySelector("[data-record-status]");
  const importInput = root.querySelector("[data-record-import]");

  const save = () => toolkitStorageSave(storageKey, getData(), status);

  root.addEventListener("input", (event) => {
    if (event.target === importInput) return;
    save();
    if (liveBuild) build();
  });
  root.addEventListener("change", (event) => {
    if (event.target === importInput) return;
    save();
    if (liveBuild) build();
  });
  root.addEventListener("submit", async (event) => {
    event.preventDefault();
    save();
    await build();
  });
  root.querySelector("[data-record-copy]").addEventListener("click", async () => {
    await build();
    await toolkitCopy(output, status);
  });
  root.querySelector("[data-record-export]").addEventListener("click", () => {
    const data = getData();
    toolkitDownload(`${toolkitFilename(filename(data), tool)}.json`, toolkitEnvelope(tool, data));
    status.textContent = "JSON backup downloaded.";
  });
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1_000_000) throw new Error("The selected JSON file is larger than this record format should require.");
      const record = JSON.parse(await file.text());
      if (record?.schema !== toolkitSchema || record?.schemaVersion !== toolkitSchemaVersion || record?.tool !== tool || !record?.data) {
        throw new Error("The selected file belongs to a different tool or schema version.");
      }
      await setData(record.data);
      toolkitStorageSave(storageKey, getData(), status);
      await build();
      status.textContent = "Backup restored and saved here.";
    } catch (error) {
      status.textContent = `Import failed: ${error.message}`;
    } finally {
      importInput.value = "";
    }
  });
  root.querySelector("[data-record-clear]").addEventListener("click", async () => {
    if (!window.confirm("Clear this saved record from the current browser? Export it first if it may be needed later.")) return;
    window.localStorage.removeItem(storageKey);
    window.thkStorageForget?.(storageKey);
    await reset();
    await build();
    output.textContent = "";
    status.textContent = "Saved record cleared.";
  });
};

const sessionRecord = document.querySelector("[data-session-record]");

if (sessionRecord) {
  const storageKey = "thk-shared-session-record-v1";
  const fields = [...sessionRecord.querySelectorAll("[data-session-field]")];
  const rowsHost = sessionRecord.querySelector("[data-session-players]");
  const playerTemplate = document.querySelector("[data-session-player-template]");
  const output = document.querySelector("[data-record-output]");
  const status = document.querySelector("[data-record-status]");

  const renumberPlayers = () => rowsHost.querySelectorAll("[data-session-player-row]").forEach((row, index) => {
    const number = index + 1;
    row.querySelectorAll("[data-session-player]").forEach((field) => field.setAttribute("aria-label", `Player ${number} ${field.dataset.sessionPlayer}`));
    row.querySelector("[data-row-remove]").setAttribute("aria-label", `Remove player ${number}`);
  });
  const addPlayer = (values = {}) => {
    const row = playerTemplate.content.firstElementChild.cloneNode(true);
    row.querySelectorAll("[data-session-player]").forEach((field) => { field.value = values[field.dataset.sessionPlayer] || ""; });
    row.querySelector("[data-row-remove]").addEventListener("click", () => {
      row.remove();
      if (!rowsHost.children.length) addPlayer();
      renumberPlayers();
      toolkitStorageSave(storageKey, getData(), status);
    });
    rowsHost.append(row);
    renumberPlayers();
  };
  const playerData = () => [...rowsHost.querySelectorAll("[data-session-player-row]")].map((row) => Object.fromEntries([...row.querySelectorAll("[data-session-player]")].map((field) => [field.dataset.sessionPlayer, field.value])));
  const getData = () => ({ fields: toolkitFieldValues(fields), players: playerData() });
  const setData = (data) => {
    toolkitApplyFields(fields, data.fields);
    rowsHost.replaceChildren();
    const players = Array.isArray(data.players) && data.players.length ? data.players : Array.from({ length: 6 }, () => ({}));
    players.forEach(addPlayer);
  };
  const build = () => {
    const values = toolkitFieldValues(fields);
    const players = playerData().filter((player) => Object.values(player).some((value) => value.trim()));
    const playerLines = players.length
      ? players.map((player) => `- ${toolkitValue(player.player, "Unnamed player")} — ${toolkitValue(player.role, "Role not recorded")} — responsibility: ${toolkitValue(player.responsibility)} — objective: ${toolkitValue(player.objective)}`)
      : ["- No players recorded."];
    output.textContent = [
      `${toolkitValue(values.game, "MULTIPLAYER").toUpperCase()} — ${toolkitValue(values.campaign, "Unlabelled campaign")}`,
      `Session ${toolkitValue(values.session, "?")} · ${toolkitValue(values.date)} · ${toolkitValue(values.status)}`,
      `Game version: ${toolkitValue(values.version)}`,
      `Host and connection: ${toolkitValue(values.connection)}`,
      `Mod profile: ${toolkitValue(values.manifest)}`,
      `Save or backup: ${toolkitValue(values.backup)}`,
      "",
      "PLAYERS AND RESPONSIBILITIES",
      ...playerLines,
      "",
      `STARTING STATE\n${toolkitValue(values.start)}`,
      `SESSION GOALS\n${toolkitValue(values.goals)}`,
      `PROGRESS AND CHECKPOINTS\n${toolkitValue(values.progress)}`,
      `DECISIONS AND AGREEMENTS\n${toolkitValue(values.decisions)}`,
      `PROBLEMS, CRASHES, AND FIXES\n${toolkitValue(values.issues)}`,
      `NEXT SESSION\n${toolkitValue(values.next)}`,
      `FILES AND HANDOUTS\n${toolkitValue(values.files)}`,
      `OTHER NOTES\n${toolkitValue(values.notes)}`,
    ].join("\n\n");
  };

  sessionRecord.querySelector("[data-session-add-player]").addEventListener("click", () => {
    addPlayer();
    toolkitStorageSave(storageKey, getData(), status);
  });
  const saved = toolkitStorageLoad(storageKey);
  setData(saved || { fields: {}, players: Array.from({ length: 6 }, () => ({})) });
  toolkitWireRecord({
    root: sessionRecord,
    tool: "shared-multiplayer-session",
    storageKey,
    getData,
    setData,
    build,
    reset: () => { sessionRecord.reset(); setData({ fields: toolkitFieldValues(fields), players: Array.from({ length: 6 }, () => ({})) }); },
    filename: (data) => `${data.fields.game || "multiplayer"}-${data.fields.campaign || "session"}-session-${data.fields.session || "1"}`,
  });
  build();
  if (saved) status.textContent = "The saved session was restored from this browser.";
}

const modManifest = document.querySelector("[data-mod-manifest]");

if (modManifest) {
  const storageKey = "thk-mod-manifest-v1";
  const fields = [...modManifest.querySelectorAll("[data-manifest-field]")];
  const rowsHost = modManifest.querySelector("[data-manifest-rows]");
  const template = document.querySelector("[data-manifest-row-template]");
  const output = document.querySelector("[data-record-output]");
  const status = document.querySelector("[data-record-status]");

  const renumber = () => rowsHost.querySelectorAll("[data-manifest-row]").forEach((row, index) => {
    const number = index + 1;
    row.querySelector("[data-row-number]").textContent = number;
    row.querySelectorAll("[data-manifest-col]").forEach((field) => field.setAttribute("aria-label", `Mod ${number} ${field.dataset.manifestCol}`));
    row.querySelector("[data-row-remove]").setAttribute("aria-label", `Remove mod ${number}`);
  });
  const addRow = (values = {}) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.querySelectorAll("[data-manifest-col]").forEach((field) => {
      const key = field.dataset.manifestCol;
      if (Object.hasOwn(values, key)) field.value = values[key];
    });
    row.querySelector("[data-row-remove]").addEventListener("click", () => {
      row.remove();
      if (!rowsHost.children.length) addRow();
      renumber();
      toolkitStorageSave(storageKey, getData(), status);
    });
    rowsHost.append(row);
    renumber();
  };
  const modData = () => [...rowsHost.querySelectorAll("[data-manifest-row]")].map((row) => Object.fromEntries([...row.querySelectorAll("[data-manifest-col]")].map((field) => [field.dataset.manifestCol, field.value])));
  const getData = () => ({ fields: toolkitFieldValues(fields), mods: modData() });
  const setData = (data) => {
    toolkitApplyFields(fields, data.fields);
    rowsHost.replaceChildren();
    const mods = Array.isArray(data.mods) && data.mods.length ? data.mods : Array.from({ length: 6 }, () => ({}));
    mods.forEach(addRow);
  };
  const digest = async (data) => {
    if (!window.crypto?.subtle) return "Unavailable in this browser";
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    const hash = await window.crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const build = async () => {
    const data = getData();
    const values = data.fields;
    const mods = data.mods.filter((mod) => mod.name.trim());
    const states = mods.reduce((counts, mod) => ({ ...counts, [mod.test]: (counts[mod.test] || 0) + 1 }), {});
    const fingerprint = await digest({ fields: values, mods });
    output.textContent = [
      `MOD MANIFEST — ${toolkitValue(values.name, "Unnamed profile")}`,
      `Game: ${toolkitValue(values.game)} ${toolkitValue(values.gameVersion, "")}`.trim(),
      `Profile version: ${toolkitValue(values.profileVersion)}`,
      `Loader or platform: ${toolkitValue(values.loader)}`,
      `Status: ${toolkitValue(values.status)}; frozen: ${toolkitValue(values.freezeDate)}`,
      `Host: ${toolkitValue(values.host)}; reference: ${toolkitValue(values.reference)}`,
      `Manifest SHA-256: ${fingerprint}`,
      "",
      "MODS IN LOAD ORDER",
      ...(mods.length ? mods.map((mod, index) => `${index + 1}. ${mod.name} — ${toolkitValue(mod.version)} — ${toolkitValue(mod.file)}\n   Side: ${mod.side}; test: ${mod.test}; dependencies/interactions: ${toolkitValue(mod.dependencies)}; notes: ${toolkitValue(mod.notes)}`) : ["No mods recorded."]),
      "",
      `TEST STATES\n${Object.keys(states).length ? Object.entries(states).map(([state, count]) => `${state}: ${count}`).join("; ") : "No mod rows recorded."}`,
      `KNOWN WORKING COMBINATIONS\n${toolkitValue(values.working)}`,
      `KNOWN ISSUES AND SUSPECTED CONFLICTS\n${toolkitValue(values.issues)}`,
      `RECOVERY BASELINE\n${toolkitValue(values.recovery)}`,
      `UPDATE PROCEDURE\n${toolkitValue(values.updates)}`,
      "",
      "Compatibility only applies to the versions and tests recorded above.",
    ].join("\n\n");
  };

  modManifest.querySelector("[data-manifest-add]").addEventListener("click", () => {
    addRow();
    toolkitStorageSave(storageKey, getData(), status);
  });
  const saved = toolkitStorageLoad(storageKey);
  setData(saved || { fields: {}, mods: Array.from({ length: 6 }, () => ({})) });
  toolkitWireRecord({
    root: modManifest,
    tool: "mod-manifest",
    storageKey,
    getData,
    setData,
    build,
    reset: () => { modManifest.reset(); setData({ fields: toolkitFieldValues(fields), mods: Array.from({ length: 6 }, () => ({})) }); },
    filename: (data) => `${data.fields.name || "mod-profile"}-${data.fields.profileVersion || "manifest"}`,
    liveBuild: false,
  });
  build();
  if (saved) status.textContent = "The saved manifest was restored from this browser.";
}

