/* ==========================================================================
   FAKE CALL APP - SCRIPT
   Handles: dial pad input, number validation, call flow, audio, timer,
   and in-call button interactions.
   ==========================================================================
   EASY TO EDIT:
   - Change VALID_NUMBER below to accept a different number.
   - Change CALLER_NAME to change the displayed contact name.
   - Change CALLING_DURATION_MS to change how long "Calling..." lasts.
   ========================================================================== */

// ---------------------------------------------------------------------------
// CONFIG - edit these values to customize the app
// ---------------------------------------------------------------------------
const VALID_NUMBER = "01782019073";   // Only this number triggers the call
const CALLER_NAME = "Shuvo Das";      // Name shown on the calling screen
const CALLING_DURATION_MS = 3000;     // "Calling..." duration (3 seconds)
const CALL_ENDED_RETURN_DELAY_MS = 2000; // Delay before returning to dial pad

// ---------------------------------------------------------------------------
// DOM REFERENCES
// ---------------------------------------------------------------------------
const dialerScreen = document.getElementById("dialer-screen");
const callScreen = document.getElementById("call-screen");

const numberDisplay = document.getElementById("number-display");
const backspaceBtn = document.getElementById("backspace-btn");
const invalidMsg = document.getElementById("invalid-msg");
const callBtn = document.getElementById("call-btn");
const keypadButtons = document.querySelectorAll(".key");

const callStatus = document.getElementById("call-status");
const callTimerEl = document.getElementById("call-timer");
const callEndedOverlay = document.getElementById("call-ended-overlay");
const avatarWrap = document.querySelector(".avatar-wrap");

const ringingAudio = document.getElementById("ringing-audio");
const callAudio = document.getElementById("call-audio");

const endCallBtn = document.getElementById("end-call-btn");
const allControlButtons = document.querySelectorAll(".control-btn");

// ---------------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------------
let currentNumber = "";
let timerInterval = null;
let secondsElapsed = 0;
let callingTimeout = null;
let isCallActive = false;

// ---------------------------------------------------------------------------
// RIPPLE EFFECT (Android-style touch feedback)
// ---------------------------------------------------------------------------
function createRipple(event, element) {
  const circle = document.createElement("span");
  const diameter = Math.max(element.clientWidth, element.clientHeight);
  const rect = element.getBoundingClientRect();

  // Support both touch and mouse events
  const clientX = event.touches ? event.touches[0].clientX : event.clientX;
  const clientY = event.touches ? event.touches[0].clientY : event.clientY;

  circle.style.width = circle.style.height = `${diameter}px`;
  circle.style.left = `${(clientX || rect.left + rect.width / 2) - rect.left - diameter / 2}px`;
  circle.style.top = `${(clientY || rect.top + rect.height / 2) - rect.top - diameter / 2}px`;
  circle.classList.add("ripple");

  element.appendChild(circle);

  // Remove the ripple element after the animation finishes
  setTimeout(() => circle.remove(), 500);
}

// Attach ripple effect to all keypad and control buttons
function attachRipple(buttons) {
  buttons.forEach((btn) => {
    btn.style.position = btn.style.position || "relative";
    btn.style.overflow = "hidden";
    btn.addEventListener("pointerdown", (e) => createRipple(e, btn));
  });
}
attachRipple(keypadButtons);
attachRipple(allControlButtons);
attachRipple([callBtn]);

// ---------------------------------------------------------------------------
// DIAL PAD LOGIC
// ---------------------------------------------------------------------------

// Handle digit press
keypadButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const digit = btn.getAttribute("data-digit");
    // Limit length to avoid overflow (allow a bit more than the valid number)
    if (currentNumber.length < 15) {
      currentNumber += digit;
      updateNumberDisplay();
    }
  });
});

// Backspace
backspaceBtn.addEventListener("click", () => {
  currentNumber = currentNumber.slice(0, -1);
  updateNumberDisplay();
});

// Long-press backspace clears everything (common Android behavior)
let backspaceHoldTimer = null;
backspaceBtn.addEventListener("pointerdown", () => {
  backspaceHoldTimer = setTimeout(() => {
    currentNumber = "";
    updateNumberDisplay();
  }, 600);
});
backspaceBtn.addEventListener("pointerup", () => clearTimeout(backspaceHoldTimer));
backspaceBtn.addEventListener("pointerleave", () => clearTimeout(backspaceHoldTimer));

function updateNumberDisplay() {
  numberDisplay.value = currentNumber;
  backspaceBtn.classList.toggle("visible", currentNumber.length > 0);
  // Hide invalid message as soon as user edits the number again
  hideInvalidMessage();
}

function showInvalidMessage() {
  invalidMsg.classList.add("show");
  numberDisplay.parentElement.classList.add("shake");
  setTimeout(() => {
    numberDisplay.parentElement.classList.remove("shake");
  }, 450);
}

function hideInvalidMessage() {
  invalidMsg.classList.remove("show");
}

// ---------------------------------------------------------------------------
// CALL BUTTON LOGIC
// ---------------------------------------------------------------------------
callBtn.addEventListener("click", () => {
  if (currentNumber === VALID_NUMBER) {
    startCallFlow();
  } else {
    showInvalidMessage();
  }
});

// Allow pressing Enter on physical/desktop keyboards too
numberDisplay.addEventListener("keydown", (e) => {
  if (e.key === "Enter") callBtn.click();
});

// ---------------------------------------------------------------------------
// CALL FLOW
// ---------------------------------------------------------------------------
function startCallFlow() {
  isCallActive = true;

  // Switch to call screen
  switchScreen(callScreen);
  resetCallScreenState();

  // Step 1: Show "Calling..." and play outgoing ringtone
  callStatus.textContent = "Calling...";
  callStatus.classList.add("pulse-text");
  callStatus.classList.remove("connected");

  playRingtone();

  // Step 2: After CALLING_DURATION_MS, connect the call
  callingTimeout = setTimeout(() => {
    connectCall();
  }, CALLING_DURATION_MS);
}

function connectCall() {
  if (!isCallActive) return; // call may have been ended early

  // Stop the outgoing ringtone
  stopRingtone();

  // Update UI to "Connected"
  callStatus.textContent = "Connected";
  callStatus.classList.remove("pulse-text");
  callStatus.classList.add("connected");
  callScreen.classList.add("call-screen-connected");

  // Start the call timer
  startTimer();

  // Automatically play the uploaded conversation audio
  playCallAudio();
}

// ---------------------------------------------------------------------------
// AUDIO HANDLING
// ---------------------------------------------------------------------------
function playRingtone() {
  ringingAudio.currentTime = 0;
  ringingAudio.loop = true; // loop in case the ringtone file is shorter than 3s
  ringingAudio.play().catch((err) => {
    console.warn("Ringtone playback was blocked or failed:", err);
  });
}

function stopRingtone() {
  ringingAudio.pause();
  ringingAudio.currentTime = 0;
  ringingAudio.loop = false;
}

function playCallAudio() {
  callAudio.currentTime = 0;
  callAudio.play().catch((err) => {
    console.warn("Call audio playback was blocked or failed:", err);
  });

  // When the conversation audio finishes naturally, end the call
  callAudio.onended = () => {
    if (isCallActive) {
      endCall();
    }
  };
}

function stopCallAudio() {
  callAudio.pause();
  callAudio.currentTime = 0;
  callAudio.onended = null;
}

// ---------------------------------------------------------------------------
// CALL TIMER
// ---------------------------------------------------------------------------
function startTimer() {
  secondsElapsed = 0;
  callTimerEl.textContent = "00:00";
  callTimerEl.classList.add("visible");

  timerInterval = setInterval(() => {
    secondsElapsed++;
    callTimerEl.textContent = formatTime(secondsElapsed);
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const secs = (totalSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

// ---------------------------------------------------------------------------
// END CALL
// ---------------------------------------------------------------------------
endCallBtn.addEventListener("click", () => {
  endCall();
});

function endCall() {
  if (!isCallActive) return;
  isCallActive = false;

  // Stop everything immediately
  clearTimeout(callingTimeout);
  stopRingtone();
  stopCallAudio();
  stopTimer();

  // Show "Call Ended" overlay
  callEndedOverlay.classList.add("show");

  // Return to dial pad after a short delay
  setTimeout(() => {
    resetToDialer();
  }, CALL_ENDED_RETURN_DELAY_MS);
}

function resetToDialer() {
  callEndedOverlay.classList.remove("show");
  switchScreen(dialerScreen);

  // Reset dial pad state
  currentNumber = "";
  updateNumberDisplay();
  hideInvalidMessage();

  // Reset control button toggles (speaker/mute/etc.)
  allControlButtons.forEach((btn) => btn.classList.remove("toggled"));
}

function resetCallScreenState() {
  callTimerEl.classList.remove("visible");
  callTimerEl.textContent = "00:00";
  callScreen.classList.remove("call-screen-connected");
  callEndedOverlay.classList.remove("show");
}

// ---------------------------------------------------------------------------
// SCREEN SWITCHING
// ---------------------------------------------------------------------------
function switchScreen(targetScreen) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  targetScreen.classList.add("active");
}

// ---------------------------------------------------------------------------
// NON-FUNCTIONAL CONTROL BUTTONS (Speaker, Mute, Bluetooth, Keypad, Hold,
// Add Call, Video Call) - they only animate (toggle highlight) but perform
// no real action, as requested.
// ---------------------------------------------------------------------------
allControlButtons.forEach((btn) => {
  if (btn.id === "end-call-btn") return; // end call has real functionality above

  btn.addEventListener("click", () => {
    // Simple visual toggle animation only - no functional effect
    btn.classList.toggle("toggled");
  });
});
