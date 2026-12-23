const instructionsOverlay = document.getElementById("instructions-overlay");
const instructionsOpen = document.getElementById("instructions-open");
const instructionsClose = document.getElementById("instructions-close");
const instructionsStatus = document.getElementById("instructions-status");
const INSTRUCTIONS_STORAGE_KEY = "cellcreate.instructions.seen.v1";
let instructionsReturnFocus = null;

function openInstructions() {
    instructionsReturnFocus = document.activeElement;
    instructionsStatus.textContent = "";
    instructionsOverlay.hidden = false;
    cellCreator.setPaused(true);
    instructionsClose.focus();
}

function closeInstructions() {
    if (instructionsOverlay.hidden) {
        return;
    }

    instructionsOverlay.hidden = true;
    cellCreator.setPaused(false);
    try {
        window.localStorage.setItem(INSTRUCTIONS_STORAGE_KEY, "true");
    } catch (error) {
        instructionsStatus.textContent = "Your browser could not save this preference, so Instructions may appear again next time.";
        console.warn("Could not save the CellCreate instructions preference.", error);
    }
    if (instructionsReturnFocus && typeof instructionsReturnFocus.focus === "function") {
        instructionsReturnFocus.focus();
    }
}

instructionsOpen.addEventListener("click", openInstructions);
instructionsClose.addEventListener("click", closeInstructions);
instructionsOverlay.addEventListener("click", event => {
    if (event.target === instructionsOverlay) {
        closeInstructions();
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !instructionsOverlay.hidden) {
        closeInstructions();
    }
});

try {
    if (window.localStorage.getItem(INSTRUCTIONS_STORAGE_KEY) !== "true") {
        openInstructions();
    }
} catch (error) {
    console.warn("Could not read the CellCreate instructions preference.", error);
    openInstructions();
}
