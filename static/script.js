
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const voiceBtn = document.getElementById("voiceBtn");

const messages = document.getElementById("messages");
const welcomeScreen = document.getElementById("welcomeScreen");
const chatList = document.getElementById("chatList");
const newChatBtn = document.getElementById("newChatBtn");
const menuBtn = document.getElementById("menuBtn");
const sidebar = document.getElementById("sidebar");


// MARKDOWN STYLING

const markdownStyle = document.createElement("style");

markdownStyle.textContent = `
    .ifrix-markdown {
        white-space: normal;
        overflow-wrap: anywhere;
        line-height: 1.5;
        font-size: 13px;
    }

    .ifrix-markdown p {
        margin: 5px 0;
        font-size: 13px;
    }

    .ifrix-markdown p:first-child { margin-top: 0; }
    .ifrix-markdown p:last-child { margin-bottom: 0; }

    .ifrix-markdown h1,
    .ifrix-markdown h2,
    .ifrix-markdown h3,
    .ifrix-markdown h4 {
        color: #FF8AC8;
        margin: 12px 0 6px;
        line-height: 1.35;
    }

    .ifrix-markdown ul,
    .ifrix-markdown ol {
        padding-left: 20px;
        margin: 7px 0;
    }

    .ifrix-markdown li { margin: 3px 0; }

    .ifrix-markdown strong {
        color: #FF9BD1;
        font-weight: 700;
    }

    .ifrix-markdown blockquote {
        border-left: 3px solid #F52B9B;
        padding-left: 10px;
        margin: 9px 0;
        color: #D8B8CD;
    }

    .ifrix-markdown pre {
        background: #171017;
        border: 1px solid #493044;
        border-radius: 10px;
        padding: 11px;
        margin: 9px 0;
        overflow-x: auto;
    }

    .ifrix-markdown pre code {
        background: transparent;
        padding: 0;
        color: #FFC2E2;
        font-size: 12px;
        white-space: pre;
    }

    .ifrix-markdown code {
        background: #352032;
        color: #FF9BD1;
        padding: 2px 5px;
        border-radius: 5px;
        font-size: 0.9em;
    }

    .ifrix-markdown table {
        border-collapse: collapse;
        width: 100%;
        margin: 9px 0;
        display: block;
        overflow-x: auto;
    }

    .ifrix-markdown th,
    .ifrix-markdown td {
        border: 1px solid #493044;
        padding: 7px 9px;
        text-align: left;
    }

    .ifrix-markdown th {
        background: #352032;
        color: #FF9BD1;
    }

    .ifrix-markdown a {
        color: #FF80C2;
        text-decoration: underline;
    }

    .ifrix-markdown hr {
        border: none;
        border-top: 1px solid #493044;
        margin: 12px 0;
    }

    @media (max-width: 600px) {
        .ifrix-markdown {
            font-size: 12.5px;
        }

        .ifrix-markdown p {
            font-size: 12.5px;
        }
    }
`;

document.head.appendChild(markdownStyle);


// MARKDOWN RENDER FUNCTION

function renderMarkdown(element, content) {
    if (window.marked && window.DOMPurify) {
        const html = window.marked.parse(content || "");
        element.innerHTML = window.DOMPurify.sanitize(html);
        element.classList.add("ifrix-markdown");
    } else {
        element.textContent = content || "";
    }
}


// VOICE INPUT

const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition;
let isListening = false;

if (SpeechRecognition) {
    recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
        isListening = true;
        voiceBtn.style.background = "#C21875";
        voiceBtn.style.color = "#FFFFFF";
        voiceBtn.title = "Listening...";
    };

    recognition.onresult = (event) => {
        const spokenText = event.results[0][0].transcript;
        messageInput.value +=
            (messageInput.value ? " " : "") + spokenText;
    };

    recognition.onerror = (event) => {
        console.log("Voice error:", event.error);
        alert("Voice input error: " + event.error);
    };

    recognition.onend = () => {
        isListening = false;
        voiceBtn.style.background = "";
        voiceBtn.style.color = "";
        voiceBtn.title = "Voice input";
    };

} else {
    voiceBtn.title = "Speech recognition not supported";
}

voiceBtn.addEventListener("click", () => {
    if (!recognition) {
        alert("Please use Google Chrome for voice input.");
        return;
    }

    if (isListening) {
        recognition.stop();
    } else {
        recognition.start();
    }
});


// TEXT TO SPEECH

let currentUtterance = null;
let currentSpeakButton = null;

function stopSpeaking() {
    if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
    }

    if (currentSpeakButton) {
        currentSpeakButton.textContent = "🔊 Speak";
    }

    currentUtterance = null;
    currentSpeakButton = null;
}

function speakResponse(text, button) {
    if (!("speechSynthesis" in window)) {
        alert("Your browser does not support text-to-speech.");
        return;
    }

    if (currentSpeakButton === button) {
        stopSpeaking();
        return;
    }

    stopSpeaking();

    const cleanText = text
        .replace(/```[\s\S]*?```/g, " Code block omitted. ")
        .replace(/[*_#`]/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

    const utterance = new SpeechSynthesisUtterance(cleanText);

    utterance.lang = "en-IN";
    utterance.rate = 1;
    utterance.pitch = 1;

    currentUtterance = utterance;
    currentSpeakButton = button;

    button.textContent = "⏹ Stop";

    utterance.onend = () => {
        if (currentSpeakButton === button) {
            button.textContent = "🔊 Speak";
            currentSpeakButton = null;
            currentUtterance = null;
        }
    };

    utterance.onerror = () => {
        if (currentSpeakButton === button) {
            button.textContent = "🔊 Speak";
            currentSpeakButton = null;
            currentUtterance = null;
        }
    };

    window.speechSynthesis.speak(utterance);
}


// CHAT STORAGE

let chats = JSON.parse(localStorage.getItem("ifrix_chats")) || [];
let currentChatId = null;
let isLoading = false;

function saveChats() {
    localStorage.setItem("ifrix_chats", JSON.stringify(chats));
}


// NEW CHAT

function createNewChat() {
    stopSpeaking();

    currentChatId = Date.now().toString();

    chats.unshift({
        id: currentChatId,
        title: "New Chat",
        messages: []
    });

    saveChats();
    renderMessages();
    renderChatList();
    messageInput.focus();
}


// EDIT MESSAGE

function editMessage(index) {
    if (isLoading) return;

    const chat = chats.find(c => c.id === currentChatId);

    if (!chat) return;

    const oldMessage = chat.messages[index];

    if (!oldMessage || oldMessage.role !== "user") return;

    const editedText = prompt(
        "Edit your message:",
        oldMessage.content
    );

    if (editedText === null || !editedText.trim()) return;

    stopSpeaking();

    chat.messages.splice(index);

    messageInput.value = editedText.trim();

    saveChats();
    renderMessages();

    sendMessage();
}


// RENDER MESSAGES

function renderMessages() {
    messages.innerHTML = "";

    const chat = chats.find(c => c.id === currentChatId);

    if (!chat || chat.messages.length === 0) {
        welcomeScreen.style.display = "block";
        return;
    }

    welcomeScreen.style.display = "none";

    chat.messages.forEach((msg, index) => {
        const wrapper = document.createElement("div");

        wrapper.style.cssText = `
            display: flex;
            flex-direction: column;
            align-items: ${msg.role === "user" ? "flex-end" : "flex-start"};
            margin: 12px 0;
            max-width: 100%;
        `;

        const bubble = document.createElement("div");

        bubble.style.cssText = `
            padding: 8px 13px;
            border-radius: 16px;
            max-width: 75%;
            white-space: ${msg.role === "user" ? "pre-wrap" : "normal"};
            overflow-wrap: anywhere;
            line-height: 1.5;
            font-size: 13px;
            color: #FFFFFF;
            background: ${msg.role === "user" ? "#C21875" : "#080808"};
            box-shadow: 0 3px 10px rgba(0,0,0,0.25);
            border: 1px solid ${msg.role === "user" ? "#E83E9B" : "#292029"};
        `;

        if (msg.role === "assistant") {
            renderMarkdown(bubble, msg.content);
        } else {
            bubble.textContent = msg.content;
        }

        wrapper.appendChild(bubble);


        // EDIT USER MESSAGE

        if (msg.role === "user") {
            const editBtn = document.createElement("button");

            editBtn.textContent = "Edit";

            editBtn.style.cssText = `
                padding: 6px 12px;
                margin-top: 7px;
                border-radius: 18px;
                background: transparent;
                border: 1px solid rgba(107, 6, 62, 0.78);
                color: #F58BC5;
                font-size: 12px;
                cursor: pointer;
            `;

            editBtn.disabled = isLoading;
            editBtn.onclick = () => editMessage(index);

            wrapper.appendChild(editBtn);
        }


        // AI MESSAGE ACTIONS

        if (msg.role === "assistant") {
            const actionRow = document.createElement("div");

            actionRow.style.cssText = `
                display: flex;
                gap: 8px;
                margin-top: 8px;
                flex-wrap: wrap;
            `;


            // COPY BUTTON

            const copyBtn = document.createElement("button");

            copyBtn.textContent = "Copy";

            copyBtn.style.cssText = `
                padding: 6px 12px;
                border-radius: 18px;
                background: transparent;
                border: 1px solid rgba(245,43,155,0.35);
                color: #F58BC5;
                font-size: 12px;
                cursor: pointer;
            `;

            copyBtn.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(msg.content);

                    copyBtn.textContent = "✓ Copied!";

                    setTimeout(() => {
                        copyBtn.textContent = "Copy";
                    }, 1500);

                } catch (error) {
                    alert("Unable to copy. Please try again.");
                }
            };

            actionRow.appendChild(copyBtn);


            // SPEAK BUTTON

            const speakBtn = document.createElement("button");

            speakBtn.textContent = "Speak";

            speakBtn.style.cssText = `
                padding: 6px 12px;
                border-radius: 18px;
                background: transparent;
                border: 1px solid rgba(245,43,155,0.35);
                color: #F58BC5;
                font-size: 12px;
                cursor: pointer;
            `;

            speakBtn.onclick = () => {
                speakResponse(msg.content, speakBtn);
            };

            actionRow.appendChild(speakBtn);


            // REGENERATE BUTTON

            const regenerateBtn = document.createElement("button");

            regenerateBtn.textContent = "↻ Regenerate";

            regenerateBtn.style.cssText = `
                padding: 6px 12px;
                border-radius: 18px;
                background: transparent;
                border: 1px solid rgba(245,43,155,0.35);
                color: #F58BC5;
                font-size: 12px;
                cursor: pointer;
            `;

            regenerateBtn.disabled = isLoading;
            regenerateBtn.onclick = () => regenerateResponse(index);

            actionRow.appendChild(regenerateBtn);

            wrapper.appendChild(actionRow);
        }

        messages.appendChild(wrapper);
    });

    messages.scrollTop = messages.scrollHeight;
}


// REGENERATE RESPONSE

async function regenerateResponse(assistantIndex) {
    if (isLoading) return;

    const chat = chats.find(c => c.id === currentChatId);

    if (!chat) return;

    const userIndex = assistantIndex - 1;
    const userMessage = chat.messages[userIndex];

    if (!userMessage || userMessage.role !== "user") return;

    if (chat.messages[assistantIndex]?.role !== "assistant") return;

    stopSpeaking();

    isLoading = true;
    sendBtn.disabled = true;

    renderMessages();

    const loading = document.createElement("div");
    loading.textContent = "IFRIX is generating a new response...";
    loading.style.cssText = "color:#D8B8CD; margin:15px 0;";
    messages.appendChild(loading);

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: userMessage.content,
                history: chat.messages.slice(0, userIndex)
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Something went wrong.");
        }

        chat.messages[assistantIndex].content = data.reply;

        saveChats();

    } catch (error) {
        alert("Regenerate failed: " + error.message);
    }

    isLoading = false;
    sendBtn.disabled = false;

    renderMessages();
    renderChatList();
}


// CHAT LIST

function renderChatList() {
    chatList.innerHTML = "";

    chats.forEach(chat => {
        const item = document.createElement("div");
        item.className = "chat-item";

        item.style.cssText = `
            display: flex;
            align-items: center;
            gap: 5px;
            padding: 10px;
            margin-bottom: 5px;
            border-radius: 10px;
            cursor: pointer;
            font-size: 13px;
            position: relative;
            background: ${currentChatId === chat.id ? "rgba(245,43,155,0.12)" : "transparent"};
        `;

        const title = document.createElement("span");
        title.textContent = chat.title;

        title.style.cssText = `
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        `;

        title.onclick = () => openChat(chat.id);

        const moreBtn = document.createElement("button");
        moreBtn.textContent = "⋯";
        moreBtn.title = "More options";
        moreBtn.className = "chat-more-btn";

        moreBtn.style.cssText = `
            background: transparent;
            color: #D8B8CD;
            font-size: 22px;
            padding: 0 7px;
            border-radius: 7px;
            display: none;
            cursor: pointer;
        `;

        const dropdown = document.createElement("div");

        dropdown.className = "chat-dropdown";

        dropdown.style.cssText = `
            position: absolute;
            right: 5px;
            top: 42px;
            z-index: 20;
            width: 145px;
            padding: 6px;
            border-radius: 10px;
            background: #211321;
            border: 1px solid rgba(245,43,155,0.25);
            box-shadow: 0 8px 25px rgba(0,0,0,0.4);
            display: none;
        `;

        const renameBtn = document.createElement("button");
        renameBtn.textContent = "✎  Edit chat";

        renameBtn.style.cssText = `
            width: 100%;
            padding: 9px;
            text-align: left;
            color: white;
            background: transparent;
            border-radius: 6px;
            font-size: 12px;
            cursor: pointer;
        `;

        renameBtn.onclick = event => {
            event.stopPropagation();

            const newTitle = prompt("Enter new chat name:", chat.title);

            if (newTitle && newTitle.trim()) {
                chat.title = newTitle.trim();
                saveChats();
                renderChatList();
            }
        };

        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "×  Delete chat";

        deleteBtn.style.cssText = `
            width: 100%;
            padding: 9px;
            text-align: left;
            color: #FF75B9;
            background: transparent;
            border-radius: 6px;
            font-size: 12px;
            cursor: pointer;
        `;

        deleteBtn.onclick = event => {
            event.stopPropagation();

            if (!confirm("Delete this conversation?")) return;

            if (currentChatId === chat.id) {
                stopSpeaking();
            }

            chats = chats.filter(c => c.id !== chat.id);

            if (currentChatId === chat.id) {
                currentChatId = null;
                messages.innerHTML = "";
                welcomeScreen.style.display = "block";
            }

            saveChats();
            renderChatList();
        };

        moreBtn.onclick = event => {
            event.stopPropagation();

            const wasOpen = dropdown.style.display === "block";

            document.querySelectorAll(".chat-dropdown").forEach(menu => {
                menu.style.display = "none";
            });

            dropdown.style.display = wasOpen ? "none" : "block";
        };

        dropdown.append(renameBtn, deleteBtn);

        item.append(title, moreBtn, dropdown);
        chatList.appendChild(item);

        item.addEventListener("mouseenter", () => {
            moreBtn.style.display = "block";
        });

        item.addEventListener("mouseleave", () => {
            moreBtn.style.display = "none";
        });
    });
}


// CLOSE DROPDOWN

document.addEventListener("click", () => {
    document.querySelectorAll(".chat-dropdown").forEach(menu => {
        menu.style.display = "none";
    });
});


// OPEN CHAT

function openChat(id) {
    stopSpeaking();

    currentChatId = id;

    renderMessages();
    renderChatList();

    sidebar.classList.remove("active");
}


// SEND MESSAGE

async function sendMessage() {
    const text = messageInput.value.trim();

    if (!text || isLoading) return;

    stopSpeaking();

    if (!currentChatId) createNewChat();

    const chat = chats.find(c => c.id === currentChatId);

    chat.messages.push({
        role: "user",
        content: text
    });

    if (chat.messages.length === 1) {
        chat.title = text.slice(0, 30);
    }

    messageInput.value = "";

    saveChats();
    renderMessages();
    renderChatList();

    isLoading = true;
    sendBtn.disabled = true;

    const loading = document.createElement("div");
    loading.textContent = "IFRIX is thinking...";
    loading.style.cssText = "color:#D8B8CD; margin:15px 0;";
    messages.appendChild(loading);

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: text,
                history: chat.messages.slice(0, -1)
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Something went wrong.");
        }

        chat.messages.push({
            role: "assistant",
            content: data.reply
        });

    } catch (error) {
        chat.messages.push({
            role: "assistant",
            content: "Sorry, something went wrong: " + error.message
        });
    }

    isLoading = false;
    sendBtn.disabled = false;

    saveChats();
    renderMessages();
    renderChatList();
}


// EVENT LISTENERS

sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

newChatBtn.addEventListener("click", createNewChat);


// MOBILE SIDEBAR TOGGLE

menuBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    sidebar.classList.toggle("active");
});


// CLOSE SIDEBAR WHEN CLICKING OUTSIDE

document.addEventListener("click", (event) => {
    if (
        window.innerWidth <= 700 &&
        sidebar.classList.contains("active") &&
        !sidebar.contains(event.target) &&
        !menuBtn.contains(event.target)
    ) {
        sidebar.classList.remove("active");
    }
});


// CLOSE SIDEBAR WITH ESCAPE KEY

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        sidebar.classList.remove("active");
    }
});


// SUGGESTION BUTTONS

document.querySelectorAll(".suggestion").forEach(button => {
    button.addEventListener("click", () => {
        messageInput.value = button.dataset.prompt;
        sendMessage();
    });
});


// INITIALIZE

renderChatList();
