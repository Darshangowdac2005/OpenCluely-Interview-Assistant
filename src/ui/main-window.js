// Simple logger for renderer process
const logger = {
    info: (...args) => console.log('[MainWindowUI]', ...args),
    debug: (...args) => console.log('[MainWindowUI DEBUG]', ...args),
    error: (...args) => console.error('[MainWindowUI ERROR]', ...args),
    warn: (...args) => console.warn('[MainWindowUI WARN]', ...args)
};

class MainWindowUI {
    constructor() {
        this.isInteractive = false;
        this.isHidden = false;
        this.currentSkill = 'dsa'; // Default, will be updated from settings
        this.statusDot = null;
        this.skillIndicator = null;
        this.micButton = null;
        this.isRecording = false;
        this.speechAvailable = false; // track availability
        this._popoverHideTimeout = null;
        // Renderer-side audio capture state (used for Whisper on Windows)
        this._audioContext = null;
        this._mediaStream = null;
        this._loopbackStream = null;
        this._sysSource = null;
        this._scriptNode = null;
        this._silenceNode = null;
        this._captureInterval = null;
        // Guards to prevent double-fire / stuck state on rapid clicks.
        // These must be reset on pointer interruption as well; otherwise a blocked or
        // interrupted interaction can leave the toolbar locked in a non-responsive state.
        this._skillChangePending = false;
        this._micActionPending = false;
        this._captureActionPending = false;

        // Define available skills for navigation
        this.availableSkills = [
            'dsa',
            'aptitude',
            'general'
        ];

        this.init();
    }

    resetToolbarActionLocks() {
        this._skillChangePending = false;
        this._micActionPending = false;
        this._captureActionPending = false;
    }

    async init() {
        try {
            this.setupElements();
            this.setupEventListeners();

            // Load current skill from settings
            await this.loadCurrentSkill();

            // Load current interaction state
            await this.loadCurrentInteractionState();

            // Fetch speech availability
            await this.loadSpeechAvailability();

            this.updateSkillIndicator();
            this.updateAllElementStates(); // Update all elements with current state
            this.resizeWindowToContent();

            logger.info('Main window UI initialized', {
                component: 'MainWindowUI',
                skill: this.currentSkill,
                interactive: this.isInteractive
            });

            // Notify the main process that the overlay renderer is ready
            // so it can push the latest speech availability state.
            if (window.electronAPI && window.electronAPI.notifyMainWindowReady) {
                window.electronAPI.notifyMainWindowReady();
            }

        } catch (error) {
            logger.error('Failed to initialize main window UI', {
                component: 'MainWindowUI',
                error: error.message
            });
        }
    }

    async loadCurrentSkill() {
        try {
            if (window.electronAPI && window.electronAPI.getSettings) {
                const settings = await window.electronAPI.getSettings();
                if (settings && settings.activeSkill) {
                    this.currentSkill = settings.activeSkill;
                    logger.debug('Loaded current skill from settings', {
                        component: 'MainWindowUI',
                        skill: this.currentSkill
                    });
                }
            }
        } catch (error) {
            logger.warn('Failed to load current skill from settings', {
                component: 'MainWindowUI',
                error: error.message
            });
        }
    }

    async loadCurrentInteractionState() {
        try {
            // Request current interaction state from main process
            if (window.electronAPI && window.electronAPI.getWindowStats) {
                const stats = await window.electronAPI.getWindowStats();
                if (stats && typeof stats.isInteractive === 'boolean') {
                    this.isInteractive = stats.isInteractive;
                    logger.debug('Loaded current interaction state', {
                        component: 'MainWindowUI',
                        interactive: this.isInteractive
                    });
                }
            }
        } catch (error) {
            // If we can't get the state, assume non-interactive (safer default)
            this.isInteractive = false;
            logger.warn('Failed to load current interaction state, defaulting to non-interactive', {
                component: 'MainWindowUI',
                error: error.message
            });
        }
    }

    async loadSpeechAvailability() {
        try {
            if (window.electronAPI && window.electronAPI.getSpeechAvailability) {
                this.speechAvailable = await window.electronAPI.getSpeechAvailability();
                this.applyMicVisibility();
            }
        } catch (e) {
            this.speechAvailable = false;
            this.applyMicVisibility();
        }
    }

    applyMicVisibility() {
        if (this.micButton) {
            if (this.speechAvailable) {
                this.micButton.style.display = '';
            } else {
                this.micButton.style.display = 'none';
            }
            // Resize to reflect layout change
            setTimeout(() => this.resizeWindowToContent(), 50);
        }
    }

    updateAllElementStates() {
        // Update all interactive elements with current state
        this.updateStatusDot();
        this.updateSkillIndicatorState();
        this.updateMicButtonState();
        this.updateSettingsIndicatorState();
    }

    updateStatusDot() {
        if (this.statusDot) {
            logger.debug('Updating status dot', {
                component: 'MainWindowUI',
                isInteractive: this.isInteractive,
                currentClasses: this.statusDot.className
            });

            // Remove both classes first
            this.statusDot.classList.remove('interactive', 'non-interactive');

            // Add the appropriate class
            if (this.isInteractive) {
                this.statusDot.classList.add('interactive');
            } else {
                this.statusDot.classList.add('non-interactive');
            }

            logger.debug('Status dot updated', {
                component: 'MainWindowUI',
                interactive: this.isInteractive,
                newClasses: this.statusDot.className
            });
        } else {
            logger.error('Status dot element not found');
        }
    }

    updateSkillIndicatorState() {
        if (this.skillIndicator) {
            // Remove both classes first
            this.skillIndicator.classList.remove('interactive', 'non-interactive');

            // Add the appropriate class
            if (this.isInteractive) {
                this.skillIndicator.classList.add('interactive');
            } else {
                this.skillIndicator.classList.add('non-interactive');
            }

            logger.debug('Skill indicator state updated', {
                component: 'MainWindowUI',
                interactive: this.isInteractive,
                classes: this.skillIndicator.className
            });
        }
    }

    updateMicButtonState() {
        if (this.micButton) {
            // Also hide when unavailable
            this.applyMicVisibility();
            // Remove both classes first
            this.micButton.classList.remove('interactive', 'non-interactive');

            // Add the appropriate class
            if (this.isInteractive) {
                this.micButton.classList.add('interactive');
            } else {
                this.micButton.classList.add('non-interactive');
            }

            // Update button state
            this.micButton.disabled = !this.isInteractive;

            logger.debug('Mic button state updated', {
                component: 'MainWindowUI',
                interactive: this.isInteractive,
                disabled: !this.isInteractive
            });
        }
    }

    updateSettingsIndicatorState() {
        if (this.settingsIndicator) {
            // Remove both classes first
            this.settingsIndicator.classList.remove('interactive', 'non-interactive');

            // Add the appropriate class
            if (this.isInteractive) {
                this.settingsIndicator.classList.add('interactive');
            } else {
                this.settingsIndicator.classList.add('non-interactive');
            }

            logger.debug('Settings indicator state updated', {
                component: 'MainWindowUI',
                interactive: this.isInteractive
            });
        } else {
            logger.debug('Settings indicator not found, skipping state update');
        }
    }

    resizeWindowToContent() {
        // Wait for DOM to fully render
        setTimeout(() => {
            const commandTab = document.querySelector('.command-tab');
            if (commandTab && window.electronAPI && window.electronAPI.resizeWindow) {
                const rect = commandTab.getBoundingClientRect();
                const width = Math.ceil(rect.width);
                let height = Math.ceil(rect.height);

                // If shortcuts popover is visible, extend height to fit it
                if (this.shortcutsPopover && this.shortcutsPopover.classList.contains('is-open')) {
                    const popRect = this.shortcutsPopover.getBoundingClientRect();
                    // popover is positioned below the bar (top:36px), add that plus its height and a small margin
                    height = Math.max(height, Math.ceil(36 + popRect.height + 8));
                }

                logger.debug('Resizing window to content', {
                    width,
                    height,
                    component: 'MainWindowUI'
                });

                window.electronAPI.resizeWindow(width, height);
            }
        }, 100);
    }

    setupElements() {
        this.statusDot = document.getElementById('statusDot');
        this.skillIndicator = document.getElementById('skillIndicator');
        this.settingsIndicator = document.getElementById('settingsIndicator'); // Optional
        this.micButton = document.getElementById('micButton');
        this.infoButton = document.getElementById('infoButton');
        this.shortcutsPopover = document.getElementById('shortcutsPopover');

        // Screenshot button: use id if present, otherwise fallback to first .command-item
        this.screenshotButton = document.getElementById('captureButton') ||
            Array.from(document.querySelectorAll('.command-item')).find(el => !el.id);

        if (!this.statusDot || !this.skillIndicator || !this.micButton || !this.screenshotButton) {
            throw new Error('Required UI elements not found');
        }

        // Screenshot click handler
        this.screenshotButton.addEventListener('click', async () => {
            if (!this.isInteractive) return;
            if (this._captureActionPending) return; // prevent double-fire
            if (window.electronAPI && window.electronAPI.takeScreenshot) {
                this._captureActionPending = true;
                // Immediate visual pulse feedback
                this.screenshotButton.classList.add('active');
                setTimeout(() => {
                    if (this.screenshotButton) this.screenshotButton.classList.remove('active');
                }, 500);

                // Auto-safety timer: ensure flag is always cleared even if IPC hangs
                const safetyTimer = setTimeout(() => {
                    this._captureActionPending = false;
                }, 2000);

                try {
                    await window.electronAPI.takeScreenshot();
                } catch (err) {
                    logger.error('takeScreenshot failed', { error: err && err.message });
                } finally {
                    clearTimeout(safetyTimer);
                    setTimeout(() => { this._captureActionPending = false; }, 600);
                }
            }
        });
        this.screenshotButton.addEventListener('pointerup', () => this.resetToolbarActionLocks());

        // Right-click on camera button = instant emergency unlock / reset
        this.screenshotButton.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (window.electronAPI && window.electronAPI.resetCaptureLocks) {
                window.electronAPI.resetCaptureLocks();
            } else {
                this.handleCaptureLockReset();
            }
        });

        // Skill indicator click handler — cycles to next skill
        this.skillIndicator.addEventListener('click', () => {
            if (!this.isInteractive) return;
            if (this._skillChangePending) return; // prevent rapid double-click
            const idx = this.availableSkills.indexOf(this.currentSkill);
            const nextSkill = this.availableSkills[(idx + 1) % this.availableSkills.length];
            this._skillChangePending = true;
            if (window.electronAPI && window.electronAPI.updateActiveSkill) {
                window.electronAPI.updateActiveSkill(nextSkill).then(() => {
                    this.handleSkillActivated(nextSkill);
                }).catch(err => {
                    logger.error('updateActiveSkill IPC failed', { error: err && err.message });
                    // Still update UI so it doesn't appear stuck
                    this.handleSkillActivated(nextSkill);
                }).finally(() => {
                    setTimeout(() => { this._skillChangePending = false; }, 400);
                });
            } else {
                this.handleSkillActivated(nextSkill);
                setTimeout(() => { this._skillChangePending = false; }, 400);
            }
        });
        this.skillIndicator.addEventListener('pointerup', () => this.resetToolbarActionLocks());

        // Check for required elements (settingsIndicator is optional)
        if (this.settingsIndicator) {
            this.settingsIndicator.addEventListener('click', () => {
                if (this.isInteractive) {
                    this.showSettingsMenu();
                }
            });
        }

        // Add click handler for microphone
        this.micButton.addEventListener('click', async () => {
            if (!this.isInteractive) return;
            if (this._micActionPending) return; // prevent double-fire while IPC in flight
            // Always refresh speech availability before acting so stale state can't block
            if (!this.speechAvailable) {
                await this.loadSpeechAvailability();
            }
            if (!this.speechAvailable) {
                logger.warn('Mic clicked but speech recognition is not available', {
                    component: 'MainWindowUI'
                });
                return;
            }
            this._micActionPending = true;
            try {
                if (this.isRecording) {
                    await window.electronAPI.stopSpeechRecognition();
                } else {
                    await window.electronAPI.startSpeechRecognition();
                }
            } catch (error) {
                logger.error('Speech recognition toggle failed', {
                    component: 'MainWindowUI',
                    error: error.message
                });
                this.isRecording = false;
                this.updateMicButtonState();
            } finally {
                // Release lock after a short delay so rapid double-click is prevented
                setTimeout(() => { this._micActionPending = false; }, 600);
            }
        });
        this.micButton.addEventListener('pointerup', () => this.resetToolbarActionLocks());

        // Language cycler (replaces native <select>)
        this.languageCycler = document.getElementById('codingLanguage');
        this._languages = ['cpp', 'c', 'python', 'java', 'javascript'];
        this._languageLabels = { cpp: 'C++', c: 'C', python: 'Python', java: 'Java', javascript: 'JS' };
        this._currentLangIndex = 0; // default C++

        // Also handle clicks on the parent #languageSelector div (icon area)
        const langSelectorDiv = document.getElementById('languageSelector');
        if (langSelectorDiv) {
            langSelectorDiv.addEventListener('click', (e) => {
                // If click is on the cycler span itself it will be handled below;
                // only handle clicks that land on the icon or container
                if (e.target === this.languageCycler || e.target.closest('.lang-cycler')) return;
                if (!this.isInteractive) return;
                // Programmatically trigger the cycler
                this.languageCycler && this.languageCycler.dispatchEvent(new MouseEvent('click', { bubbles: false }));
            });
        }

        if (this.languageCycler) {
            // Load saved language
            if (window.electronAPI && window.electronAPI.getSettings) {
                window.electronAPI.getSettings().then(settings => {
                    const saved = (settings && settings.codingLanguage) ? settings.codingLanguage : 'cpp';
                    const idx = this._languages.indexOf(saved);
                    this._currentLangIndex = idx >= 0 ? idx : 0;
                    this._updateLanguageCycler();
                }).catch(() => {
                    this._currentLangIndex = 0;
                    this._updateLanguageCycler();
                });
            } else {
                this._updateLanguageCycler();
            }

            // Click cycles forward — debounced to prevent stuck state on rapid clicks
            let _langChangePending = false;
            this.languageCycler.addEventListener('click', async () => {
                if (!this.isInteractive) return;
                if (_langChangePending) return;
                _langChangePending = true;
                try {
                    this._currentLangIndex = (this._currentLangIndex + 1) % this._languages.length;
                    this._updateLanguageCycler();
                    const lang = this._languages[this._currentLangIndex];
                    if (window.electronAPI && window.electronAPI.saveSettings) {
                        await window.electronAPI.saveSettings({ codingLanguage: lang });
                    }
                    setTimeout(() => this.resizeWindowToContent(), 50);
                } catch (err) {
                    logger.error('Failed to save coding language', { error: err && err.message });
                } finally {
                    setTimeout(() => { _langChangePending = false; }, 300);
                }
            });
        }

        // Info button / shortcuts popover
        if (this.infoButton && this.shortcutsPopover) {
            this.infoButton.addEventListener('click', (e) => {
                if (!this.isInteractive) return;
                e.stopPropagation();
                this.toggleShortcutsPopover();
            });

            // Show only on click; hover should not reveal the toolbar help text.
            // This avoids accidental popover flicker and keeps the toolbar quiet.

            // Close on outside click
            document.addEventListener('click', (e) => {
                if (!this.shortcutsPopover) return;
                const isClickInside = this.shortcutsPopover.contains(e.target) || this.infoButton.contains(e.target);
                if (!isClickInside && this.shortcutsPopover.classList.contains('is-open')) {
                    this.hideShortcutsPopover();
                }
            });

            // Close on Escape
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.shortcutsPopover && this.shortcutsPopover.classList.contains('is-open')) {
                    this.hideShortcutsPopover();
                }
            });
        }

        // ── IPC-based drag ───────────────────────────────────────────────────
        // Move the toolbar through the main process without DOM pointer capture.
        // On Windows with focusable: false (WS_EX_NOACTIVATE), setPointerCapture
        // triggers WM_CAPTURECHANGED during SetWindowPos which breaks Chromium's
        // pointer dispatcher and leaves all toolbar buttons unclickable.
        const commandTab = document.querySelector('.command-tab');
        if (commandTab) {
            let dragging = false;
            let pendingDrag = false;
            let dragStartX = 0, dragStartY = 0;
            let lastMoveTime = 0;

            const isToolbarControl = (target) => {
                if (!target) return false;
                const node = target.nodeType === 1 ? target : target.parentElement;
                if (!node) return false;
                return Boolean(
                    node.closest('.command-item, .lang-cycler, .opacity-control, .shortcuts-popover, input, button, a, [role="button"]')
                );
            };

            const stopDragging = () => {
                pendingDrag = false;
                if (dragging) {
                    dragging = false;
                    commandTab.style.cursor = 'grab';
                }
            };

            commandTab.addEventListener('pointerdown', (e) => {
                if (e.button !== 0) return;
                const target = e.target;
                if (isToolbarControl(target)) {
                    stopDragging();
                    return;
                }
                // Surface clicked: record position for potential drag.
                // Do NOT capture pointer or preventDefault so buttons and DOM stay responsive.
                pendingDrag = true;
                dragging = false;
                dragStartX = e.screenX;
                dragStartY = e.screenY;
                lastMoveTime = 0;
            });

            window.addEventListener('pointermove', (e) => {
                if (!pendingDrag && !dragging) return;

                // Safety: if mouse button was released outside the window
                if (e.isTrusted && e.buttons === 0) {
                    stopDragging();
                    return;
                }

                // Threshold check: only initiate drag if pointer moved at least 3 pixels
                if (pendingDrag && !dragging) {
                    const dist = Math.hypot(e.screenX - dragStartX, e.screenY - dragStartY);
                    if (dist >= 3) {
                        dragging = true;
                        commandTab.style.cursor = 'grabbing';
                    } else {
                        return;
                    }
                }

                if (dragging) {
                    const now = Date.now();
                    if (now - lastMoveTime < 16) return; // ~60fps throttle
                    lastMoveTime = now;
                    const deltaX = e.screenX - dragStartX;
                    const deltaY = e.screenY - dragStartY;
                    dragStartX = e.screenX;
                    dragStartY = e.screenY;
                    if (window.electronAPI && window.electronAPI.moveWindow) {
                        window.electronAPI.moveWindow(deltaX, deltaY);
                    }
                }
            });

            window.addEventListener('pointerup', stopDragging);
            window.addEventListener('pointercancel', stopDragging);
            window.addEventListener('blur', stopDragging);
        }

        // ── Opacity / Transparency slider ─────────────────────────────────────
        const opacityControl = document.getElementById('opacityControl');
        const opacitySlider = document.getElementById('opacitySlider');
        if (opacityControl && opacitySlider) {
            // Load saved opacity
            if (window.electronAPI && window.electronAPI.getSettings) {
                window.electronAPI.getSettings().then(s => {
                    const saved = s && s.windowOpacity ? s.windowOpacity : 1.0;
                    opacitySlider.value = Math.round(saved * 100);
                }).catch(() => { });
            }

            // Toggle slider visibility on icon click
            opacityControl.querySelector('i').addEventListener('click', (e) => {
                if (!this.isInteractive) return;
                e.stopPropagation();
                opacityControl.classList.toggle('expanded');
                if (opacityControl.classList.contains('expanded')) {
                    setTimeout(() => this.resizeWindowToContent(), 50);
                }
            });

            // Apply opacity live as slider moves
            opacitySlider.addEventListener('input', (e) => {
                const val = parseInt(e.target.value, 10) / 100;
                if (window.electronAPI && window.electronAPI.setWindowOpacity) {
                    window.electronAPI.setWindowOpacity(val);
                }
                if (window.electronAPI && window.electronAPI.saveSettings) {
                    window.electronAPI.saveSettings({ windowOpacity: val });
                }
            });

            // Collapse slider when clicking elsewhere
            document.addEventListener('click', (ev) => {
                if (!opacityControl.contains(ev.target)) {
                    opacityControl.classList.remove('expanded');
                    setTimeout(() => this.resizeWindowToContent(), 50);
                }
            });

            // Initialize slider value from current settings
            if (window.electronAPI && window.electronAPI.getSettings) {
                window.electronAPI.getSettings().then(settings => {
                    if (settings && settings.windowOpacity !== undefined) {
                        const pct = Math.round(parseFloat(settings.windowOpacity) * 100);
                        if (!isNaN(pct)) opacitySlider.value = pct;
                    }
                }).catch(() => { });
            }
        }
    }

    setupEventListeners() {
        // Prevent default mousedown to stop focus stealing, while keeping telemetry and
        // click events intact for actual toolbar controls. The prior class-only check was
        // too brittle for nested icon/span targets, so every real control is now detected
        // by walking up to the nearest interactive ancestor.
        const isToolbarInteractiveTarget = (target) => {
            if (!target) return false;
            const node = target.nodeType === 1 ? target : target.parentElement;
            if (!node) return false;
            return Boolean(
                node.closest('.command-item, .lang-cycler, .opacity-control, .shortcuts-popover, .status-dot, input, button, a, [role="button"]')
            );
        };

        document.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            const tag = e.target && e.target.tagName;
            if (tag === 'INPUT' || tag === 'A' || isToolbarInteractiveTarget(e.target)) return;
            e.preventDefault();
        });

        document.addEventListener('pointerup', () => this.resetToolbarActionLocks());
        document.addEventListener('pointercancel', () => this.resetToolbarActionLocks());
        window.addEventListener('blur', () => this.resetToolbarActionLocks());

        if (window.electronAPI) {
            // Fix interaction mode change listener
            window.electronAPI.onInteractionModeChanged((event, interactive) => {
                logger.debug('Interaction mode changed received:', interactive);
                this.handleInteractionModeChanged(interactive);
            });

            window.electronAPI.onRecordingStarted(() => {
                this.handleRecordingStarted();
            });

            window.electronAPI.onRecordingStopped(() => {
                this.handleRecordingStopped();
            });

            window.electronAPI.onSkillChanged((event, data) => {
                if (data && data.skill) {
                    this.handleSkillChanged(data);
                }
            });

            window.electronAPI.onSpeechAvailability((event, data) => {
                this.speechAvailable = !!(data && data.available);
                this.applyMicVisibility();
            });

            // Listen for coding language changes from other windows
            window.electronAPI.onCodingLanguageChanged((event, data) => {
                if (data && data.language && this.languageCycler) {
                    const idx = this._languages ? this._languages.indexOf(data.language) : -1;
                    if (idx >= 0) {
                        this._currentLangIndex = idx;
                        this._updateLanguageCycler();
                    }
                    logger.debug('Language updated from other window', {
                        component: 'MainWindowUI',
                        language: data.language
                    });
                }
            });

            // Listen for main window shown event to refresh speech availability
            window.electronAPI.onMainWindowShown(() => {
                logger.debug('Main window shown - refreshing speech availability', {
                    component: 'MainWindowUI'
                });
                this.loadSpeechAvailability();
            });

            // Listen for opacity changes from shortcuts or settings window
            if (window.electronAPI.onOpacityChanged) {
                window.electronAPI.onOpacityChanged((event, data) => {
                    if (data && typeof data.opacity === 'number') {
                        const slider = document.getElementById('opacitySlider');
                        if (slider) {
                            slider.value = Math.round(data.opacity * 100);
                        }
                    }
                });
            }

            // Keyboard shortcuts (when window or document has focus)
            document.addEventListener('keydown', (e) => {
                // Speech recognition shortcut: Alt+R
                if (e.altKey && (e.key === 'r' || e.key === 'R') && this.isInteractive) {
                    e.preventDefault();
                    if (!this.speechAvailable) return;
                    if (this.isRecording) {
                        window.electronAPI.stopSpeechRecognition();
                    } else {
                        window.electronAPI.startSpeechRecognition();
                    }
                }

                // Opacity shortcuts: Alt+] (increase), Alt+[ (decrease)
                if (e.altKey && (e.key === ']' || e.key === '[')) {
                    e.preventDefault();
                    const delta = e.key === ']' ? 0.1 : -0.1;
                    const slider = document.getElementById('opacitySlider');
                    const cur = slider ? parseInt(slider.value, 10) / 100 : 1.0;
                    const next = Math.max(0.1, Math.min(1.0, Math.round((cur + delta) * 10) / 10));
                    if (slider) slider.value = Math.round(next * 100);
                    if (window.electronAPI && window.electronAPI.setWindowOpacity) {
                        window.electronAPI.setWindowOpacity(next);
                    }
                    if (window.electronAPI && window.electronAPI.saveSettings) {
                        window.electronAPI.saveSettings({ windowOpacity: next });
                    }
                }

                // Language cycling shortcut: Alt+L
                if (e.altKey && (e.key === 'l' || e.key === 'L') && this.isInteractive) {
                    e.preventDefault();
                    if (this.languageCycler) this.languageCycler.click();
                }

                // Skill cycling shortcut: Alt+K
                if (e.altKey && (e.key === 'k' || e.key === 'K') && this.isInteractive) {
                    e.preventDefault();
                    if (this.skillIndicator) this.skillIndicator.click();
                }

                // Screenshot shortcut fallback: Ctrl/Cmd + Shift + S
                if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 's' || e.key === 'S')) {
                    e.preventDefault();
                    if (this.screenshotButton) this.screenshotButton.click();
                }

                // Emergency capture reset shortcuts fallback: Ctrl/Cmd + Alt + S or Ctrl/Cmd + Shift + R
                if (((e.ctrlKey || e.metaKey) && e.altKey && (e.key === 's' || e.key === 'S')) ||
                    ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'r' || e.key === 'R'))) {
                    e.preventDefault();
                    if (window.electronAPI && window.electronAPI.resetCaptureLocks) {
                        window.electronAPI.resetCaptureLocks();
                    } else {
                        this.handleCaptureLockReset();
                    }
                }
            });

            // Listen for emergency capture lock reset broadcast from main process
            if (window.electronAPI.onCaptureLockReset) {
                window.electronAPI.onCaptureLockReset(() => {
                    this.handleCaptureLockReset();
                });
            }
        }

        // Also listen via the api interface for backup
        if (window.api) {

            window.api.receive('interaction-mode-changed', (interactive) => {
                logger.debug('Interaction mode changed via api:', interactive);
                this.handleInteractionModeChanged(interactive);
            });

            window.api.receive('skill-updated', (data) => {
                logger.info('Skill updated event received from main process:', data);
                if (data && data.skill) {
                    this.handleSkillChanged(data);
                } else if (typeof data === 'string') {
                    // Handle case where skill is passed directly as string
                    this.handleSkillChanged({ skill: data });
                } else {
                    logger.warn('Skill updated event received but no skill data found:', data);
                }
            });

            // Listen for skill updates from settings window  
            window.api.receive('update-skill', (skill) => {
                logger.info('Direct skill update received from settings:', skill);
                this.handleSkillChanged({ skill: skill });
            });
        } else {
            logger.error('window.api not available - event listeners not set up!');
        }

        // Keyboard shortcuts
        this.setupKeyboardShortcuts();

        // Settings shortcut
        this.setupSettingsShortcut();
    }

    handleLLMResponse(data) {
        const skill = data.skill || data.metadata?.skill || 'General';
        const skillNames = {
            'dsa': 'DSA',
            'aptitude': 'Aptitude',
            'general': 'General',
            'behavioral': 'Behavioral',
            'sales': 'Sales',
            'presentation': 'Presentation',
            'data-science': 'Data Science',
            'programming': 'Programming',
            'devops': 'DevOps',
            'system-design': 'System Design',
            'negotiation': 'Negotiation'
        };

        const displaySkill = skillNames[skill] || skill.toUpperCase();

        logger.info('LLM response received', {
            component: 'MainWindowUI',
            skill: skill,
            displaySkill: displaySkill
        });
    }

    handleLLMError(data) {
        logger.error('LLM error received', {
            component: 'MainWindowUI',
            error: data.error
        });
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            if (e.metaKey && e.key === '\\') {
                this.isHidden = !this.isHidden;
                if (this.isHidden) {
                    this.showHiddenIndicator();
                }
            }

            // Handle Cmd + Arrow keys based on interaction mode
            if (e.metaKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();

                if (this.isInteractive) {
                    // Interactive mode: Cmd + Up/Down for skill navigation
                    if (e.key === 'ArrowUp') {
                        this.navigateSkill(-1); // Previous skill
                    } else if (e.key === 'ArrowDown') {
                        this.navigateSkill(1); // Next skill
                    } else {
                    }
                    // Left/Right arrows do nothing in interactive mode
                } else {
                    // Non-interactive mode: Cmd + Arrow keys for window movement
                    this.moveWindow(e.key);
                }
            }

            // Alt+A is handled globally by the main process
            // No need to handle it here since it needs to work even when windows are non-interactive
        });
    }

    handleCaptureLockReset() {
        this.resetToolbarActionLocks();
        logger.info('Capture lock reset: toolbar action locks cleared', {
            component: 'MainWindowUI'
        });
        if (this.screenshotButton) {
            // Flash active green to indicate unlocked state
            this.screenshotButton.classList.add('active');
            setTimeout(() => {
                if (this.screenshotButton) this.screenshotButton.classList.remove('active');
            }, 600);
        }
    }

    handleInteractionModeChanged(interactive) {
        logger.info('Handling interaction mode change', {
            component: 'MainWindowUI',
            newState: interactive,
            previousState: this.isInteractive
        });

        // Update the internal state
        this.isInteractive = interactive;

        // Update all UI elements to reflect the new state
        this.updateAllElementStates();

        // Auto-hide popover when leaving interactive mode
        if (!this.isInteractive && this.shortcutsPopover && this.shortcutsPopover.style.display !== 'none') {
            this.hideShortcutsPopover();
        }

        // Update skill indicator tooltip
        this.updateSkillIndicator();

        logger.info('Interaction mode change completed', {
            component: 'MainWindowUI',
            interactive: this.isInteractive,
            statusDotClass: this.statusDot ? this.statusDot.className : 'not found',
            skillIndicatorClass: this.skillIndicator ? this.skillIndicator.className : 'not found'
        });
    }

    handleSkillChanged(data) {
        const oldSkill = this.currentSkill;
        this.currentSkill = data.skill;

        logger.info('Handling skill change', {
            component: 'MainWindowUI',
            oldSkill: oldSkill,
            newSkill: data.skill,
            skillIndicatorExists: !!this.skillIndicator
        });

        this.updateSkillIndicator();

        logger.info('Skill changed successfully', {
            component: 'MainWindowUI',
            skill: data.skill
        });
    }

    handleSkillActivated(skillName) {
        this.currentSkill = skillName;
        this.updateSkillIndicator();

        logger.info('Skill activated', {
            component: 'MainWindowUI',
            skill: skillName
        });
    }

    handleScreenshotRequest() {
        logger.debug('Screenshot request received', { component: 'MainWindowUI' });
    }

    handleRecordingStarted() {
        this.isRecording = true;
        if (this.micButton) {
            this.micButton.classList.add('recording');
        }
        // On Windows and macOS, Whisper audio is captured here in the renderer
        // (Web Audio API) rather than the main process: Windows lacks sox/rec/
        // arecord, and macOS avoids an unbundled Homebrew `sox`. Must match the
        // main process's useRendererCapture gate (speech.service.js). Linux uses
        // the native recorder. navigator.userAgentData is preferred when present
        // since navigator.platform is deprecated.
        const platform = (typeof navigator !== 'undefined' &&
            ((navigator.userAgentData && navigator.userAgentData.platform) ||
                navigator.platform || '')).toLowerCase();
        const useRendererCapture = platform.includes('win') || platform.includes('mac');
        if (useRendererCapture) {
            this._startRendererAudioCapture();
        }
        logger.debug('Recording started', { component: 'MainWindowUI' });
    }

    handleRecordingStopped() {
        this.isRecording = false;
        if (this.micButton) {
            this.micButton.classList.remove('recording');
        }
        this._stopRendererAudioCapture();
        logger.debug('Recording stopped', { component: 'MainWindowUI' });
    }

    /**
     * Resample a Float32Array from inputSampleRate down/up to 16000Hz
     * and convert directly to a 16-bit signed PCM ArrayBuffer.
     * Compatible with Whisper and Azure Speech expectations.
     */
    _resampleTo16kPcm(inputData, inputSampleRate) {
        const targetSampleRate = 16000;
        let samples;
        if (!inputSampleRate || inputSampleRate === targetSampleRate) {
            samples = inputData;
        } else {
            const ratio = inputSampleRate / targetSampleRate;
            const newLength = Math.round(inputData.length / ratio);
            samples = new Float32Array(newLength);
            let offsetResult = 0;
            let offsetBuffer = 0;
            while (offsetResult < samples.length) {
                const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
                let accum = 0;
                let count = 0;
                for (let i = offsetBuffer; i < nextOffsetBuffer && i < inputData.length; i++) {
                    accum += inputData[i];
                    count++;
                }
                samples[offsetResult] = count > 0 ? (accum / count) : inputData[offsetBuffer];
                offsetResult++;
                offsetBuffer = nextOffsetBuffer;
            }
        }

        const pcm16 = new Int16Array(samples.length);
        for (let i = 0; i < samples.length; i++) {
            // Apply a slight gain boost (1.3x) for headset/earphone mics which often have low analog levels
            const boosted = samples[i] * 1.3;
            const s = Math.max(-1, Math.min(1, boosted));
            pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }
        return pcm16.buffer;
    }

    /**
     * Capture microphone audio in the renderer using the Web Audio API.
     * Built to support external headphones, earphones, Bluetooth headsets,
     * and USB devices with varying hardware sample rates (44.1kHz, 48kHz, etc.).
     * Also captures system loopback audio so interviewer questions playing
     * into earphones/headphones are captured directly.
     */
    async _startRendererAudioCapture() {
        try {
            this._stopRendererAudioCapture();

            // 1. Capture Microphone Audio (with resilient fallback)
            let stream;
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        echoCancellation: false, // Prevent aggressive AEC muting on headsets
                        noiseSuppression: true,
                        autoGainControl: true
                    }
                });
            } catch (err) {
                logger.warn('getUserMedia with enhanced constraints failed, falling back to basic audio', {
                    component: 'MainWindowUI',
                    error: err.message
                });
                stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            }
            this._mediaStream = stream;

            // 2. Capture System Audio Loopback (interviewer voice / laptop sound playing in earphones)
            let loopbackStream = null;
            try {
                if (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
                    loopbackStream = await navigator.mediaDevices.getDisplayMedia({
                        audio: true,
                        video: {
                            width: { max: 1 },
                            height: { max: 1 },
                            frameRate: { max: 1 }
                        }
                    });
                    // Video track is kept alive during the recording session without rendering (0 CPU)
                    // so Chromium doesn't kill the loopback audio session. It is stopped in _stopRendererAudioCapture.
                }
            } catch (loopbackErr) {
                logger.debug('System audio loopback capture not active or unsupported', {
                    component: 'MainWindowUI',
                    error: loopbackErr.message
                });
                loopbackStream = null;
            }
            this._loopbackStream = loopbackStream;

            // 3. Resilient AudioContext creation
            let audioContext;
            try {
                audioContext = new (window.AudioContext || window.webkitAudioContext)({
                    sampleRate: 16000
                });
            } catch (_) {
                logger.info('AudioContext 16kHz rejected by hardware, falling back to native hardware sample rate', {
                    component: 'MainWindowUI'
                });
                audioContext = new (window.AudioContext || window.webkitAudioContext)();
            }
            this._audioContext = audioContext;

            // Ensure AudioContext is running if browser suspended it
            if (audioContext.state === 'suspended') {
                await audioContext.resume();
            }

            const inputSampleRate = audioContext.sampleRate;
            const bufferSize = 4096;
            const scriptNode = audioContext.createScriptProcessor(bufferSize, 1, 1);
            this._scriptNode = scriptNode;

            // Connect Microphone source to processor
            const micSource = audioContext.createMediaStreamSource(stream);
            micSource.connect(scriptNode);

            // Connect System Audio loopback source to processor if available
            if (loopbackStream && loopbackStream.getAudioTracks().length > 0) {
                try {
                    const loopbackTrack = loopbackStream.getAudioTracks()[0];
                    const sysSource = audioContext.createMediaStreamSource(new MediaStream([loopbackTrack]));
                    this._sysSource = sysSource;
                    sysSource.connect(scriptNode);
                    logger.info('System audio loopback connected to audio pipeline', {
                        component: 'MainWindowUI'
                    });
                } catch (sysErr) {
                    logger.warn('Failed to connect loopback source', {
                        component: 'MainWindowUI',
                        error: sysErr.message
                    });
                }
            }

            scriptNode.onaudioprocess = (event) => {
                if (!this.isRecording || !window.electronAPI || !window.electronAPI.sendAudioChunk) {
                    return;
                }
                const inputData = event.inputBuffer.getChannelData(0);
                const pcmBuffer = this._resampleTo16kPcm(inputData, inputSampleRate);
                window.electronAPI.sendAudioChunk(pcmBuffer);
            };

            // Terminate through a zero-gain node instead of directly to destination.
            // This keeps the Web Audio processor active without echoing mic sound
            // into headphones or triggering acoustic echo cancellation suppression.
            const silenceNode = audioContext.createGain();
            silenceNode.gain.value = 0;
            this._silenceNode = silenceNode;

            scriptNode.connect(silenceNode);
            silenceNode.connect(audioContext.destination);

            logger.info('Renderer audio capture started successfully', {
                component: 'MainWindowUI',
                hardwareSampleRate: inputSampleRate,
                targetSampleRate: 16000,
                hasLoopback: !!(loopbackStream && loopbackStream.getAudioTracks().length > 0)
            });
        } catch (error) {
            logger.error('Failed to start renderer audio capture', {
                component: 'MainWindowUI',
                error: error.message
            });
            // Notify main process so it can stop the recording state
            try {
                await window.electronAPI.stopSpeechRecognition();
            } catch (_) { /* ignore */ }
        }
    }

    _stopRendererAudioCapture() {
        try {
            if (this._scriptNode) {
                this._scriptNode.disconnect();
                this._scriptNode.onaudioprocess = null;
                this._scriptNode = null;
            }
            if (this._sysSource) {
                this._sysSource.disconnect();
                this._sysSource = null;
            }
            if (this._silenceNode) {
                this._silenceNode.disconnect();
                this._silenceNode = null;
            }
            if (this._mediaStream) {
                this._mediaStream.getTracks().forEach((track) => track.stop());
                this._mediaStream = null;
            }
            if (this._loopbackStream) {
                this._loopbackStream.getTracks().forEach((track) => track.stop());
                this._loopbackStream = null;
            }
            if (this._audioContext) {
                this._audioContext.close().catch(() => { });
                this._audioContext = null;
            }
            if (this._captureInterval) {
                clearInterval(this._captureInterval);
                this._captureInterval = null;
            }
        } catch (error) {
            logger.error('Error stopping renderer audio capture', {
                component: 'MainWindowUI',
                error: error.message
            });
        }
    }

    /**
     * Update the language cycler span text to match the current selection.
     * Called after index changes so the DOM always reflects state.
     */
    _updateLanguageCycler() {
        if (!this.languageCycler || !this._languages || !this._languageLabels) return;
        const lang = this._languages[this._currentLangIndex] || 'cpp';
        this.languageCycler.textContent = this._languageLabels[lang] || lang.toUpperCase();
        this.languageCycler.dataset.lang = lang;
    }

    updateSkillIndicator() {
        const skillNames = {
            'dsa': 'DSA',
            'aptitude': 'Aptitude',
            'general': 'General',
            'behavioral': 'Behavioral',
            'sales': 'Sales',
            'presentation': 'Presentation',
            'data-science': 'Data Science',
            'programming': 'Programming',
            'devops': 'DevOps',
            'system-design': 'System Design',
            'negotiation': 'Negotiation'
        };

        logger.info('Updating skill indicator', {
            component: 'MainWindowUI',
            currentSkill: this.currentSkill,
            skillIndicatorExists: !!this.skillIndicator
        });

        if (!this.skillIndicator) {
            logger.error('Skill indicator element not found!');
            return;
        }

        const skillName = skillNames[this.currentSkill] || this.currentSkill.toUpperCase();
        const skillSpan = this.skillIndicator.querySelector('span');

        logger.info('Looking for skill span element', {
            component: 'MainWindowUI',
            spanExists: !!skillSpan,
            skillName: skillName
        });

        if (skillSpan) {
            const oldText = skillSpan.textContent;
            skillSpan.textContent = skillName;

            this.skillIndicator.removeAttribute('title');

            // Show language selector only for DSA (the only code-based skill)
            const langSelectorDiv = document.getElementById('languageSelector');
            const langSeparator = langSelectorDiv && langSelectorDiv.previousElementSibling;
            const showLang = this.currentSkill === 'dsa';
            if (langSelectorDiv) {
                langSelectorDiv.style.display = showLang ? '' : 'none';
            }
            if (langSeparator && langSeparator.classList.contains('command-separator')) {
                langSeparator.style.display = showLang ? '' : 'none';
            }

            // Add visual feedback for skill change
            this.animateSkillChange();

            logger.info('Skill indicator updated successfully', {
                component: 'MainWindowUI',
                oldText: oldText,
                newText: skillName,
                interactive: this.isInteractive
            });

            // Resize bar after showing/hiding language selector
            setTimeout(() => this.resizeWindowToContent(), 60);
        } else {
            logger.error('Skill span element not found within skill indicator!');
        }
    }

    animateSkillChange() {
        if (this.skillIndicator) {
            this.skillIndicator.style.transform = 'scale(1.1)';
            this.skillIndicator.style.transition = 'transform 0.2s ease';

            setTimeout(() => {
                this.skillIndicator.style.transform = 'scale(1)';
            }, 200);
        }
    }

    navigateSkill(direction) {

        if (!this.isInteractive) {
            return;
        }

        const currentIndex = this.availableSkills.indexOf(this.currentSkill);
        if (currentIndex === -1) {
            logger.error('Current skill not found in available skills array');
            return;
        }

        // Calculate new index with wrapping
        let newIndex = currentIndex + direction;
        if (newIndex >= this.availableSkills.length) {
            newIndex = 0; // Wrap to beginning
        } else if (newIndex < 0) {
            newIndex = this.availableSkills.length - 1; // Wrap to end
        }

        const newSkill = this.availableSkills[newIndex];

        // Update skill locally and notify main process
        this.currentSkill = newSkill;
        this.updateSkillIndicator();

        // Save the skill change via IPC
        if (window.electronAPI && window.electronAPI.updateActiveSkill) {
            window.electronAPI.updateActiveSkill(newSkill).then(() => {
                logger.info('Skill navigation completed', {
                    component: 'MainWindowUI',
                    newSkill,
                    direction: direction > 0 ? 'down' : 'up'
                });
            }).catch(error => {
                logger.error('Failed to update skill via navigation', {
                    component: 'MainWindowUI',
                    error: error.message
                });
            });
        }

        // Show visual feedback
        this.showSkillChangeNotification(newSkill, direction);
    }

    showSkillChangeNotification(skill, direction) {
        const skillNames = {
            'dsa': 'DSA',
            'aptitude': 'Aptitude',
            'general': 'General',
            'behavioral': 'Behavioral',
            'sales': 'Sales',
            'presentation': 'Presentation',
            'data-science': 'Data Science',
            'programming': 'Programming',
            'devops': 'DevOps',
            'system-design': 'System Design',
            'negotiation': 'Negotiation'
        };

        const displayName = skillNames[skill] || skill.toUpperCase();
        const arrow = direction > 0 ? '↓' : '↑';

        // Create temporary notification
        const notification = document.createElement('div');
        notification.className = 'skill-change-notification';
        notification.innerHTML = `${arrow} ${displayName}`;
        notification.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.8);
            color: white;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 14px;
            font-weight: 600;
            z-index: 1000;
            opacity: 0;
            transition: opacity 0.2s ease;
        `;

        document.body.appendChild(notification);

        // Animate in
        setTimeout(() => {
            notification.style.opacity = '1';
        }, 10);

        // Remove after 1 second
        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 200);
        }, 1000);
    }

    showHiddenIndicator() {
        const indicator = document.querySelector('.hidden-indicator');
        if (indicator) {
            indicator.classList.add('show');
            setTimeout(() => {
                indicator.classList.remove('show');
            }, 3000);
        }
    }

    toggleInteractiveMode() {
        this.isInteractive = !this.isInteractive;
        this.updateAllElementStates();

        logger.debug('Interactive mode toggled', {
            component: 'MainWindowUI',
            interactive: this.isInteractive
        });
    }

    moveWindow(direction) {
        const moveDistance = 20; // pixels

        if (window.electronAPI && window.electronAPI.moveWindow) {
            let deltaX = 0, deltaY = 0;

            switch (direction) {
                case 'ArrowUp':
                    deltaY = -moveDistance;
                    break;
                case 'ArrowDown':
                    deltaY = moveDistance;
                    break;
                case 'ArrowLeft':
                    deltaX = -moveDistance;
                    break;
                case 'ArrowRight':
                    deltaX = moveDistance;
                    break;
            }

            window.electronAPI.moveWindow(deltaX, deltaY);
            logger.debug('Moving window', {
                component: 'MainWindowUI',
                direction: direction,
                deltaX: deltaX,
                deltaY: deltaY,
                interactive: this.isInteractive
            });
        } else {
            logger.warn('moveWindow API not available', { component: 'MainWindowUI' });
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `fixed top-4 right-4 p-4 rounded-lg text-white z-50 ${type === 'error' ? 'bg-red-600' :
            type === 'success' ? 'bg-green-600' :
                'bg-blue-600'
            }`;
        notification.textContent = message;

        document.body.appendChild(notification);

        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 5000);

        logger.debug('Notification shown', {
            component: 'MainWindowUI',
            message,
            type
        });
    }

    async showGeminiConfig() {
        try {
            const status = await window.electronAPI.getGeminiStatus();

            const modal = this.createGeminiConfigModal(status);
            document.body.appendChild(modal);

            logger.debug('Gemini config modal shown', { component: 'MainWindowUI' });
        } catch (error) {
            logger.error('Failed to show Gemini config', {
                component: 'MainWindowUI',
                error: error.message
            });
            this.showNotification('Failed to load Gemini configuration', 'error');
        }
    }

    createGeminiConfigModal(status) {
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50';
        modal.innerHTML = `
            <div class="bg-gray-900 text-white p-6 rounded-lg max-w-md w-full">
                <div class="flex justify-between items-center mb-4">
                    <h2 class="text-xl font-bold">🤖 Gemini Flash 1.5 Configuration</h2>
                    <button class="text-gray-400 hover:text-white" onclick="this.closest('.fixed').remove()">✕</button>
                </div>
                
                <div class="mb-4 p-3 rounded ${status.hasApiKey ? 'bg-green-900' : 'bg-red-900'}">
                    <p><strong>Status:</strong> ${status.hasApiKey ? 'Configured' : 'Not Configured'}</p>
                    <p><strong>Model:</strong> ${status.model}</p>
                </div>
                
                <div class="mb-4">
                    <label class="block text-sm font-medium mb-2">API Key:</label>
                    <input type="password" id="geminiApiKey" placeholder="Enter your Gemini API key" 
                           class="w-full p-2 bg-gray-800 border border-gray-600 rounded text-white">
                    <p class="text-xs text-gray-400 mt-1">
                        Get your API key from: <a href="https://aistudio.google.com/app/apikey" target="_blank" class="text-blue-400">Google AI Studio</a>
                    </p>
                </div>
                
                <div class="flex space-x-2">
                    <button onclick="mainWindowUI.configureGemini()" class="flex-1 bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded">
                        Configure
                    </button>
                    <button onclick="mainWindowUI.testGeminiConnection()" class="flex-1 bg-green-600 hover:bg-green-700 px-4 py-2 rounded">
                        Test Connection
                    </button>
                </div>
                
                <div class="mt-4 text-center">
                    <button class="bg-gray-600 hover:bg-gray-700 px-4 py-2 rounded" onclick="this.closest('.fixed').remove()">
                        Close
                    </button>
                </div>
            </div>
        `;
        return modal;
    }

    async configureGemini() {
        const apiKey = document.getElementById('geminiApiKey').value.trim();
        if (!apiKey) {
            this.showNotification('Please enter an API key', 'error');
            return;
        }

        try {
            const result = await window.electronAPI.setGeminiApiKey(apiKey);
            if (result.success) {
                this.showNotification('Gemini API key configured successfully!', 'success');
                document.querySelector('.fixed').remove();

                logger.info('Gemini API key configured', { component: 'MainWindowUI' });
            } else {
                this.showNotification(`Configuration failed: ${result.error}`, 'error');
                logger.error('Gemini configuration failed', {
                    component: 'MainWindowUI',
                    error: result.error
                });
            }
        } catch (error) {
            this.showNotification(`Error: ${error.message}`, 'error');
            logger.error('Gemini configuration error', {
                component: 'MainWindowUI',
                error: error.message
            });
        }
    }

    async testGeminiConnection() {
        try {
            const result = await window.electronAPI.testGeminiConnection();
            if (result.success) {
                this.showNotification('Gemini connection test successful!', 'success');
                logger.info('Gemini connection test successful', { component: 'MainWindowUI' });
            } else {
                this.showNotification(`Connection test failed: ${result.error}`, 'error');
                logger.error('Gemini connection test failed', {
                    component: 'MainWindowUI',
                    error: result.error
                });
            }
        } catch (error) {
            this.showNotification(`Error: ${error.message}`, 'error');
            logger.error('Gemini connection test error', {
                component: 'MainWindowUI',
                error: error.message
            });
        }
    }

    setupSettingsShortcut() {
        document.addEventListener('keydown', (e) => {
            // Cmd+, or Ctrl+, for settings
            if ((e.metaKey || e.ctrlKey) && e.key === ',') {
                logger.debug('Settings keyboard shortcut pressed');
                e.preventDefault();
                this.openSettings();
            }
        });
    }

    openSettings() {
        try {
            if (window.electronAPI && window.electronAPI.showSettings) {
                window.electronAPI.showSettings();
            } else {
                logger.error('electronAPI or showSettings not available');
                return;
            }

            // Add visual feedback
            if (this.settingsIndicator) {
                this.settingsIndicator.style.transform = 'scale(1.1)';
                this.settingsIndicator.style.transition = 'transform 0.2s ease';

                setTimeout(() => {
                    this.settingsIndicator.style.transform = 'scale(1)';
                }, 200);
            }

            logger.info('Settings window opened', { component: 'MainWindowUI' });
        } catch (error) {
            logger.error('Failed to open settings', {
                component: 'MainWindowUI',
                error: error.message
            });
            this.showNotification('Failed to open settings', 'error');
        }
    }

    showSettingsMenu() {
        const existing = document.querySelector('.settings-menu');
        if (existing && existing.parentElement) {
            existing.parentElement.removeChild(existing);
        }

        const menu = document.createElement('div');
        menu.className = 'settings-menu';
        menu.style.cssText = `
            position: absolute;
            right: 10px;
            top: 35px;
            background: rgba(0, 0, 0, 0.8);
            backdrop-filter: blur(20px);
            border-radius: 8px;
            border: 1px solid rgba(255, 255, 255, 0.15);
            padding: 8px 0;
            min-width: 150px;
            z-index: 1000;
        `;

        const settingsOption = this.createMenuItem('Settings', 'fa-cog', () => {
            this.openSettings();
            if (menu.parentElement) menu.parentElement.removeChild(menu);
        });

        const quitOption = this.createMenuItem('Quit OpenCluely', 'fa-power-off', () => {
            if (window.electronAPI && window.electronAPI.quit) {
                window.electronAPI.quit();
            }
        });

        menu.appendChild(settingsOption);
        menu.appendChild(this.createMenuSeparator());
        menu.appendChild(quitOption);

        // Add click outside listener to close menu
        const closeMenu = (e) => {
            if (!menu.contains(e.target) && (!this.settingsIndicator || !this.settingsIndicator.contains(e.target))) {
                if (menu.parentElement) menu.parentElement.removeChild(menu);
                document.removeEventListener('click', closeMenu);
            }
        };
        setTimeout(() => {
            document.addEventListener('click', closeMenu);
        }, 10);

        document.body.appendChild(menu);
    }

    createMenuItem(text, iconClass, onClick) {
        const item = document.createElement('div');
        item.style.cssText = `
            padding: 8px 16px;
            color: rgba(255, 255, 255, 0.9);
            font-size: 13px;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s ease;
        `;
        item.innerHTML = `<i class="fas ${iconClass}"></i>${text}`;
        item.addEventListener('mouseover', () => {
            item.style.background = 'rgba(255, 255, 255, 0.1)';
        });
        item.addEventListener('mouseout', () => {
            item.style.background = 'transparent';
        });
        item.addEventListener('click', onClick);
        return item;
    }

    createMenuSeparator() {
        const separator = document.createElement('div');
        separator.style.cssText = `
            height: 1px;
            background: rgba(255, 255, 255, 0.1);
            margin: 8px 0;
        `;
        return separator;
    }

    toggleShortcutsPopover() {
        if (!this.shortcutsPopover) return;
        const isOpen = this.shortcutsPopover.classList.contains('is-open');
        if (!isOpen) {
            this.showShortcutsPopover();
        } else {
            this.hideShortcutsPopover();
        }
    }

    showShortcutsPopover() {
        if (!this.shortcutsPopover) return;
        if (this._popoverHideTimeout) {
            clearTimeout(this._popoverHideTimeout);
            this._popoverHideTimeout = null;
        }
        this.shortcutsPopover.classList.add('is-open');
        // Resize main window to fit popover
        setTimeout(() => this.resizeWindowToContent(), 50);
    }

    hideShortcutsPopover() {
        if (!this.shortcutsPopover) return;
        this.shortcutsPopover.classList.remove('is-open');
        // resize back to compact after transition
        setTimeout(() => this.resizeWindowToContent(), 130);
    }

    queueHideShortcutsPopover() {
        if (!this.shortcutsPopover) return;
        if (this._popoverHideTimeout) clearTimeout(this._popoverHideTimeout);
        this._popoverHideTimeout = setTimeout(() => this.hideShortcutsPopover(), 180);
    }
}

// Initialize when DOM is ready
let mainWindowUI;
if (typeof document !== 'undefined') {
    // Add immediate visual indicator that script is loading
    const style = document.createElement('style');
    document.head.appendChild(style);

    document.addEventListener('DOMContentLoaded', () => {

        mainWindowUI = new MainWindowUI();
        // Make it globally accessible for debugging
        window.mainWindowUI = mainWindowUI;
        logger.info('MainWindowUI initialized and available as window.mainWindowUI');
    });
}

// module.exports = MainWindowUI; // Not needed in browser context