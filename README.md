<div align="center">

# OpenCluely

**An AI desktop assistant with stealth-oriented window controls, screen-capture protection, and voice/screenshot assistance.**

OpenCluely provides an always-on-top overlay and AI response panel. It also changes app/process labels, applies screen-capture protection where supported, and includes click-through, opacity, and window-visibility controls. The exact behaviour and limitations are documented below.

<p>
  <a href="https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant/releases/latest"><img src="https://img.shields.io/github/v/release/Darshangowdac2005/OpenCluely-Interview-Assistant?style=for-the-badge&label=Latest&color=111111&labelColor=000000" alt="Latest release" /></a>
  <a href="https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant/releases"><img src="https://img.shields.io/github/downloads/Darshangowdac2005/OpenCluely-Interview-Assistant/total?style=for-the-badge&color=111111&labelColor=000000" alt="Downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-111111?style=for-the-badge&labelColor=000000" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux-111111?style=for-the-badge&labelColor=000000" alt="Platforms" />
</p>

<a href="https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant"><b>Repository</b></a> &nbsp;|&nbsp;
<a href="#download">Download</a> &nbsp;|&nbsp;
<a href="#quick-start">Quick start</a> &nbsp;|&nbsp;
<a href="#how-it-works">How it works</a>

</div>

## Demo

https://github.com/user-attachments/assets/896a7140-1e85-405d-bfbe-e05c9f3a816b

## What it is

OpenCluely is an open-source Electron desktop assistant for technical interview practice and software development. You can ask questions by voice or screenshot, then review AI-generated explanations in a floating response window or chat panel with code blocks and syntax highlighting.

The application also contains deliberate stealth-oriented desktop behaviour: generic app/process/window naming, taskbar-suppression flags, operating-system screen-capture protection, always-on-top windows, click-through interaction, configurable opacity, and an internal screen-sharing hide mode. These features are not the same as being undetectable, and some are platform-limited or not automatically triggered. See [Stealth and desktop-window behaviour](#stealth-and-desktop-window-behaviour) for the exact implementation and caveats.

The application is released under the MIT License. AI responses require a Google Gemini API key; provider usage limits or charges may apply.

## Highlights

- **Floating response window.** Keep AI explanations and formatted code available alongside your editor or practice material.
- **Fullscreen-friendly controls.** A global shortcut can bring the response window back above a fullscreen application.
- **Screen-capture protection.** The app requests OS-level capture exclusion for its windows on supported platforms; see the limitations below.
- **Window visibility controls.** Use global shortcuts or the app controls to show and hide its windows.
- **Stable toolbar controls.** The command bar no longer shows hover tooltips and now resets stale interaction locks so buttons keep working reliably over time.
- **Flexible local voice.** Choose manual start/stop capture or automatic voice-activity detection without fixed-timer sentence cuts.
- **Configurable streamed answers.** Route voice replies to chat, the floating overlay, or both.
- **Direct image analysis.** Screenshots go straight to Gemini for visual reasoning, with no slow OCR step in between.
- **Session memory.** The whole conversation is remembered, so follow-ups, edge cases, and optimizations keep their context.
- **Language aware.** Tailored answers for C++, C, Python, Java, and JavaScript.
- **No telemetry.** The app does not send usage analytics from the desktop client. AI and speech data handling depends on the providers configured below.
- **Cross platform.** Pre-built installers for Windows and Linux (.deb and AppImage). macOS runs from source in one command.

## Stealth and desktop-window behaviour

OpenCluely intentionally includes stealth-oriented window and application-identity behaviour. This section documents what the current source code does, rather than implying that the app is invisible or undetectable.

### 1. App, process, and window identity

- At startup, the app sets generic, operating-system-style names instead of consistently identifying every window as `OpenCluely`.
- The startup code uses platform-specific labels such as `Windows System Host` (Windows), `systemd` (Linux), and `System Preferences` (macOS), then applies the default **Terminal** app identity.
- The app includes identity presets named **Terminal**, **Activity Monitor**, and **System Settings**. Changing the preset updates the app/process label and the window titles; it also changes the icon where the platform supports it.
- The Windows packaged application uses the product/executable name `SystemHostSvc`. It also sets a Windows AppUserModelID based on the selected identity.

These are naming and presentation changes. They do not remove the running process or make it absent from Task Manager, process inspection, endpoint-security tools, or administrative monitoring.

### 2. Taskbar and Dock presentation

- Electron windows are created with `skipTaskbar` enabled, asking supported desktop environments not to show each overlay window as a normal taskbar entry.
- On macOS, the app updates its Dock icon and app name when an identity preset is applied. The current code should not be interpreted as guaranteeing that the app is absent from the Dock.
- On Windows and Linux, the selected icon is applied to supported auxiliary windows; the main frameless overlay and response window do not use the same icon-update path.

The exact appearance depends on the operating system, desktop environment, and Electron version.

### 3. Screen-capture protection

- When a window is created, the app calls Electron's `setContentProtection(true)` for that window.
- On Windows and macOS, Electron maps this to the platform's window-capture protection mechanisms. The intention is to exclude protected app windows from supported OS-level screen-capture paths.
- **Linux does not support this protection in the current implementation.** On Linux/X11 and Linux/Wayland, OpenCluely's overlay may appear in screenshots, recordings, or shared screens.

This is not a universal invisibility guarantee. Capture behaviour varies between applications and OS versions, and the feature does not guarantee protection from every recorder, camera, remote-desktop product, monitoring agent, or proctoring system.

### 4. Always-on-top and focus behaviour

- The toolbar and response windows are configured to stay above normal windows, including many fullscreen applications. Windows and macOS use elevated window levels where available.
- The main toolbar and response window are configured as non-focusable so interacting with them does not normally move keyboard focus away from the underlying application.
- The app's fullscreen-recovery shortcut can re-show the overlay and reapply always-on-top behaviour.

Always-on-top means the overlay remains visible to the local user; it is separate from screen-capture protection.

### 5. Click-through and opacity controls

- **Click-through (ghost mode):** when interaction is toggled off, the main overlay can ignore mouse events and forward them to the application underneath. The settings/onboarding and response windows retain the interaction they need for controls.
- **Opacity:** the main toolbar, chat, and response windows support opacity from 10% to 100%. The opacity shortcuts change the value in 10-point steps. The app does not set these windows to fully transparent through this control.
- **Visibility:** global shortcuts can hide/show the app windows or toggle the response window separately.

### 6. Screen-sharing hide mode: implementation status

The window manager contains an internal screen-sharing mode. When this mode is explicitly enabled by a caller, it hides the app's windows and moves them off-screen; when disabled, it can restore windows that were visible before the mode started.

**Important implementation caveat:** the current application code does not show an automatic integration that detects another app (such as Zoom, Google Meet, Teams, or OBS) starting a screen share and invokes this mode. The existing screen-capture availability check only tests whether Electron can enumerate screen/window capture sources; the source comments explicitly state that this check cannot tell whether another app is actively sharing. There is also no user-facing shortcut listed for enabling this internal mode. Therefore, the README does not claim that OpenCluely automatically hides itself whenever screen sharing begins.

### 7. Detectability and responsible use

These features change window presentation and request capture exclusion; they do not make OpenCluely undetectable. The process, installed files, application behaviour, network activity, and system-level events may still be visible to operating-system tools, security products, or assessment/proctoring software. Screen-capture protection is not a substitute for permission to use the app. Use it only where AI assistance and these window behaviours are allowed, and follow the rules of interviews, assessments, workplaces, and platforms.

## Download

Pre-built installers are published with every release. These links always point at the newest version.

| Platform | File | Notes |
|---|---|---|
| Windows | [Setup .exe](https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant/releases/latest) | NSIS installer. Adds a Start Menu shortcut. |
| Linux (Debian or Ubuntu) | [.deb](https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant/releases/latest) | Pulls system deps automatically (Python, ffmpeg, GTK). |
| Linux (universal) | [.AppImage](https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant/releases/latest) | No install. Run `chmod +x` then launch. |

> **macOS:** there is no pre-built download. The app is unsigned and un-notarized, so macOS Gatekeeper blocks it as "damaged and can't be opened." Run OpenCluely from source instead — see [Quick start](#quick-start). It is a one-line `./setup.sh` once Node.js is installed.

Every build is produced automatically on GitHub Actions and ships with SHA-256 checksums. Each release also lists the full set of commits it includes.

Visit the [GitHub Releases](https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant/releases) to download the latest installer directly.

## Quick start

If you would rather build from source, three steps are all it takes.

1. Clone the repository.

   ```bash
   git clone https://github.com/Darshangowdac2005/OpenCluely-Interview-Assistant.git
   cd OpenCluely-Interview-Assistant
   ```

2. Run the setup script.

   ```bash
   ./setup.sh
   ```

   The script installs Node dependencies, creates your `.env` from the example, sets up a local Whisper virtual environment, points the config at it, and launches the app.

3. Add your Gemini key.

   On first launch the Settings window opens automatically. Create an API key in [Google AI Studio](https://aistudio.google.com/app/apikey) and paste it in, or edit `.env` directly. Both work, and changes are picked up without a restart.

### Platform notes

- On Windows, use Git Bash (included with Git for Windows) or WSL to run `setup.sh`.
- On macOS and Linux, your normal terminal works.
- **macOS users must build from source** (steps above) — there is no pre-built `.dmg`. Because the app is unsigned, a downloaded build would be blocked by Gatekeeper as "damaged"; running from source avoids that entirely.
- No manual `npm` commands are needed. The script handles everything.

### Setup script options

```bash
./setup.sh --build                # Build a distributable for your OS
./setup.sh --ci                   # Use npm ci instead of npm install
./setup.sh --no-run               # Set up only, do not launch
./setup.sh --install-system-deps  # Install sox for the microphone (optional)
./setup.sh --skip-whisper         # Skip the local Whisper bootstrap
```

## Configuration

The setup script writes sensible defaults. A Gemini API key is needed for AI responses, but setup can finish without one; the first-run Settings window can be used to add it. Speech input is optional.

```bash
# Required for AI responses (not required just to complete setup)
GEMINI_API_KEY=your_gemini_api_key_here

# Optional speech provider. Pick one.
SPEECH_PROVIDER=whisper

# Azure option
AZURE_SPEECH_KEY=your_azure_speech_key
AZURE_SPEECH_REGION=your_region

# Local Whisper option
WHISPER_COMMAND=whisper
WHISPER_MODEL_DIR=.whisper-models
WHISPER_MODEL=small
WHISPER_LANGUAGE=auto
WHISPER_DEVICE=auto
WHISPER_PYTHON=
WHISPER_CAPTURE_MODE=vad
WHISPER_RESPONSE_TARGET=both
WHISPER_MANUAL_MAX_MS=90000
WHISPER_GPU_IDLE_MS=60000
```

Speech is optional. If no provider is configured, the microphone button hides itself across the app.

## Optional voice setup

You can use local Whisper for offline transcription or Azure Speech for a cloud option.

For local Whisper, `./setup.sh` handles the full setup. It creates `.venv-whisper`, installs `openai-whisper`, points `.env` at the virtual environment, creates `.whisper-models`, and runs a quick speech test. The app reads its own PCM WAV recordings directly; ffmpeg is only needed when transcribing other audio formats through the CLI fallback.

For Azure Speech, create a Speech resource in the [Azure Portal](https://portal.azure.com/), then add the key and region to `.env` with `SPEECH_PROVIDER=azure`.

## How it works

1. **Ask.** Use automatic pause detection, choose manual start/stop capture in Settings, or use the screenshot shortcut.
2. **Reason.** Gemini reads the audio or image with full conversation context and works toward a precise answer.
3. **Answer.** Voice responses stream to chat, the overlay, or both, according to Settings.

## Keyboard shortcuts

| Action | Shortcut | Description |
|---|---|---|
| Fullscreen Recovery | `Cmd/Ctrl + Shift + F` | Immediately force the overlay above any exclusive fullscreen app |
| Screenshot capture | `Cmd/Ctrl + Shift + S` | Capture the screen and analyze it with Gemini |
| Toggle speech | `Alt + R` | Start or stop voice recognition, if configured |
| Toggle visibility | `Cmd/Ctrl + Shift + V` | Show or hide all windows |
| Toggle AI response window | `Cmd/Ctrl + Shift + X` | Show or hide only the AI response window |
| Toggle interaction | `Cmd/Ctrl + Shift + I` or `Alt + A` | Enable or disable click through (ghost mode) |
| Increase opacity | `Alt + ]` or `Cmd/Ctrl + Shift + ]` | Increase toolbar brightness / opacity (+10%) |
| Decrease opacity | `Alt + [` or `Cmd/Ctrl + Shift + [` | Reduce app-window opacity by 10 points (minimum 10%) |
| Cycle coding language | `Alt + L` or `Cmd/Ctrl + Shift + L` | Cycle language (C++, C, Python, Java, JS) |
| Cycle interview skill | `Alt + K` or `Cmd/Ctrl + Shift + K` | Cycle skill (DSA, Aptitude, General) |
| Cycle layout view | `Cmd/Ctrl + Shift + M` | Cycle response layout (Split, Code only, Text only) |
| Open chat | `Cmd/Ctrl + Shift + C` | Open the interactive chat window |
| Settings | `Cmd/Ctrl + ,` | Open the settings panel |

## Project status

OpenCluely is under active development. The core is stable and improvements ship regularly.

### Done

- Configurable floating overlay with a draggable command bar and click-through interaction
- Stable toolbar behavior with hover text removed and stale click locks reset automatically
- Window visibility and capture-protection controls, subject to operating-system support
- Screenshot capture with direct Gemini analysis, no OCR step
- Configurable manual or VAD-driven voice capture
- Persistent local Whisper worker with optional CUDA acceleration and idle GPU release
- Configurable chat/overlay routing for streamed voice answers
- Whisper hallucination filter that drops phantom phrases on silence
- AI response window with markdown and syntax highlighting
- Global shortcuts for capture, visibility, interaction, chat, and settings
- Session memory and a full chat UI
- Language picker and a DSA skill prompt
- Optional Azure Speech and local Whisper, with an auto hiding mic button
- Multi-monitor and area capture support
- Window binding and positioning
- Settings for speech, overlay, visibility, and interaction behavior

### Planned

- Additional model backends alongside Gemini (OpenAI, Anthropic, and local models)
- Auto-typing of code snippets into editors and IDEs
- Export of conversation history to Markdown or PDF

## Troubleshooting

<details>
<summary>Setup issues</summary>

- **setup.sh will not run.** Make sure you are in the project folder (`cd OpenCluely-Interview-Assistant`) and that the script is executable (`chmod +x setup.sh`). On Windows, use Git Bash.
- **Setup stops with exit code 130.** That means Ctrl+C was pressed. Run `./setup.sh` again.
- **Node or npm not found.** Install Node.js 18 or newer from [nodejs.org](https://nodejs.org/), restart the terminal, and retry.

</details>

<details>
<summary>App issues</summary>

- **Overlay disappeared behind a fullscreen app (Windows).** Press `Ctrl + Shift + F`, or click the OpenCluely icon in your system tray to instantly force the overlay back to the top without exiting fullscreen.
- **Electron will not start or shows a blank window on Linux.** Try `npm run dev`, and make sure X11 or XWayland is available in headless setups.
- **macOS screen capture does not work.** Grant Screen Recording permission under System Settings, Privacy and Security, then relaunch the app.
- **Windows SmartScreen blocks the app.** Click More info, then Run anyway, or use `npm start` during development.
- **Microphone or voice not working.** Voice is optional. For Azure, add valid keys to `.env`. For Whisper, install `openai-whisper`, `ffmpeg`, and `sox`, then set `SPEECH_PROVIDER=whisper`.

</details>

<details>

<summary> Limitations </summary>

- **Capture protection is not supported on Linux.** OpenCluely calls Electron's `setContentProtection(true)` for its windows, but the API does not provide equivalent protection on Linux/X11 or Linux/Wayland. The overlay may therefore appear in screen recordings, screenshots, or shared screens on Linux.

</details>



## Privacy and responsible use

The desktop client does not send usage telemetry. Data processing depends on the providers you select:

- **AI responses:** Text prompts and screenshots you submit are sent to Google Gemini.
- **Local speech recognition:** When you use Whisper, transcription runs on your machine after you install the local Whisper dependencies.
- **Cloud speech recognition:** When you select Azure Speech, microphone audio is sent to Azure for transcription.

Review the relevant provider terms and avoid submitting passwords, API keys, confidential code, or personal information. OpenCluely is intended for learning, interview practice, and authorised development workflows. Always follow the rules of interviews, assessments, workplaces, and platforms where you use it.

## License

Released under the MIT License. See [LICENSE](LICENSE) for details.

## Acknowledgments

- Google Gemini for the AI reasoning
- Azure Speech and OpenAI Whisper for optional voice input
- Electron for the cross platform desktop runtime

<div align="center">

Built by [Darshangowdac2005](https://github.com/Darshangowdac2005). If OpenCluely helped you, consider giving it a star ⭐

</div>
