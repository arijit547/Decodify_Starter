import type Phaser from 'phaser';
import { synth } from '@/core/synth';
import { WORLDS } from '@/levels/worlds';
import { leaderboard, type LeaderboardEntry, type LeaderboardSort } from '@/systems/LeaderboardManager';
import { mountModal } from '@/ui/OverlayShell';
import { openProfileModal } from '@/ui/ProfileModal';
import { renderBuiltInPortraitDataUrl } from '@/utils/pixelify';

function formatBoardTime(ms: number): string {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

function rankBadgeHtml(rank: LeaderboardEntry['rank']): string {
  const styles =
    rank === 'S'
      ? 'background:#ffd166; color:#04121f;'
      : rank === 'A'
        ? 'background:#22d3ee; color:#04121f;'
        : 'background:#f43f8e; color:#ffffff;';
  return `<span class="dcd-rank-badge" style="${styles}">${rank}</span>`;
}

function medalLabel(pos: number): string {
  if (pos === 1) return '<span style="color:#ffd166; font-weight:900;">#1</span>';
  if (pos === 2) return '<span style="color:#e2e8f0; font-weight:900;">#2</span>';
  if (pos === 3) return '<span style="color:#fb923c; font-weight:900;">#3</span>';
  return `<span style="color:#94a3b8; font-weight:700;">#${pos}</span>`;
}

/**
 * Opens the OLED Cyber Leaderboard modal showing rivals + the local player's
 * callsign, custom pixelated avatar, score, shards, deaths, and best rank.
 */
export function openLeaderboardModal(game?: Phaser.Game, onProfileSaved?: () => void): void {
  mountModal(game, (modal, close) => {
    let sortBy: LeaderboardSort = 'score';

    modal.innerHTML = `
      <div class="dcd-header">
        <div>
          <h2 class="dcd-title">DECODIFY // LEADERBOARD</h2>
          <p class="dcd-subtitle">Global Sector Runners · Clear stages to climb the live standings</p>
        </div>
        <button type="button" class="dcd-btn dcd-btn-ghost" data-close>CLOSE [ESC]</button>
      </div>

      <div class="dcd-pill-row" style="margin-bottom:14px; justify-content:space-between;">
        <div class="dcd-pill-row" id="dcd-lb-tabs">
          <button type="button" class="dcd-pill active" data-sort="score">TOP SCORE</button>
          <button type="button" class="dcd-pill" data-sort="shards">MOST SHARDS</button>
          <button type="button" class="dcd-pill" data-sort="deaths">FEWEST DEATHS</button>
        </div>
        <button type="button" id="dcd-open-profile" class="dcd-btn dcd-btn-accent">EDIT NAME &amp; AVATAR</button>
      </div>

      <div id="dcd-lb-body"></div>

      <div class="dcd-footer" style="justify-content:space-between; align-items:center;">
        <span style="font-size:11px; color:#94b8db; font-family:ui-monospace,monospace;">
          Your score &amp; pixel avatar sync automatically after every sector clear.
        </span>
        <div style="display:flex; gap:10px;">
          <button type="button" id="dcd-reset-lb" class="dcd-btn dcd-btn-danger">CLEAR MY ENTRY</button>
          <button type="button" class="dcd-btn dcd-btn-primary" data-close>DONE</button>
        </div>
      </div>
    `;

    const body = modal.querySelector<HTMLDivElement>('#dcd-lb-body')!;
    const tabs = modal.querySelectorAll<HTMLButtonElement>('#dcd-lb-tabs .dcd-pill');
    const openProfileBtn = modal.querySelector<HTMLButtonElement>('#dcd-open-profile')!;
    const resetBtn = modal.querySelector<HTMLButtonElement>('#dcd-reset-lb')!;

    const renderTable = () => {
      const totalSectors = WORLDS.flatMap((w) => w.levels).length;
      const rows = leaderboard.getSorted(sortBy);
      const htmlRows = rows
        .map((entry, idx) => {
          const avatarUrl =
            entry.avatarMode === 'custom' && entry.customAvatarDataUrl
              ? entry.customAvatarDataUrl
              : renderBuiltInPortraitDataUrl(entry.avatarId);
          const youTag = entry.isPlayer
            ? ' <span style="background:#22d3ee; color:#04121f; padding:1px 5px; border-radius:4px; font-size:10px; font-weight:900;">YOU</span>'
            : '';

          return `
            <tr class="dcd-lb-row ${entry.isPlayer ? 'you' : ''}">
              <td>${medalLabel(idx + 1)}</td>
              <td>
                <div style="display:flex; align-items:center; gap:10px;">
                  <img src="${avatarUrl}" alt="${entry.name}" width="32" height="32" class="dcd-pixel-img" style="border:1.5px solid #38bdf8;" />
                  <span style="font-weight:800; color:#ffffff;">${entry.name}${youTag}</span>
                </div>
              </td>
              <td style="color:#67e8f9; font-weight:800;">${entry.score}</td>
              <td style="color:#a7f3d0;">${entry.sectorsCleared}/${totalSectors}</td>
              <td style="color:#22f5d4;">◆ ${entry.shards}</td>
              <td style="color:#fda4af;">✕ ${entry.deaths}</td>
              <td style="color:#cbd5e1;">${formatBoardTime(entry.bestTimeMs)}</td>
              <td>${rankBadgeHtml(entry.rank)}</td>
            </tr>
          `;
        })
        .join('');

      body.innerHTML = `
        <table class="dcd-lb-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Runner</th>
              <th>Score</th>
              <th>Sectors</th>
              <th>Shards</th>
              <th>Deaths</th>
              <th>Best</th>
              <th>Rank</th>
            </tr>
          </thead>
          <tbody>${htmlRows}</tbody>
        </table>
      `;
    };

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        sortBy = (tab.dataset.sort as LeaderboardSort) ?? 'score';
        tabs.forEach((t) => t.classList.toggle('active', t === tab));
        synth.play('ui');
        renderTable();
      });
    });

    openProfileBtn.addEventListener('click', () => {
      close();
      openProfileModal(game, onProfileSaved);
    });

    resetBtn.addEventListener('click', () => {
      leaderboard.resetPlayer();
      synth.play('ui');
      renderTable();
    });

    modal.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => close());
    });

    renderTable();
  });
}
