const container = document.getElementById("data-gen-results");

if (location.origin === "http://localhost:5173" && container) {
  const frame = document.createElement("iframe");
  frame.title = "Data Gen Results";
  frame.allow = "clipboard-write";
  frame.src = chrome.runtime.getURL("results.html");
  container.replaceChildren(frame);
}
