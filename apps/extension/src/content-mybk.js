(() => {
  function readHidToken() {
    const el = document.querySelector("#hid_Token");
    const val = el && typeof el.value === "string" ? el.value.trim() : "";
    return val || null;
  }

  async function publishToken() {
    try {
      const token = readHidToken();
      if (!token) return;
      await chrome.runtime.sendMessage({ type: "MYBK_TOKEN_FOUND", token });
    } catch {
      // Ignore if extension context was reloaded
    }
  }

  publishToken();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "READ_MYBK_TOKEN") {
      sendResponse({ token: readHidToken() });
    }
    return false;
  });
})();
