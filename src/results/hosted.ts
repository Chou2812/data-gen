const extensionStatus = document.getElementById("data-gen-extension-status");

if (extensionStatus) {
  extensionStatus.dataset.connected = "true";
}

const container = document.getElementById("data-gen-results");

if (container) {
  const frame = document.createElement("iframe");
  frame.title = "Data Gen Results";
  frame.allow = "clipboard-write";
  frame.src = chrome.runtime.getURL("results.html");
  container.replaceChildren(frame);
}
