import { DEFAULTS } from "./defaults.js";

const campos = Object.keys(DEFAULTS);

chrome.storage.local.get(DEFAULTS).then((cfg) => {
  for (const k of campos) document.getElementById(k).value = cfg[k];
});

document.getElementById("salvar").onclick = async () => {
  const cfg = {};
  for (const k of campos) cfg[k] = document.getElementById(k).value.trim();
  await chrome.storage.local.set(cfg);
  document.getElementById("ok").textContent = "Salvo.";
};
