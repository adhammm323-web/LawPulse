/* ==========================================================================
   Law Pulse — chat.js  (7 من 13)
   الشات بين العميل والمحامي (للاتنين).
   الملفات بتتحمّل بالترتيب ده من index.html، وكلها بتشارك نفس المتغيرات والدوال.
   ========================================================================== */
"use strict";

// ---------- chat (clients and lawyers) ----------
let activeConversation = null;
let conversations = [];

/** يجيب المحادثات ويفتح أحدث واحدة (اللي فيها رسايل جديدة الأول). */
async function loadChat() {
  const list = $("#chatConversations");
  list.replaceChildren(emptyBlock("Loading…"));
  try {
    const lastAt = (c) => new Date(c.lastMessage ? c.lastMessage.at : 0).getTime();
    // unread first, then the most recent message; empty new conversations last
    conversations = (await Api.get("/conversations")).sort((a, b) => (b.unreadCount > 0) - (a.unreadCount > 0) || lastAt(b) - lastAt(a));
    renderConversationList();
    const keep = conversations.find((c) => c.id === activeConversation);
    if (conversations.length) selectConversation((keep || conversations[0]).id);
    else {
      activeConversation = null;
      list.replaceChildren(
        emptyBlock(
          session.role === "client" ? "Conversations open when a lawyer accepts your consultation." : "Conversations open when you accept a consultation.",
        ),
      );
      setText("chatName", "No conversation yet");
      setText("chatOnline", "");
      setText("chatCase", "—");
      $("#chatMessages").replaceChildren();
      updateChatInput();
    }
  } catch (err) {
    list.replaceChildren(errorBlock(err, loadChat));
  }
}

function renderConversationList() {
  $("#chatConversations").replaceChildren(
    ...conversations.map((c) =>
      el(
        "button",
        {
          type: "button",
          class: "conversation-item" + (c.id === activeConversation ? " active" : ""),
          "aria-pressed": String(c.id === activeConversation),
          onclick: () => selectConversation(c.id),
        },
        el("div", { class: "conversation-avatar", text: getInitials(c.other.fullName) }),
        el(
          "div",
          {},
          el("strong", { text: c.other.fullName }),
          el("small", { text: c.lastMessage ? (c.lastMessage.mine ? "You: " : "") + c.lastMessage.body.slice(0, 40) : c.other.subtitle }),
        ),
        el("span", { text: c.unreadCount ? "● " + c.unreadCount : fmtAgo(c.lastMessage ? c.lastMessage.at : c.updatedAt) }),
      ),
    ),
  );
}

/** يفتح محادثة ويجيب رسايلها (وده بيعلّمها مقروءة). */
async function selectConversation(id) {
  activeConversation = id;
  const conv = conversations.find((c) => c.id === id);
  renderConversationList();
  setText("chatName", conv.other.fullName);
  setText("chatOnline", conv.other.active ? conv.other.subtitle : "Account not active");
  $("#chatOnline").classList.toggle("offline", !conv.other.active);
  setText("chatCase", conv.case ? conv.case.title : "—");
  updateChatInput();

  const box = $("#chatMessages");
  box.replaceChildren(emptyBlock("Loading messages…"));
  try {
    const { messages } = await Api.get("/conversations/" + id + "/messages");
    if (activeConversation !== id) return;
    box.replaceChildren(...(messages.length ? messages.map(messageRow) : [emptyBlock("No messages yet. Say hello.")]));
    box.scrollTop = box.scrollHeight;
    conv.unreadCount = 0;
    renderConversationList();
    refreshBadges();
  } catch (err) {
    box.replaceChildren(errorBlock(err, () => selectConversation(id)));
  }
}

function messageRow(m) {
  return el(
    "div",
    { class: "msg-row " + (m.mine ? "client" : "lawyer") },
    el("div", { class: "msg " + (m.mine ? "msg-sent" : "msg-received"), title: fmtDateTime(m.at), text: m.body }),
  );
}

function updateChatInput() {
  const disabled = !activeConversation;
  $("#chatMessageInput").disabled = disabled;
  $("#chatSendButton").disabled = disabled;
}

function setupChat() {
  const input = $("#chatMessageInput");
  const button = $("#chatSendButton");

  async function sendMessage() {
    const text = input.value.trim();
    if (!text) {
      setFieldState(input, "Please type a message before sending.");
      return input.focus();
    }
    if (!activeConversation) return;
    try {
      const message = await withBusy(button, () => Api.post("/conversations/" + activeConversation + "/messages", { body: text }));
      const box = $("#chatMessages");
      if ($(".empty-state", box)) box.replaceChildren();
      box.appendChild(messageRow(message));
      box.scrollTop = box.scrollHeight;
      const conv = conversations.find((c) => c.id === activeConversation);
      if (conv) conv.lastMessage = { body: message.body, at: message.at, mine: true };
      renderConversationList();
      setFieldState(input, "");
      input.value = "";
      input.classList.remove("is-valid");
      input.focus();
    } catch (err) {
      setFieldState(input, err.message);
    }
  }

  button.addEventListener("click", sendMessage);
  input.addEventListener("input", () => {
    if (input.value.trim()) setFieldState(input, "");
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendMessage();
    }
  });
}
