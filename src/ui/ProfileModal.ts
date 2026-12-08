import type Phaser from 'phaser';
import { synth } from '@/core/synth';
import { refreshHeroAvatarTexture } from '@/core/textures';
import { leaderboard } from '@/systems/LeaderboardManager';
import {
  BUILT_IN_AVATARS,
  profileManager,
  sanitizePlayerName,
  type BuiltInAvatarId,
  type MusicMode,
  type PixelResolution,
  type PixelStyle,
  type TrapChaos,
} from '@/systems/ProfileManager';
import { mountModal } from '@/ui/OverlayShell';
import {
  drawStyledHeroSheet,
  HERO_SPRITE_SIZE,
  loadImageFromDataUrl,
  pixelifyImageElement,
  readFileAsImage,
  renderBuiltInPortraitDataUrl,
} from '@/utils/pixelify';

/**
 * Opens the OLED Cyber Profile, 2D Pixel Avatar Studio (built-in + photo-to-pixel
 * converter), and Game Settings modal.
 */
export function openProfileModal(game?: Phaser.Game, onSaved?: () => void, initialTab: 'game' | 'profile' = 'game'): void {
  mountModal(
    game,
    (modal, close) => {
      const current = profileManager.get();
      let draftName = current.name;
      let draftMode: 'builtin' | 'custom' = current.avatarMode;
      let draftAvatarId: BuiltInAvatarId = current.avatarId;
      let draftCustomUrl: string | undefined = current.customAvatarDataUrl;
      let draftRes: PixelResolution = current.pixelResolution;
      let draftStyle: PixelStyle = current.pixelStyle;
      let draftSfx = !synth.muted;
      let draftMusicMode: MusicMode = current.settings.musicMode;
      let draftShake = current.settings.screenShake;
      let draftChaos: TrapChaos = current.settings.trapChaos;

      // Keep the raw uploaded image in memory so toggling resolution/style re-pixelifies instantly!
      let rawUploadedImage: HTMLImageElement | null = null;

      modal.innerHTML = `
        <div class="dcd-header">
          <div>
            <h2 class="dcd-title">Settings</h2>
          </div>
          <button type="button" class="dcd-btn dcd-btn-ghost" data-close>Close</button>
        </div>

        <div class="dcd-tabs dcd-pill-row" role="tablist" aria-label="Settings">
          <button type="button" class="dcd-pill" role="tab" id="dcd-tab-game" aria-controls="dcd-settings-game">Game</button>
          <button type="button" class="dcd-pill" role="tab" id="dcd-tab-profile" aria-controls="dcd-settings-profile">Profile</button>
          <button type="button" class="dcd-pill" role="tab" id="dcd-tab-avatar" aria-controls="dcd-settings-avatar">Avatar</button>
        </div>

        <section id="dcd-settings-game" role="tabpanel" aria-labelledby="dcd-tab-game" class="dcd-section">
          <div class="dcd-settings-grid">
            <button type="button" id="dcd-set-sfx" class="dcd-toggle-btn"></button>
            <button type="button" id="dcd-set-music" class="dcd-toggle-btn"></button>
            <button type="button" id="dcd-set-shake" class="dcd-toggle-btn"></button>
            <button type="button" id="dcd-set-chaos" class="dcd-toggle-btn"></button>
          </div>
        </section>

        <section id="dcd-settings-profile" role="tabpanel" aria-labelledby="dcd-tab-profile" class="dcd-section" hidden>
          <div style="display:flex; gap:16px; align-items:center; flex-wrap:wrap;">
            <div style="display:flex; flex-direction:column; align-items:center; gap:6px; min-width:96px;">
              <canvas id="dcd-hero-preview" width="96" height="96" class="dcd-pixel-img" style="border:2px solid #22d3ee;"></canvas>
              <span id="dcd-preview-tag" style="font-size:11px; color:#67e8f9; font-family:ui-monospace,monospace; font-weight:700;"></span>
            </div>
            <div style="flex:1; min-width:220px;">
              <label for="dcd-name-input" style="display:block; font-size:11px; color:#94b8db; margin-bottom:6px; font-family:ui-monospace,monospace;">
                Player name
              </label>
              <input id="dcd-name-input" class="dcd-input" type="text" maxlength="14" placeholder="ENTER NAME..." />
              <p style="margin:6px 0 0; font-size:11px; color:#94a3b8; font-family:ui-monospace,monospace;">
                Up to 14 characters. Use letters, numbers, spaces, _ or -.
              </p>
            </div>
          </div>
        </section>

        <section id="dcd-settings-avatar" role="tabpanel" aria-labelledby="dcd-tab-avatar" hidden>
          <div class="dcd-section">
            <p class="dcd-section-title">Choose an avatar</p>
            <div id="dcd-avatar-grid" class="dcd-avatar-grid"></div>
          </div>

        <div class="dcd-section">
          <p class="dcd-section-title">Create a pixel avatar from a photo</p>
          <div style="display:flex; gap:14px; align-items:center; flex-wrap:wrap;">
            <input id="dcd-photo-input" type="file" accept="image/*" style="display:none;" />
            <button type="button" id="dcd-upload-btn" class="dcd-btn dcd-btn-accent">UPLOAD PHOTO</button>
            <button type="button" id="dcd-use-custom-btn" class="dcd-btn dcd-btn-secondary" style="display:none;">USE PIXEL PHOTO</button>
            <div class="dcd-pill-row" id="dcd-res-pills">
              <span style="font-size:11px; color:#94b8db; font-family:ui-monospace,monospace;">GRID:</span>
              <button type="button" class="dcd-pill" data-res="12">12px Retro</button>
              <button type="button" class="dcd-pill" data-res="16">16px Classic</button>
              <button type="button" class="dcd-pill" data-res="20">20px Crisp</button>
            </div>
            <div class="dcd-pill-row" id="dcd-style-pills">
              <span style="font-size:11px; color:#94b8db; font-family:ui-monospace,monospace;">STYLE:</span>
              <button type="button" class="dcd-pill" data-style="true">True Pixel</button>
              <button type="button" class="dcd-pill" data-style="cyber">Cyber Neon</button>
              <button type="button" class="dcd-pill" data-style="gameboy">GameBoy</button>
            </div>
          </div>
          <p id="dcd-upload-status" style="margin:8px 0 0; font-size:11px; color:#bae6fd; font-family:ui-monospace,monospace;">
            Choose a PNG, JPG, or WebP photo.
          </p>
        </div>

        </section>

        <div class="dcd-footer">
          <button type="button" class="dcd-btn dcd-btn-ghost" data-close>Cancel</button>
          <button type="button" id="dcd-save-btn" class="dcd-btn dcd-btn-primary">Save Changes</button>
        </div>
      `;

      const nameInput = modal.querySelector<HTMLInputElement>('#dcd-name-input')!;
      const previewCanvas = modal.querySelector<HTMLCanvasElement>('#dcd-hero-preview')!;
      const previewTag = modal.querySelector<HTMLSpanElement>('#dcd-preview-tag')!;
      const avatarGrid = modal.querySelector<HTMLDivElement>('#dcd-avatar-grid')!;
      const photoInput = modal.querySelector<HTMLInputElement>('#dcd-photo-input')!;
      const uploadBtn = modal.querySelector<HTMLButtonElement>('#dcd-upload-btn')!;
      const useCustomBtn = modal.querySelector<HTMLButtonElement>('#dcd-use-custom-btn')!;
      const uploadStatus = modal.querySelector<HTMLParagraphElement>('#dcd-upload-status')!;
      const sfxBtn = modal.querySelector<HTMLButtonElement>('#dcd-set-sfx')!;
      const musicBtn = modal.querySelector<HTMLButtonElement>('#dcd-set-music')!;
      const shakeBtn = modal.querySelector<HTMLButtonElement>('#dcd-set-shake')!;
      const chaosBtn = modal.querySelector<HTMLButtonElement>('#dcd-set-chaos')!;
      const saveBtn = modal.querySelector<HTMLButtonElement>('#dcd-save-btn')!;
      const tabs = Array.from(modal.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
      const selectTab = (index: number) => {
        tabs.forEach((tab, position) => {
          const selected = position === index;
          tab.setAttribute('aria-selected', String(selected));
          tab.tabIndex = selected ? 0 : -1;
          const panel = modal.querySelector<HTMLElement>('#' + tab.getAttribute('aria-controls'));
          if (panel) panel.hidden = !selected;
        });
      };
      tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => selectTab(index));
        tab.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const next = (index + tabs.length + (event.key === 'ArrowLeft' ? -1 : 1)) % tabs.length;
          selectTab(next);
          tabs[next].focus();
        });
      });
      selectTab(initialTab === 'profile' ? 1 : 0);

      nameInput.value = draftName;
      // Stop propagation so Phaser never intercepts keys while typing a custom name
      for (const evt of ['keydown', 'keyup', 'keypress'] as const) {
        nameInput.addEventListener(evt, (e) => {
          if (e.key !== 'Escape') e.stopPropagation();
        });
      }

      const renderHeroPreview = async () => {
        const ctx = previewCanvas.getContext('2d');
        if (!ctx) return;

        let customImg: HTMLImageElement | null = null;
        if (draftMode === 'custom' && draftCustomUrl) {
          try {
            customImg = await loadImageFromDataUrl(draftCustomUrl);
          } catch {
            customImg = null;
          }
        }

        const sheet = document.createElement('canvas');
        sheet.width = HERO_SPRITE_SIZE * 8;
        sheet.height = HERO_SPRITE_SIZE;
        const sctx = sheet.getContext('2d');
        if (!sctx) return;

        drawStyledHeroSheet(
          sctx,
          {
            name: draftName,
            avatarMode: draftMode,
            avatarId: draftAvatarId,
            customAvatarDataUrl: draftCustomUrl,
            pixelResolution: draftRes,
            pixelStyle: draftStyle,
            settings: {
              sfxEnabled: draftSfx,
              musicEnabled: draftMusicMode !== 'off',
              musicMode: draftMusicMode,
              screenShake: draftShake,
              trapChaos: draftChaos,
            },
          },
          customImg,
        );

        ctx.fillStyle = '#071226';
        ctx.fillRect(0, 0, 96, 96);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sheet, 0, 0, HERO_SPRITE_SIZE, HERO_SPRITE_SIZE, 4, 4, 88, 88);

        previewTag.textContent =
          draftMode === 'custom'
            ? `CUSTOM ${draftRes}PX`
            : BUILT_IN_AVATARS.find((a) => a.id === draftAvatarId)?.name.toUpperCase() ?? 'HERO';
        useCustomBtn.style.display = draftCustomUrl ? 'inline-block' : 'none';
      };

      const renderAvatarCards = () => {
        avatarGrid.innerHTML = '';
        for (const av of BUILT_IN_AVATARS) {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = `dcd-avatar-card ${draftMode === 'builtin' && draftAvatarId === av.id ? 'active' : ''}`;
          const portrait = renderBuiltInPortraitDataUrl(av.id);
          card.innerHTML = `
            <img src="${portrait}" alt="${av.name}" width="52" height="52" class="dcd-pixel-img" />
            <span style="font-size:12px; font-weight:800; color:#ffffff;">${av.name}</span>
            <span style="font-size:10px; color:#94b8db;">${av.tagline}</span>
          `;
          card.addEventListener('click', () => {
            draftAvatarId = av.id;
            draftMode = 'builtin';
            synth.play('ui');
            renderAvatarCards();
            void renderHeroPreview();
          });
          avatarGrid.appendChild(card);
        }
      };

      const refreshPills = () => {
        modal.querySelectorAll<HTMLButtonElement>('#dcd-res-pills .dcd-pill').forEach((btn) => {
          btn.classList.toggle('active', Number(btn.dataset.res) === draftRes);
        });
        modal.querySelectorAll<HTMLButtonElement>('#dcd-style-pills .dcd-pill').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.style === draftStyle);
        });
      };

      const refreshSettings = () => {
        sfxBtn.className = `dcd-toggle-btn ${draftSfx ? 'on' : ''}`;
        sfxBtn.innerHTML = `<span>SOUND</span><span>${draftSfx ? 'ON' : 'OFF'}</span>`;

        musicBtn.className = `dcd-toggle-btn ${
          draftMusicMode === 'adaptive' ? 'chaos-devil' : draftMusicMode === 'chill' ? 'on' : ''
        }`;
        musicBtn.innerHTML = `<span>BG MUSIC</span><span>${draftMusicMode.toUpperCase()}</span>`;

        shakeBtn.className = `dcd-toggle-btn ${draftShake ? 'on' : ''}`;
        shakeBtn.innerHTML = `<span>SCREEN SHAKE</span><span>${draftShake ? 'ON' : 'OFF'}</span>`;

        chaosBtn.className = `dcd-toggle-btn ${
          draftChaos === 'insane' ? 'chaos-insane' : draftChaos === 'devil' ? 'chaos-devil' : 'on'
        }`;
        chaosBtn.innerHTML = `<span>TRAP CHAOS</span><span>${draftChaos.toUpperCase()}</span>`;
      };

      const rePixelifyRaw = () => {
        if (!rawUploadedImage) return;
        const result = pixelifyImageElement(rawUploadedImage, draftRes, draftStyle);
        if (result.pixelDataUrl) {
          draftCustomUrl = result.pixelDataUrl;
          draftMode = 'custom';
          uploadStatus.textContent = `Pixelified to ${draftRes}x${draftRes} (${draftStyle.toUpperCase()})! Ready to apply to your 2D character.`;
          uploadStatus.style.color = '#6ee7b7';
          renderAvatarCards();
          void renderHeroPreview();
        }
      };

      nameInput.addEventListener('input', () => {
        draftName = sanitizePlayerName(nameInput.value);
      });

      uploadBtn.addEventListener('click', () => photoInput.click());
      useCustomBtn.addEventListener('click', () => {
        if (!draftCustomUrl) return;
        draftMode = 'custom';
        synth.play('ui');
        renderAvatarCards();
        void renderHeroPreview();
      });

      photoInput.addEventListener('change', async () => {
        const file = photoInput.files?.[0];
        if (!file) return;
        uploadStatus.textContent = 'Converting photo to 2D pixel art...';
        uploadStatus.style.color = '#fde047';
        try {
          rawUploadedImage = await readFileAsImage(file);
          rePixelifyRaw();
          synth.play('shard');
        } catch {
          uploadStatus.textContent = 'Could not read that image file. Try a PNG, JPG, or WebP photo.';
          uploadStatus.style.color = '#fda4af';
        }
        photoInput.value = '';
      });

      modal.querySelectorAll<HTMLButtonElement>('#dcd-res-pills .dcd-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = Number(btn.dataset.res);
          if (val === 12 || val === 16 || val === 20) {
            draftRes = val;
            refreshPills();
            rePixelifyRaw();
          }
        });
      });

      modal.querySelectorAll<HTMLButtonElement>('#dcd-style-pills .dcd-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.style as PixelStyle;
          if (val === 'true' || val === 'cyber' || val === 'gameboy') {
            draftStyle = val;
            refreshPills();
            rePixelifyRaw();
          }
        });
      });

      sfxBtn.addEventListener('click', () => {
        draftSfx = !draftSfx;
        refreshSettings();
      });
      musicBtn.addEventListener('click', () => {
        draftMusicMode =
          draftMusicMode === 'adaptive' ? 'chill' : draftMusicMode === 'chill' ? 'off' : 'adaptive';
        refreshSettings();
      });
      shakeBtn.addEventListener('click', () => {
        draftShake = !draftShake;
        refreshSettings();
      });
      chaosBtn.addEventListener('click', () => {
        draftChaos = draftChaos === 'normal' ? 'devil' : draftChaos === 'devil' ? 'insane' : 'normal';
        refreshSettings();
      });

      modal.querySelectorAll('[data-close]').forEach((el) => {
        el.addEventListener('click', () => close());
      });

      saveBtn.addEventListener('click', () => {
        const saved = profileManager.update({
          name: sanitizePlayerName(nameInput.value),
          avatarMode: draftMode,
          avatarId: draftAvatarId,
          customAvatarDataUrl: draftCustomUrl,
          pixelResolution: draftRes,
          pixelStyle: draftStyle,
          settings: {
            sfxEnabled: draftSfx,
            musicEnabled: draftMusicMode !== 'off',
            musicMode: draftMusicMode,
            screenShake: draftShake,
            trapChaos: draftChaos,
          },
        });

        synth.setMuted(!saved.settings.sfxEnabled);
        synth.setMusicEnabled(saved.settings.musicMode !== 'off');
        synth.setAdaptiveMusic(saved.settings.musicMode === 'adaptive');

        if (game) {
          refreshHeroAvatarTexture(game.textures, saved);
        }

        leaderboard.syncIdentity({
          name: saved.name,
          avatarMode: saved.avatarMode,
          avatarId: saved.avatarId,
          customAvatarDataUrl: saved.customAvatarDataUrl,
        });

        synth.play('checkpoint');
        close();
        onSaved?.();
      });

      renderAvatarCards();
      refreshPills();
      refreshSettings();
      void renderHeroPreview();
    },
  );
}
