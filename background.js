import { DEFAULTS } from "./defaults.js";

const MENU_ID = "ajustar-texto";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Ajustar meu texto",
    contexts: ["selection"]
  });
});

// Roda dentro da página. Precisa ser autocontida.
function pagina(acao, texto) {
  const ID = "__ajustar_texto_ui";
  document.getElementById(ID)?.remove();

  const caixa = (conteudo, copiar) => {
    const el = document.createElement("div");
    el.id = ID;
    el.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:420px;" +
      "background:#1f2937;color:#fff;font:14px/1.4 system-ui,sans-serif;padding:10px 14px;" +
      "border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.35);white-space:pre-wrap";
    el.textContent = conteudo;
    if (copiar) {
      const b = document.createElement("button");
      b.textContent = "Copiar";
      b.style.cssText = "display:block;margin-top:8px;padding:4px 10px;cursor:pointer";
      b.onclick = () => navigator.clipboard.writeText(copiar).then(() => el.remove());
      el.appendChild(b);
    }
    document.documentElement.appendChild(el);
    return el;
  };

  if (acao === "carregando") return caixa("Ajustando texto...");
  if (acao === "erro") {
    const el = caixa("Erro: " + texto);
    setTimeout(() => el.remove(), 8000);
    return;
  }

  // acao === "substituir"
  const ativo = document.activeElement;
  if (ativo && (ativo.tagName === "TEXTAREA" || ativo.tagName === "INPUT") &&
      ativo.selectionStart !== ativo.selectionEnd) {
    ativo.setRangeText(texto, ativo.selectionStart, ativo.selectionEnd, "select");
    ativo.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (ativo && ativo.isContentEditable && document.execCommand("insertText", false, texto)) return;

  // Sem campo editável: mostra o resultado com botão de copiar.
  const el = caixa(texto, texto);
  setTimeout(() => el.remove(), 60000);
}

const injetar = (tabId, frameId, acao, texto) =>
  chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId ?? 0] },
    func: pagina,
    args: [acao, texto ?? ""]
  });

async function ajustar(texto) {
  const cfg = await chrome.storage.local.get(DEFAULTS);
  if (!cfg.apiKey || !cfg.model) {
    chrome.runtime.openOptionsPage();
    throw new Error("Configure API key e modelo nas opções.");
  }
  const res = await fetch(cfg.baseUrl.replace(/\/+$/, "") + "/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + cfg.apiKey,
      "x-opencode-session": crypto.randomUUID()
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: "system", content: cfg.systemPrompt },
        { role: "user", content: texto }
      ]
    })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const saida = json.choices?.[0]?.message?.content;
  if (!saida) throw new Error("Resposta vazia da API.");
  return saida.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  const { frameId } = info;
  try {
    await injetar(tab.id, frameId, "carregando");
    const novo = await ajustar(info.selectionText);
    await injetar(tab.id, frameId, "substituir", novo);
  } catch (e) {
    await injetar(tab.id, frameId, "erro", e.message).catch(() => {});
  }
});
