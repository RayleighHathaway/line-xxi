const defaultAvatar =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="#e7eef7"/>
        <stop offset="1" stop-color="#9fb0c5"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="60" fill="url(#g)"/>
    <circle cx="60" cy="45" r="22" fill="#fff"/>
    <path d="M22 105c7-26 24-39 38-39s31 13 38 39" fill="#fff"/>
  </svg>`);

const stateKey = "private-line-like-chat";
const elements = {
  avatarButton: document.querySelector("#avatarButton"),
  avatarFile: document.querySelector("#avatarFile"),
  avatarImage: document.querySelector("#avatarImage"),
  dateLabel: document.querySelector("#dateLabel"),
  friendName: document.querySelector("#friendName"),
  messageList: document.querySelector("#messageList"),
  messageText: document.querySelector("#messageText"),
  chatScroll: document.querySelector("#chatScroll"),
  speakerMenu: document.querySelector("#speakerMenu"),
  menuButton: document.querySelector("#menuButton"),
  mobileKeyboard: document.querySelector("#mobileKeyboard"),
  displaySettings: document.querySelector("#displaySettings"),
  closeDisplaySettings: document.querySelector("#closeDisplaySettings"),
  bubbleFontSize: document.querySelector("#bubbleFontSize"),
  bubbleFontSizeValue: document.querySelector("#bubbleFontSizeValue"),
  avatarSize: document.querySelector("#avatarSize"),
  avatarSizeValue: document.querySelector("#avatarSizeValue"),
  meBubbleColor: document.querySelector("#meBubbleColor"),
  friendBubbleColor: document.querySelector("#friendBubbleColor"),
};

const defaultState = {
  friendName: "相手の名前",
  dateLabel: "5月9日(土)",
  avatar: defaultAvatar,
  composerMode: "me",
  deleteMode: false,
  display: {
    bubbleFontSize: 12,
    avatarSize: 24,
    meBubbleColor: "#6fe67a",
    friendBubbleColor: "#ffffff",
  },
  messages: [
    { id: crypto.randomUUID(), kind: "date", text: "5月9日(土)" },
    { id: crypto.randomUUID(), speaker: "friend", text: "こんにちは", time: "10:50" },
    { id: crypto.randomUUID(), speaker: "me", text: "ここは自分で書き換えられます", time: "10:51" },
    { id: crypto.randomUUID(), speaker: "friend", text: "下の入力欄から自分・相手を選んで追加できます", time: "10:52" },
    { id: crypto.randomUUID(), speaker: "call", text: "不在着信", time: "10:53" },
  ],
};

let state = loadState();
let kanaTap = { button: null, index: 0, start: 0, end: 0, timer: 0 };
const mobileKeyboardQuery = window.matchMedia("(pointer: coarse) and (max-width: 700px)");

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(stateKey));
    const loaded = saved ? { ...defaultState, ...saved } : structuredClone(defaultState);
    loaded.composerMode = loaded.composerMode || "me";
    loaded.deleteMode = loaded.deleteMode || false;
    loaded.display = { ...defaultState.display, ...(loaded.display || {}) };
    loaded.messages = loaded.messages.map((message, index) => {
      const kind = message.kind || (message.speaker ? "message" : "date");
      if (kind === "date") {
        return { ...message, kind };
      }
      return {
        ...message,
        kind,
        time: message.time || defaultState.messages[index]?.time || currentTimeLabel(),
      };
    });
    return loaded;
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(stateKey, JSON.stringify(state));
}

function applyDisplaySettings() {
  const { bubbleFontSize, avatarSize, meBubbleColor, friendBubbleColor } = state.display;
  document.documentElement.style.setProperty("--bubble-font-size", `${bubbleFontSize}px`);
  document.documentElement.style.setProperty("--avatar-size", `${avatarSize}px`);
  document.documentElement.style.setProperty("--me-bubble", meBubbleColor);
  document.documentElement.style.setProperty("--friend-bubble", friendBubbleColor);

  elements.bubbleFontSize.value = bubbleFontSize;
  elements.bubbleFontSizeValue.textContent = `${bubbleFontSize}px`;
  elements.avatarSize.value = avatarSize;
  elements.avatarSizeValue.textContent = `${avatarSize}px`;
  elements.meBubbleColor.value = meBubbleColor;
  elements.friendBubbleColor.value = friendBubbleColor;

  requestAnimationFrame(() => {
    document.querySelectorAll(".message").forEach((item) => {
      const bubble = item.querySelector(".bubble");
      if (bubble) fitBubble(bubble, item.classList.contains("me") ? "me" : "friend");
    });
  });
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function fitTextarea(textarea) {
  textarea.style.height = "auto";
  textarea.style.height = `${textarea.scrollHeight}px`;
}

function isMobileKeyboardMode() {
  return mobileKeyboardQuery.matches;
}

function showMobileKeyboard() {
  if (!isMobileKeyboardMode()) return;
  elements.mobileKeyboard?.removeAttribute("hidden");
  elements.messageText.readOnly = true;
}

function hideMobileKeyboard() {
  elements.mobileKeyboard?.setAttribute("hidden", "");
  elements.messageText.readOnly = false;
  kanaTap.button = null;
}

function replaceComposerText(start, end, text) {
  const current = elements.messageText.value;
  elements.messageText.value = `${current.slice(0, start)}${text}${current.slice(end)}`;
  const cursor = start + text.length;
  elements.messageText.setSelectionRange(cursor, cursor);
  fitTextarea(elements.messageText);
}

function insertComposerText(text) {
  const start = elements.messageText.selectionStart ?? elements.messageText.value.length;
  const end = elements.messageText.selectionEnd ?? elements.messageText.value.length;
  replaceComposerText(start, end, text);
  kanaTap = { button: null, index: 0, start: 0, end: 0, timer: 0 };
}

function insertKana(button) {
  const letters = [...button.dataset.kana];
  const now = Date.now();
  const canCycle = kanaTap.button === button && now - kanaTap.timer < 900;
  if (canCycle) {
    kanaTap.index = (kanaTap.index + 1) % letters.length;
    replaceComposerText(kanaTap.start, kanaTap.end, letters[kanaTap.index]);
    kanaTap.end = kanaTap.start + letters[kanaTap.index].length;
  } else {
    const start = elements.messageText.selectionStart ?? elements.messageText.value.length;
    const end = elements.messageText.selectionEnd ?? elements.messageText.value.length;
    kanaTap = { button, index: 0, start, end: start + letters[0].length, timer: now };
    replaceComposerText(start, end, letters[0]);
  }
  kanaTap.timer = now;
}

function fitDateLabel(input) {
  const previousWidth = input.style.width;
  input.style.width = "auto";
  const measuredWidth = Math.max(input.scrollWidth, input.value.length * 10);
  input.style.width = `${Math.max(30, measuredWidth + 12)}px`;
  if (!input.value && previousWidth) input.style.width = previousWidth;
}

function dateLabelText(label) {
  if (label && label.trim()) return label.trim();
  const now = new Date();
  const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
  return `${now.getMonth() + 1}/${now.getDate()}(${weekdays[now.getDay()]})`;
}

function currentTimeLabel() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function fitBubble(textarea, speaker) {
  const chatWidth = elements.chatScroll.clientWidth || window.innerWidth || 390;
  const maxWidth = speaker === "me" ? chatWidth - 92 : chatWidth - 112;
  const fontSize = parseFloat(getComputedStyle(textarea).fontSize) || 21;
  const longestLine = textarea.value
    .split("\n")
    .reduce((longest, line) => Math.max(longest, [...line].length), 1);
  const lineLimit = 14;
  const widthChars = Math.min(longestLine, lineLimit);
  const extraWidth = speaker === "me" ? 22 : 28;
  const targetWidth = Math.min(maxWidth, Math.max(40, widthChars * fontSize + extraWidth));

  textarea.style.width = `${Math.ceil(targetWidth)}px`;
  fitTextarea(textarea);
}

function messageTemplate(message, index, messages) {
  if (message.kind === "date") {
    const dateRow = document.createElement("div");
    dateRow.className = "date-row message-date-row";
    const dateInput = document.createElement("input");
    dateInput.className = "message-date";
    dateInput.value = message.text;
    dateInput.setAttribute("aria-label", "日付ラベル");
    dateInput.addEventListener("input", () => {
      message.text = dateInput.value;
      fitDateLabel(dateInput);
      saveState();
    });
    if (state.deleteMode) {
      dateInput.classList.add("deletable-item");
      dateInput.addEventListener("click", () => removeMessage(message.id));
    }
    fitDateLabel(dateInput);
    dateRow.append(dateInput);
    return dateRow;
  }

  const item = document.createElement("article");
  item.className = `message ${message.speaker}`;
  item.dataset.id = message.id;
  const previous = messages[index - 1];
  if (message.speaker === "friend" && previous?.speaker === "friend") {
    item.classList.add("continued");
  }
  if (state.deleteMode) item.classList.add("deletable-item");

  if (message.speaker === "friend" || message.speaker === "call") {
    const avatar = document.createElement("button");
    avatar.type = "button";
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-label", "相手のアイコンを変更");
    avatar.addEventListener("click", () => elements.avatarFile.click());
    const image = document.createElement("img");
    image.src = state.avatar;
    image.alt = "";
    avatar.append(image);
    item.append(avatar);
  }

  const wrap = document.createElement("div");
  wrap.className = "bubble-wrap";
  const shell = document.createElement("div");
  shell.className = "bubble-shell";

  const time = document.createElement("input");
  time.className = "message-time";
  time.value = message.time || currentTimeLabel();
  time.setAttribute("aria-label", "発信時刻");
  time.addEventListener("input", () => {
    message.time = time.value;
    saveState();
  });
  const meta = document.createElement("div");
  meta.className = "message-meta";
  if (message.speaker === "me") {
    const read = document.createElement("span");
    read.className = "read-label";
    read.textContent = "既読";
    meta.append(read);
  }
  meta.append(time);

  if (message.speaker === "call") {
    const card = document.createElement("div");
    card.className = "call-card";
    card.innerHTML = `
      <div class="call-card-main">
        <span class="call-card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M20.5 15.9v2.6a1.8 1.8 0 0 1-2 1.8 17.2 17.2 0 0 1-7.5-2.7 16.8 16.8 0 0 1-5.2-5.2 17.2 17.2 0 0 1-2.7-7.5 1.8 1.8 0 0 1 1.8-2h2.6a1.8 1.8 0 0 1 1.8 1.5c.2 1 .4 2 .8 3a1.8 1.8 0 0 1-.4 1.9l-1.1 1.1a13.7 13.7 0 0 0 5 5l1.1-1.1a1.8 1.8 0 0 1 1.9-.4c.9.3 1.9.6 3 .8a1.8 1.8 0 0 1 1.5 1.8Z"/></svg>
        </span>
      </div>
      <div class="call-card-divider"></div>
      <div class="call-card-footer">
        <span class="call-card-music" aria-hidden="true">♪</span>
        <span>着信音・呼出音</span>
        <span class="call-card-chevron" aria-hidden="true">›</span>
      </div>
    `;
    const title = document.createElement("input");
    title.className = "call-card-title";
    title.value = message.text;
    title.setAttribute("aria-label", "電話カードの文字");
    if (state.deleteMode) {
      title.readOnly = true;
      title.addEventListener("click", (event) => {
        event.preventDefault();
        removeMessage(message.id);
      });
    }
    title.addEventListener("input", () => {
      message.text = title.value;
      saveState();
    });
    card.querySelector(".call-card-main").append(title);
    shell.append(card);
  } else {
    const bubble = document.createElement("textarea");
    bubble.className = "bubble";
    bubble.rows = 1;
    bubble.value = message.text;
    bubble.setAttribute("aria-label", message.speaker === "me" ? "自分のトーク" : "相手のトーク");
    if (state.deleteMode) {
      bubble.readOnly = true;
      bubble.addEventListener("click", (event) => {
        event.preventDefault();
        removeMessage(message.id);
      });
    }
    bubble.addEventListener("input", () => {
      message.text = bubble.value;
      fitBubble(bubble, message.speaker);
      saveState();
    });
    shell.append(bubble);
    requestAnimationFrame(() => fitBubble(bubble, message.speaker));
  }
  if (message.speaker === "me") {
    wrap.append(meta, shell);
  } else {
    wrap.append(shell, meta);
  }
  if (state.deleteMode) {
    item.addEventListener("click", (event) => {
      if (event.target.closest(".message-avatar")) return;
      removeMessage(message.id);
    });
  }
  item.append(wrap);

  return item;
}

function render() {
  elements.friendName.value = state.friendName;
  elements.dateLabel.value = state.dateLabel;
  fitDateLabel(elements.dateLabel);
  if (elements.avatarImage) elements.avatarImage.src = state.avatar;
  elements.messageList.replaceChildren(...state.messages.map(messageTemplate));
}

function addMessage() {
  const text = elements.messageText.value.trim();
  if (!text && state.composerMode !== "call") return;

  state.messages.push({
    id: crypto.randomUUID(),
    kind: "message",
    speaker: state.composerMode || "me",
    text: state.composerMode === "call" ? text || "不在着信" : text,
    time: currentTimeLabel(),
  });
  elements.messageText.value = "";
  fitTextarea(elements.messageText);
  render();
  saveState();
  requestAnimationFrame(() => {
    elements.chatScroll.scrollTop = elements.chatScroll.scrollHeight;
  });
}

function removeMessage(id) {
  state.messages = state.messages.filter((message) => message.id !== id);
  state.deleteMode = false;
  saveState();
  render();
}

elements.friendName.addEventListener("input", () => {
  state.friendName = elements.friendName.value;
  saveState();
});

elements.dateLabel.addEventListener("input", () => {
  state.dateLabel = elements.dateLabel.value;
  fitDateLabel(elements.dateLabel);
  saveState();
});

elements.avatarButton?.addEventListener("click", () => elements.avatarFile.click());
elements.avatarFile.addEventListener("change", () => {
  const [file] = elements.avatarFile.files;
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    state.avatar = reader.result;
    render();
    saveState();
  });
  reader.readAsDataURL(file);
});

elements.messageText.addEventListener("input", () => fitTextarea(elements.messageText));
elements.messageText.addEventListener("pointerdown", (event) => {
  if (!isMobileKeyboardMode()) return;
  event.preventDefault();
  showMobileKeyboard();
});
elements.messageText.addEventListener("focus", () => {
  if (isMobileKeyboardMode()) showMobileKeyboard();
});
elements.messageText.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    addMessage();
  }
});

elements.mobileKeyboard?.addEventListener("pointerdown", (event) => {
  event.preventDefault();
});

elements.mobileKeyboard?.addEventListener("click", (event) => {
  const kanaButton = event.target.closest("button[data-kana]");
  if (kanaButton) {
    insertKana(kanaButton);
    return;
  }

  const action = event.target.closest("button[data-key-action]")?.dataset.keyAction;
  if (!action) return;

  if (action === "space") {
    insertComposerText(" ");
  }
  if (action === "delete") {
    const start = elements.messageText.selectionStart ?? elements.messageText.value.length;
    const end = elements.messageText.selectionEnd ?? elements.messageText.value.length;
    if (start !== end) {
      replaceComposerText(start, end, "");
    } else if (start > 0) {
      replaceComposerText(start - 1, start, "");
    }
  }
  if (action === "send") {
    addMessage();
  }
  if (action === "close") {
    hideMobileKeyboard();
  }
});

mobileKeyboardQuery.addEventListener("change", () => {
  if (!isMobileKeyboardMode()) hideMobileKeyboard();
});

function closeSpeakerMenu() {
  elements.speakerMenu?.setAttribute("hidden", "");
}

function closeDisplaySettings() {
  elements.displaySettings?.setAttribute("hidden", "");
}

function setDisplayNumber(key, rawValue) {
  const limits = {
    bubbleFontSize: { min: 10, max: 18 },
    avatarSize: { min: 16, max: 42 },
  };
  const limit = limits[key];
  if (!limit) return;
  state.display[key] = clampNumber(rawValue, limit.min, limit.max, defaultState.display[key]);
  applyDisplaySettings();
  saveState();
}

elements.menuButton?.addEventListener("click", (event) => {
  event.stopPropagation();
  elements.speakerMenu?.toggleAttribute("hidden");
});

elements.speakerMenu?.addEventListener("click", (event) => {
  event.stopPropagation();
  const button = event.target.closest("button[data-speaker]");
  if (!button) return;
  if (button.dataset.speaker === "date") {
    state.messages.push({
      id: crypto.randomUUID(),
      kind: "date",
      text: dateLabelText(elements.messageText.value || state.dateLabel),
    });
    elements.messageText.value = "";
    fitTextarea(elements.messageText);
    render();
    saveState();
    requestAnimationFrame(() => {
      elements.chatScroll.scrollTop = elements.chatScroll.scrollHeight;
    });
    closeSpeakerMenu();
    return;
  }
  if (button.dataset.speaker === "delete") {
    state.deleteMode = !state.deleteMode;
    saveState();
    render();
    closeSpeakerMenu();
    return;
  }
  if (button.dataset.speaker === "settings") {
    elements.displaySettings?.toggleAttribute("hidden");
    applyDisplaySettings();
    closeSpeakerMenu();
    return;
  }
  state.composerMode = button.dataset.speaker;
  saveState();
  closeSpeakerMenu();
});

document.addEventListener("click", (event) => {
  if (elements.speakerMenu && !elements.speakerMenu.hasAttribute("hidden")) {
    if (!elements.speakerMenu.contains(event.target) && !elements.menuButton?.contains(event.target)) {
      closeSpeakerMenu();
    }
  }

  if (elements.displaySettings && !elements.displaySettings.hasAttribute("hidden")) {
    const insideSettings = elements.displaySettings.contains(event.target);
    const menuClick = elements.menuButton?.contains(event.target);
    if (!insideSettings && !menuClick) closeDisplaySettings();
  }
});

elements.closeDisplaySettings?.addEventListener("click", closeDisplaySettings);

elements.displaySettings?.addEventListener("click", (event) => {
  if (event.target === elements.displaySettings) {
    closeDisplaySettings();
    return;
  }

  const button = event.target.closest("button[data-adjust-target]");
  if (!button) return;
  const key = button.dataset.adjustTarget;
  const step = Number(button.dataset.adjustStep);
  const input = elements[key];
  const currentValue = Number(input?.value || state.display[key]);
  setDisplayNumber(key, currentValue + step);
});

elements.bubbleFontSize?.addEventListener("input", () => {
  setDisplayNumber("bubbleFontSize", elements.bubbleFontSize.value);
});

elements.bubbleFontSize?.addEventListener("change", () => {
  elements.bubbleFontSize.value = state.display.bubbleFontSize;
});

elements.avatarSize?.addEventListener("input", () => {
  setDisplayNumber("avatarSize", elements.avatarSize.value);
});

elements.avatarSize?.addEventListener("change", () => {
  elements.avatarSize.value = state.display.avatarSize;
});

elements.meBubbleColor?.addEventListener("input", () => {
  state.display.meBubbleColor = elements.meBubbleColor.value;
  applyDisplaySettings();
  saveState();
});

elements.friendBubbleColor?.addEventListener("input", () => {
  state.display.friendBubbleColor = elements.friendBubbleColor.value;
  applyDisplaySettings();
  saveState();
});

window.addEventListener("resize", () => {
  document.querySelectorAll(".message").forEach((item) => {
    const bubble = item.querySelector(".bubble");
    if (bubble) fitBubble(bubble, item.classList.contains("me") ? "me" : "friend");
  });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

applyDisplaySettings();
render();
fitTextarea(elements.messageText);
fitDateLabel(elements.dateLabel);
