const miniJsonOverlay = document.getElementById("mini-json-overlay");
const miniJsonSource = document.getElementById("mini-json-source");
const miniJsonError = document.getElementById("mini-json-error");
const miniJsonOpen = document.getElementById("mini-json-open");
const miniJsonCancel = document.getElementById("mini-json-cancel");
const miniJsonApply = document.getElementById("mini-json-apply");
let miniJsonReturnFocus = null;

function openMiniJson() {
    miniJsonReturnFocus = document.activeElement;
    miniJsonSource.value = JSON.stringify({ Eye: eyeSystem.settings }, null, 2);
    miniJsonError.textContent = "";
    miniJsonSource.removeAttribute("aria-invalid");
    miniJsonOverlay.hidden = false;
    cellCreator.setPaused(true);
    miniJsonSource.focus();
}

function closeMiniJson() {
    if (miniJsonOverlay.hidden) {
        return;
    }

    miniJsonOverlay.hidden = true;
    cellCreator.setPaused(false);
    if (miniJsonReturnFocus && typeof miniJsonReturnFocus.focus === "function") {
        miniJsonReturnFocus.focus();
    }
}

function applyMiniJson() {
    const result = eyeSystem.parseConfiguration(miniJsonSource.value);
    if (result.error) {
        miniJsonError.textContent = result.error;
        miniJsonSource.setAttribute("aria-invalid", "true");
        return;
    }

    eyeSystem.setSettings(result.settings);
    closeMiniJson();
}

miniJsonOpen.addEventListener("click", openMiniJson);
miniJsonCancel.addEventListener("click", closeMiniJson);
miniJsonApply.addEventListener("click", applyMiniJson);
miniJsonSource.addEventListener("input", () => {
    miniJsonError.textContent = "";
    miniJsonSource.removeAttribute("aria-invalid");
});
miniJsonSource.addEventListener("keydown", event => {
    if (event.key === "Tab") {
        event.preventDefault();
        const start = miniJsonSource.selectionStart;
        const end = miniJsonSource.selectionEnd;
        miniJsonSource.setRangeText("  ", start, end, "end");
        miniJsonError.textContent = "";
        miniJsonSource.removeAttribute("aria-invalid");
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        applyMiniJson();
    }
});
miniJsonOverlay.addEventListener("click", event => {
    if (event.target === miniJsonOverlay) {
        closeMiniJson();
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !miniJsonOverlay.hidden) {
        closeMiniJson();
    }
});
