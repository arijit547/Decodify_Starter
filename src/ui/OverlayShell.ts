import type Phaser from 'phaser';

const STYLE_ID = 'decodify-oled-modal-styles';
let activeOverlay: HTMLDivElement | null = null;
let activeCleanup: (() => void) | null = null;

function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .dcd-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(4, 9, 20, 0.84);
      backdrop-filter: blur(6px);
      font-family: "Trebuchet MS", system-ui, -apple-system, sans-serif;
      color: #f1f5f9;
      box-sizing: border-box;
    }
    .dcd-modal {
      width: min(760px, 96vw);
      max-height: 92vh;
      overflow-y: auto;
      background: #0a1426;
      border: 2px solid #22d3ee;
      border-radius: 12px;
      box-shadow: 0 0 0 1px rgba(165, 243, 252, 0.25), 0 24px 60px rgba(0, 0, 0, 0.72);
      padding: 20px 24px;
      box-sizing: border-box;
    }
    .dcd-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 12px;
      margin-bottom: 16px;
      border-bottom: 1px solid rgba(56, 189, 248, 0.35);
    }
    .dcd-title {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #67e8f9;
      text-transform: uppercase;
    }
    .dcd-subtitle {
      margin: 2px 0 0;
      font-size: 12px;
      color: #94b8db;
      font-family: ui-monospace, "Cascadia Mono", Menlo, monospace;
    }
    .dcd-btn {
      cursor: pointer;
      border-radius: 8px;
      font-weight: 800;
      font-size: 13px;
      letter-spacing: 0.04em;
      padding: 9px 15px;
      border: 2px solid transparent;
      transition: background 140ms ease, border-color 140ms ease, transform 80ms ease;
      font-family: inherit;
    }
    .dcd-btn:active { transform: translateY(1px); }
    .dcd-btn-primary {
      background: #06b6d4;
      border-color: #a5f3fc;
      color: #04121f;
    }
    .dcd-btn-primary:hover { background: #22d3ee; border-color: #ffffff; }
    .dcd-btn-secondary {
      background: #1d4ed8;
      border-color: #93c5fd;
      color: #ffffff;
    }
    .dcd-btn-secondary:hover { background: #2563eb; border-color: #ffffff; }
    .dcd-btn-accent {
      background: #7c3aed;
      border-color: #e9d5ff;
      color: #ffffff;
    }
    .dcd-btn-accent:hover { background: #9333ea; border-color: #ffffff; }
    .dcd-btn-danger {
      background: #be123c;
      border-color: #fda4af;
      color: #ffffff;
    }
    .dcd-btn-danger:hover { background: #e11d48; border-color: #ffffff; }
    .dcd-btn-ghost {
      background: #13223b;
      border-color: #38bdf8;
      color: #e2eeff;
    }
    .dcd-btn-ghost:hover { background: #1e3559; border-color: #ffffff; }
    .dcd-section {
      background: #0f1d35;
      border: 1px solid rgba(56, 189, 248, 0.28);
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 14px;
    }
    .dcd-section-title {
      margin: 0 0 10px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #7dd3fc;
      font-family: ui-monospace, "Cascadia Mono", Menlo, monospace;
    }
    .dcd-input {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border-radius: 8px;
      border: 2px solid #38bdf8;
      background: #061020;
      color: #ffffff;
      font-size: 16px;
      font-weight: 700;
      font-family: ui-monospace, "Cascadia Mono", Menlo, monospace;
      letter-spacing: 0.08em;
      outline: none;
    }
    .dcd-input:focus {
      border-color: #ffd166;
      box-shadow: 0 0 0 3px rgba(255, 209, 102, 0.22);
    }
    .dcd-avatar-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
      gap: 10px;
    }
    .dcd-avatar-card {
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 9px 6px;
      border-radius: 9px;
      background: #091529;
      border: 2px solid #263c5e;
      color: #e2eeff;
      transition: border-color 140ms ease, background 140ms ease;
    }
    .dcd-avatar-card:hover { background: #142747; border-color: #38bdf8; }
    .dcd-avatar-card.active {
      background: #173059;
      border-color: #ffd166;
      box-shadow: 0 0 0 2px rgba(255, 209, 102, 0.25);
    }
    .dcd-pixel-img {
      image-rendering: pixelated;
      border-radius: 6px;
      background: #050c18;
      display: block;
    }
    .dcd-pill-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .dcd-pill {
      cursor: pointer;
      padding: 6px 11px;
      border-radius: 7px;
      border: 1.5px solid #3b5882;
      background: #0c1a33;
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 700;
      font-family: ui-monospace, "Cascadia Mono", Menlo, monospace;
    }
    .dcd-pill.active {
      background: #06b6d4;
      border-color: #a5f3fc;
      color: #04121f;
    }
    .dcd-settings-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
      gap: 10px;
    }
    .dcd-toggle-btn {
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 12px;
      border-radius: 8px;
      border: 2px solid #334155;
      background: #0b1629;
      color: #e2e8f0;
      font-weight: 700;
      font-size: 12px;
      font-family: ui-monospace, "Cascadia Mono", Menlo, monospace;
    }
    .dcd-toggle-btn.on {
      border-color: #34d399;
      background: #063327;
      color: #a7f3d0;
    }
    .dcd-toggle-btn.chaos-insane {
      border-color: #fb7185;
      background: #420f24;
      color: #ffe4e6;
    }
    .dcd-toggle-btn.chaos-devil {
      border-color: #c084fc;
      background: #2b124d;
      color: #f3e8ff;
    }
    .dcd-footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid rgba(56, 189, 248, 0.3);
    }
    .dcd-lb-table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0 7px;
      font-family: ui-monospace, "Cascadia Mono", Menlo, monospace;
      font-size: 13px;
    }
    .dcd-lb-table th {
      text-align: left;
      font-size: 11px;
      color: #7dd3fc;
      padding: 4px 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .dcd-lb-row td {
      background: #0f1d35;
      padding: 9px 10px;
      border-top: 1px solid rgba(56, 189, 248, 0.22);
      border-bottom: 1px solid rgba(56, 189, 248, 0.22);
    }
    .dcd-lb-row td:first-child {
      border-left: 2px solid rgba(56, 189, 248, 0.35);
      border-radius: 8px 0 0 8px;
    }
    .dcd-lb-row td:last-child {
      border-right: 2px solid rgba(56, 189, 248, 0.35);
      border-radius: 0 8px 8px 0;
    }
    .dcd-lb-row.you td {
      background: #10324d;
      border-top-color: #22d3ee;
      border-bottom-color: #22d3ee;
    }
    .dcd-lb-row.you td:first-child { border-left: 3px solid #22d3ee; }
    .dcd-lb-row.you td:last-child { border-right: 3px solid #22d3ee; }
    .dcd-rank-badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      font-weight: 800;
      font-size: 11px;
    }
  `;
  document.head.appendChild(style);
}

export function isModalOpen(): boolean {
  return activeOverlay !== null;
}

export function closeActiveModal(): void {
  if (activeCleanup) {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
  }
}

/**
 * Mounts a full-screen OLED modal above the Phaser canvas while temporarily
 * pausing Phaser keyboard capture so text inputs work cleanly.
 */
export function mountModal(
  game: Phaser.Game | undefined,
  buildContent: (modal: HTMLDivElement, close: () => void) => void,
  onClosed?: () => void,
): void {
  if (typeof document === 'undefined') return;
  closeActiveModal();
  ensureStyles();

  const kb = game?.input.keyboard;
  const prevEnabled = kb ? kb.enabled : true;
  const prevPreventDefault = kb ? kb.preventDefault : true;
  if (kb) {
    kb.enabled = false;
    kb.preventDefault = false;
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'dcd-backdrop';

  const modal = document.createElement('div');
  modal.className = 'dcd-modal';
  modal.addEventListener('click', (e) => e.stopPropagation());
  backdrop.appendChild(modal);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeActiveModal();
    }
  };

  const cleanup = () => {
    window.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    activeOverlay = null;
    if (kb) {
      kb.enabled = prevEnabled;
      kb.preventDefault = prevPreventDefault;
    }
    onClosed?.();
  };

  backdrop.addEventListener('click', () => closeActiveModal());
  window.addEventListener('keydown', onKeyDown, true);

  activeOverlay = backdrop;
  activeCleanup = cleanup;

  buildContent(modal, closeActiveModal);
  document.body.appendChild(backdrop);
}
