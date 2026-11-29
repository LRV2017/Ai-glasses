(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const STORAGE = { key: "jarvis.geminiKey", contacts: "jarvis.contacts", rate: "jarvis.speechRate", voice: "jarvis.voice" };
  const WAKE = /\bhey\s+jarvis\b/i;
  const SYSTEM = "You are JARVIS, a concise, calm, capable voice assistant for smart glasses. Speak naturally and clearly. Prefer short answers suitable for audio. Do not claim you performed actions you cannot perform. You cannot place phone calls yourself; the device can open a phone dialer after user confirmation. If asked to call someone, explain that the user can use the configured call action. Avoid markdown tables and excessive formatting.";
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null, listening = false, awaitingCommand = false, wakeTimer = null;
  let interactionId = null, busy = false, voices = [], toastTimer = null;
  let contacts = readJSON(STORAGE.contacts, []);

  function readJSON(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
  function setStatus(title, subtitle, mode = "") {
    $("mainStatus").textContent = title; $("subStatus").textContent = subtitle;
    $("orbWrap").className = "orb-wrap";
    document.body.classList.remove("is-listening","is-thinking","is-speaking");
    if (mode) { $("orbWrap").classList.add(mode); document.body.classList.add(mode); }
    $("connectionText").textContent = mode === "is-listening" ? "LISTENING" : mode === "is-thinking" ? "THINKING" : mode === "is-speaking" ? "RESPONDING" : listening ? "STANDBY" : "OFFLINE";
    $("connectionDot").parentElement.classList.toggle("live", listening);
  }
  function toast(message) {
    $("toast").textContent = message; $("toast").classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3000);
  }
  function addMessage(role, text) {
    $("emptyState")?.remove();
    const el = document.createElement("div"); el.className = "message " + role;
    const label = document.createElement("span"); label.className = "message-label"; label.textContent = role === "user" ? "YOU" : "JARVIS";
    const body = document.createElement("span"); body.textContent = text;
    el.append(label, body); $("conversation").append(el); $("conversation").scrollTop = $("conversation").scrollHeight;
  }
  function getKey() { return localStorage.getItem(STORAGE.key) || ""; }
  function speak(text) {
    if (!("speechSynthesis" in window)) { setStatus("Response ready", "Speech synthesis is unavailable in this browser.", listening ? "is-listening" : ""); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const selected = $("voiceSelect").value || localStorage.getItem(STORAGE.voice);
    utterance.voice = voices.find(v => v.name === selected) || null;
    utterance.rate = Number(localStorage.getItem(STORAGE.rate) || $("speechRate").value || 1);
    utterance.pitch = 0.92;
    utterance.onstart = () => setStatus("Speaking", "Jarvis is responding through your connected audio device.", "is-speaking");
    utterance.onend = () => setStatus(listening ? (awaitingCommand ? "I'm listening" : "Awaiting activation") : "Response complete", listening ? "Say “Hey Jarvis” whenever you need me." : "Activate listening to start again.", listening ? "is-listening" : "");
    utterance.onerror = () => setStatus("Response ready", "Your browser could not play the voice response.", listening ? "is-listening" : "");
    window.speechSynthesis.speak(utterance);
  }
  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    voices = window.speechSynthesis.getVoices();
    const select = $("voiceSelect"), previous = localStorage.getItem(STORAGE.voice) || "";
    select.replaceChildren(new Option("System default voice", ""));
    voices.filter(v => /^en/i.test(v.lang)).forEach(v => select.add(new Option(v.name + " · " + v.lang, v.name)));
    if (previous && voices.some(v => v.name === previous)) select.value = previous;
  }
  if ("speechSynthesis" in window) { loadVoices(); window.speechSynthesis.onvoiceschanged = loadVoices; }

  async function askGemini(prompt) {
    const key = getKey();
    if (!key) { $("settingsDialog").showModal(); toast("Add your Gemini API key in Settings first."); return; }
    if (busy) return;
    busy = true; setStatus("Thinking", "Connecting to Gemini intelligence…", "is-thinking");
    try {
      const payload = { model: "gemini-3.8-flash", input: prompt, system_instruction: SYSTEM };
      if (interactionId) payload.previous_interaction_id = interactionId;
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || data?.message || "Gemini request failed (" + response.status + ").");
      if (data.id) interactionId = data.id;
      let answer = data.output_text || "";
      if (!answer && Array.isArray(data.steps)) {
        answer = data.steps.filter(step => step.type === "model_output").flatMap(step => step.content || []).filter(part => part.type === "text").map(part => part.text).join("\n");
      }
      if (!answer) throw new Error("Gemini returned no text. Please try again.");
      addMessage("assistant", answer); speak(answer);
    } catch (error) {
      const message = error.message || "Something went wrong.";
      addMessage("assistant", "I couldn't complete that request. " + message);
      setStatus("Connection issue", message, listening ? "is-listening" : "");
      toast(message);
    } finally { busy = false; }
  }

  function findContact(query) {
    const clean = query.trim().toLowerCase();
    return contacts.find(c => c.name.toLowerCase() === clean) || contacts.find(c => c.name.toLowerCase().includes(clean) || clean.includes(c.name.toLowerCase()));
  }
  function handleCall(command) {
    const target = command.replace(/^\s*(please\s+)?(call|phone|dial)\s+/i, "").trim().replace(/[.!?]+$/, "");
    const contact = findContact(target);
    const number = contact?.number || (target.replace(/[\s()+.-]/g, "").match(/^\+?\d{7,15}$/) ? target : "");
    if (!number) {
      const msg = target ? "I don't have a phone number for " + target + ". Add this person in Settings, then ask me to call them." : "Who would you like me to call?";
      addMessage("assistant", msg); speak(msg); return true;
    }
    const display = contact ? contact.name + " (" + contact.number + ")" : number;
    addMessage("assistant", "I can open your phone dialer for " + display + ". Please confirm on your phone to place the call.");
    speak("Opening the phone dialer for " + (contact?.name || number) + ". Please confirm the call on your phone.");
    if (window.confirm("Open your phone dialer for " + display + "? Your phone will ask you to place the call.")) {
      window.location.href = "tel:" + number.replace(/[^+\d]/g, "");
    }
    return true;
  }
  function processCommand(text) {
    const cleaned = text.trim();
    if (!cleaned) { setStatus("I'm listening", "Go ahead. What can I help you with?", "is-listening"); return; }
    addMessage("user", cleaned);
    if (/^(call|phone|dial)\b/i.test(cleaned)) { handleCall(cleaned); return; }
    if (/^(stop listening|go to sleep|stand by|standby|stop)$/i.test(cleaned)) { stopListening(); const msg = "Standing by. Say activate when you're ready to use me again."; addMessage("assistant", msg); speak(msg); return; }
    askGemini(cleaned);
  }
  function armWake() {
    awaitingCommand = true; clearTimeout(wakeTimer);
    setStatus("I'm listening", "Wake phrase detected. What can I help you with?", "is-listening");
    wakeTimer = setTimeout(() => { awaitingCommand = false; if (listening) setStatus("Awaiting activation", "Say “Hey Jarvis” to speak to me.", "is-listening"); }, 12000);
  }
  function onTranscript(transcript) {
    const text = transcript.trim();
    if (!text) return;
    const match = text.match(WAKE);
    if (!awaitingCommand) {
      if (!match) return;
      const remainder = text.slice(match.index + match[0].length).replace(/^[\s,.:;!?-]+/, "").trim();
      if (remainder) processCommand(remainder); else armWake();
      return;
    }
    clearTimeout(wakeTimer); awaitingCommand = false;
    processCommand(text);
  }
  function startListening() {
    if (!SpeechRecognition) {
      toast("Speech recognition is not supported here. Try Chrome or Edge, or use typed chat.");
      setStatus("Voice unavailable", "This browser does not support SpeechRecognition. Typed chat still works.");
      return;
    }
    if (listening) return;
    recognition = new SpeechRecognition();
    recognition.lang = "en-US"; recognition.continuous = true; recognition.interimResults = false; recognition.maxAlternatives = 1;
    recognition.onresult = event => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) onTranscript(event.results[i][0].transcript);
      }
    };
    recognition.onerror = event => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast("Microphone permission or speech service was blocked. Allow microphone access in browser settings.");
        stopListening(); setStatus("Microphone blocked", "Allow microphone access, then activate again."); return;
      }
      if (event.error !== "no-speech" && event.error !== "aborted") toast("Speech recognition: " + event.error);
    };
    recognition.onend = () => {
      if (listening) { try { recognition.start(); } catch { setTimeout(() => { if (listening) try { recognition.start(); } catch {} }, 500); } }
    };
    listening = true; $("activateButton").classList.add("active"); $("activateLabel").textContent = "STOP LISTENING";
    setStatus("Awaiting activation", "Say “Hey Jarvis” to begin. Ordinary speech is ignored.", "is-listening");
    try { recognition.start(); } catch (e) { stopListening(); toast("Couldn't start microphone: " + e.message); }
  }
  function stopListening() {
    listening = false; awaitingCommand = false; clearTimeout(wakeTimer);
    $("activateButton").classList.remove("active"); $("activateLabel").textContent = "ACTIVATE LISTENING";
    try { recognition?.stop(); } catch {}
    setStatus("Standby", "Activate listening when you're ready.");
  }

  $("activateButton").addEventListener("click", () => listening ? stopListening() : startListening());
  $("settingsButton").addEventListener("click", () => { $("apiKey").value = getKey(); renderContacts(); $("settingsDialog").showModal(); });
  $("toggleKey").addEventListener("click", () => { const input = $("apiKey"); input.type = input.type === "password" ? "text" : "password"; $("toggleKey").textContent = input.type === "password" ? "SHOW" : "HIDE"; });
  $("saveKey").addEventListener("click", () => { const key = $("apiKey").value.trim(); if (!key) return toast("Paste a Gemini API key first."); localStorage.setItem(STORAGE.key, key); toast("Gemini key saved on this device."); });
  $("forgetKey").addEventListener("click", () => { localStorage.removeItem(STORAGE.key); $("apiKey").value = ""; interactionId = null; toast("Gemini key forgotten on this device."); });
  $("voiceSelect").addEventListener("change", () => localStorage.setItem(STORAGE.voice, $("voiceSelect").value));
  $("speechRate").value = localStorage.getItem(STORAGE.rate) || "1";
  $("rateValue").textContent = Number($("speechRate").value).toFixed(2).replace(/0$/, "") + "×";
  $("speechRate").addEventListener("input", e => { $("rateValue").textContent = Number(e.target.value).toFixed(2).replace(/0$/, "") + "×"; localStorage.setItem(STORAGE.rate, e.target.value); });
  $("testVoice").addEventListener("click", () => speak("Hello. I am Jarvis, your personal glasses assistant. Systems are ready."));
  $("clearButton").addEventListener("click", () => { $("conversation").replaceChildren(); const empty = document.createElement("div"); empty.id = "emptyState"; empty.className = "empty-state"; empty.innerHTML = '<span class="empty-icon">⌁</span><p>Your conversation will appear here.</p><small>Say “Hey Jarvis” to begin.</small>'; $("conversation").append(empty); interactionId = null; toast("Local conversation cleared. A new Gemini session will start."); });
  $("textForm").addEventListener("submit", e => { e.preventDefault(); const text = $("textInput").value.trim(); if (!text) return; $("textInput").value = ""; processCommand(text); });

  function renderContacts() {
    $("contactList").replaceChildren();
    contacts.forEach((contact, index) => {
      const row = document.createElement("div"); row.className = "contact-item";
      const label = document.createElement("span"); label.textContent = contact.name + " · " + contact.number;
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "REMOVE"; remove.addEventListener("click", () => { contacts.splice(index, 1); localStorage.setItem(STORAGE.contacts, JSON.stringify(contacts)); renderContacts(); });
      row.append(label, remove); $("contactList").append(row);
    });
  }
  $("contactForm").addEventListener("submit", e => {
    e.preventDefault(); const name = $("contactName").value.trim(), number = $("contactNumber").value.trim();
    if (!name || !/^\+?[\d\s().-]{7,20}$/.test(number)) return toast("Enter a contact name and valid phone number.");
    contacts = contacts.filter(c => c.name.toLowerCase() !== name.toLowerCase()); contacts.push({name, number});
    localStorage.setItem(STORAGE.contacts, JSON.stringify(contacts)); $("contactName").value = ""; $("contactNumber").value = ""; renderContacts(); toast("Contact saved on this device.");
  });
  $("capabilityNote").textContent = SpeechRecognition ? "Speech recognition is available in this browser. Keep this page open and in the foreground for wake-word listening." : "Speech recognition is not available in this browser. Try Chrome or Edge. Typed questions and voice playback may still work.";
  if (getKey()) $("subStatus").textContent = "Gemini key detected on this device. Activate the microphone and say “Hey Jarvis”.";
  renderContacts(); setStatus("Awaiting activation", "Say “Hey Jarvis” after activating the microphone.");
})();