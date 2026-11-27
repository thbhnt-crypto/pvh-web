"use strict";

const languageOptions = [
  ["vi","Tiếng Việt"],["en","English"],["zh","中文"],["fr","Français"],["ja","日本語"],
  ["ko","한국어"],["es","Español"],["ru","Русский"],["de","Deutsch"],["th","ไทย"],
  ["lo","ລາວ"],["hi","हिन्दी"],["pt","Português"],
];

const languagePicker = document.getElementById("language-picker");
const languageStatus = document.getElementById("translation-status");
const menuLanguages = languagePicker.querySelector("div");
let translator = null;
let translateObserver = null;
let translationController;
let translationTimer;
const translated = new Map();

function resetTranslation() {
  translationController?.abort();
  translateObserver?.disconnect();
  clearTimeout(translationTimer);
  translator?.destroy();
  translator = null;
  for (const [item,{original,last}] of translated) {
    if (item.isConnected && item.nodeValue === last) item.nodeValue = original;
  }
  translated.clear();
}

function translationFallback(code, message) {
  languageStatus.hidden = false;
  if (["localhost","127.0.0.1"].includes(location.hostname)) {
    languageStatus.textContent = message + " Bản cục bộ giữ nội dung tại website này; có thể dùng tính năng dịch của trình duyệt.";
    return;
  }
  const route = new URL(location.pathname,location.origin);
  const target = new URL("https://translate.google.com/translate");
  target.search = new URLSearchParams({sl:"vi",tl:code,u:route.href});
  const link = document.createElement("a");
  link.href = target.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Dịch trang hiện tại";
  languageStatus.replaceChildren(document.createTextNode(message + " "),link);
}

async function translateVisibleText(signal) {
  const engine = translator;
  if (!engine || signal.aborted) return;
  const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const pending = [];
  for (let item = walker.nextNode(); item; item = walker.nextNode()) {
    const parent = item.parentElement;
    if (!parent || parent.closest("script,style,textarea,input,[hidden],dialog:not([open]),#language-picker,#translation-status")) continue;
    const original = item.nodeValue;
    if (!/[A-Za-zÀ-ỹĐđ]/u.test(original) || !parent.getClientRects().length || translated.get(item)?.last === original) continue;
    pending.push({item,original});
  }
  for (const [item] of translated) if (!item.isConnected) translated.delete(item);
  for (let i=0; i<pending.length && !signal.aborted; i+=4) {
    await Promise.all(pending.slice(i,i+4).map(async ({item,original})=>{
      try {
        const last = await engine.translate(original,{signal});
        if (!signal.aborted && item.isConnected && item.nodeValue === original) {
          translated.set(item,{original,last});
          item.nodeValue = last;
        }
      } catch {
        if (!signal.aborted) languageStatus.textContent = "Một phần nội dung chưa dịch được.";
      }
    }));
  }
}

async function choosePortalLanguage(code,label) {
  resetTranslation();
  const controller = new AbortController();
  translationController = controller;
  const {signal} = controller;
  setLanguage(code === "en" ? "en" : "vi");
  languageStatus.hidden = true;
  languagePicker.open = false;
  if (code === "vi") return;
  if (!("Translator" in window)) {
    translationFallback(code,"Trình duyệt chưa hỗ trợ dịch trực tiếp.");
    return;
  }
  languageStatus.hidden = false;
  languageStatus.textContent = "Đang chuẩn bị bản dịch…";
  try {
    const options = {sourceLanguage:"vi",targetLanguage:code};
    const availability = await window.Translator.availability(options);
    if (signal.aborted) return;
    if (availability === "unavailable") {
      translationFallback(code,"Chưa có bộ dịch cho ngôn ngữ này trên trình duyệt.");
      return;
    }
    translator = await window.Translator.create({...options,signal});
    if (signal.aborted) return;
    // Translate a single Vietnamese baseline. English navigation has its own fallback.
    if (code === "en") setLanguage("vi");
    await translateVisibleText(signal);
    if (signal.aborted) return;
    document.documentElement.lang = code;
    document.getElementById("language-label").textContent = label;
    if (languageStatus.textContent === "Đang chuẩn bị bản dịch…") languageStatus.hidden = true;
    translateObserver = new MutationObserver(()=>{
      clearTimeout(translationTimer);
      translationTimer = setTimeout(()=>translateVisibleText(signal),350);
    });
    translateObserver.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["open","hidden"]});
  } catch {
    if (!signal.aborted) translationFallback(code,"Chưa mở được bộ dịch của trình duyệt.");
  }
}
menuLanguages.replaceChildren(...languageOptions.map(([code,label])=>{
  const option = document.createElement("button");
  option.type = "button";
  option.lang = code;
  option.dataset.locale = code;
  option.textContent = label;
  option.addEventListener("click",()=>choosePortalLanguage(code,label));
  return option;
}));
const englishShortcut = document.querySelector(".top-english");
englishShortcut?.removeAttribute("data-lang");
englishShortcut?.addEventListener("click",()=>choosePortalLanguage("en","English"));
