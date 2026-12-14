from pathlib import Path


def rep(s, old, new, path):
    n = s.count(old)
    if n != 1:
        raise SystemExit(f'{path}: expected 1 match, got {n}: {old[:60]!r}')
    return s.replace(old, new)


app = Path('app.js').read_text(encoding='utf-8')

# 1. saveMusic: the personal playlist is Ultimate only.
app = rep(
    app,
    "function saveMusic(rawUrl) {\n  if (!isPro()) { lockToast('The music bar'); return; }",
    "function saveMusic(rawUrl) {\n  if (!isUnlimited()) { lockToast('The personal playlist'); return; }",
    'app.js',
)

# 2. musicBarHTML: Pro keeps the bar, chips, Quick Win and timer. Playlist is Ultimate only.
new_music_bar = r"""function musicBarHTML() {
  if (!isPro()) {
    return `<div class="music-bar music-locked">
      <div class="locked-body">
        <h4>Cleaning Music Bar</h4>
        <p>The music bar, quick launches and the 15-minute timer are on Pro. Your own playlist is on Ultimate.</p>
      </div>
      ${upgradeBadgeHTML()}
    </div>`;
  }

  /* The personal playlist is Ultimate only. Pro ignores any saved playlist. */
  const canPlaylist = isUnlimited();
  const embed = canPlaylist && state.music.url ? parseMusicUrl(state.music.url) : null;
  const providerNote = canPlaylist
    ? (state.music.provider === 'spotify' ? '· Spotify' : state.music.provider === 'youtube' ? '· YouTube' : '')
    : '';
  const playlistButtons = canPlaylist
    ? `${embed && embed.embed ? `<button type="button" class="music-link-toggle" data-action="toggle-player" aria-pressed="${playerOpen}" aria-label="${playerOpen ? 'Hide the mini player' : 'Show the mini player'}">Player ${playerOpen ? '▾' : '▸'}</button>` : ''}
      <button type="button" class="music-link-toggle" data-action="toggle-music-form" aria-expanded="${musicFormOpen}" aria-label="Playlist link">${state.music.url ? 'Playlist' : '+ Playlist'}</button>`
    : '';
  const playlistPanel = canPlaylist
    ? `${musicFormOpen ? `<form class="music-form" data-form="music">
      <input type="text" name="url" id="music-url" inputmode="url" autocomplete="off" spellcheck="false"
        placeholder="Paste a public Spotify or YouTube Music playlist link" aria-label="Playlist link" value="${esc(musicDraft || state.music.url)}" />
      <button type="submit" class="btn btn-small btn-soft">Embed</button>
      ${state.music.url ? '<button type="button" class="btn btn-small" data-action="clear-music" aria-label="Remove music player">✕</button>' : ''}
    </form>` : ''}
    ${embed && embed.embed && playerOpen ? `<div class="music-frame"><iframe src="${esc(embed.embed)}" width="100%" height="${embed.height || 152}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Cleaning playlist player" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
    ${!embed && state.music.url ? '<p class="music-hint">That saved link cannot be embedded. Paste a playlist URL from open.spotify.com or music.youtube.com.</p>' : ''}`
    : `<p class="music-upsell"><span>Your own playlist is on Ultimate.</span>${upgradeBadgeHTML()}</p>`;
  return `<div class="music-bar music-bar--active">
    <div class="music-row">
      <div class="music-title">${ICON.note} Cleaning music ${providerNote ? `<small>${providerNote}</small>` : ''}</div>
      ${playlistButtons}
      <div class="launch-chips">
        <a class="launch-chip" href="https://open.spotify.com/" target="_blank" rel="noopener">Spotify</a>
        <a class="launch-chip" href="https://music.apple.com/" target="_blank" rel="noopener">Apple Music</a>
        <a class="launch-chip" href="https://music.youtube.com/" target="_blank" rel="noopener">YT Music</a>
        <a class="launch-chip" href="https://music.amazon.com/" target="_blank" rel="noopener">Amazon</a>
      </div>
    </div>
    ${playlistPanel}
    <div class="music-actions">
      <button type="button" class="btn btn-primary btn-small" data-action="quickwin" aria-pressed="${state.quickWin}">15-Minute Quick Win</button>
      <span class="spacer"></span>
      <div class="timer" id="timer">
        <span class="timer-time" id="timer-time">${timerText()}</span>
        <button type="button" class="btn btn-small" id="timer-toggle" data-action="timer-toggle">${timerState.running ? 'Pause' : 'Start'}</button>
        <button type="button" class="icon-tiny" data-action="timer-reset" aria-label="Reset timer">↺</button>
      </div>
    </div>
  </div>`;
}
"""
start = app.index('function musicBarHTML() {')
end = app.index('function progressCardHTML() {')
old_music_bar = app[start:end]
if 'Cleaning Music Bar' not in old_music_bar or 'toggle-music-form' not in old_music_bar:
    raise SystemExit('unexpected musicBarHTML block')
app = app[:start] + new_music_bar + '\n' + app[end:]

# 3. Free intro list: do not promise the playlist to Pro.
app = rep(
    app,
    "        <li>Music Bar, Quick Win, custom colors and extra spaces need a higher tier</li>",
    "        <li>Music Bar, Quick Win and the timer need Pro. Your own playlist, custom colors and extra spaces need Ultimate</li>",
    'app.js',
)

# 4. Settings: the playlist form is Ultimate only.
old_settings = r"""        <section class="sheet-section ${isPro() ? '' : 'is-locked'}" data-sheet-section="music">
          <h3>Cleaning music <span class="tag">${isPro() ? 'Pro' : 'Locked'}</span></h3>
          <p class="sheet-note">Paste a public Spotify or YouTube Music playlist link to embed the player in your music bar.</p>
          <form class="${isPro() ? '' : 'section-preview'}" data-form="music-settings">
            <div class="field">
              <label for="settings-music-url">Playlist link</label>
              <input type="text" id="settings-music-url" name="url" inputmode="url" placeholder="https://open.spotify.com/playlist/…" value="${esc(state.music.url)}" />
            </div>
            <div class="field-row">
              <button type="submit" class="btn btn-small btn-primary">Save link</button>
              ${state.music.url ? '<button type="button" class="btn btn-small" data-action="clear-music">Remove player</button>' : ''}
            </div>
          </form>
          ${isPro() ? '' : lockedStripHTML('The Music Bar')}
        </section>"""
new_settings = r"""        <section class="sheet-section ${isUnlimited() ? '' : 'is-locked'}" data-sheet-section="music">
          <h3>Personal playlist <span class="tag">${isUnlimited() ? 'Ultimate' : 'Locked'}</span></h3>
          <p class="sheet-note">Paste a public Spotify or YouTube Music playlist link to embed the player in your music bar. Your own playlist is an Ultimate feature.</p>
          <form class="${isUnlimited() ? '' : 'section-preview'}" data-form="music-settings">
            <div class="field">
              <label for="settings-music-url">Playlist link</label>
              <input type="text" id="settings-music-url" name="url" inputmode="url" placeholder="https://open.spotify.com/playlist/…" value="${esc(isUnlimited() ? state.music.url : '')}" />
            </div>
            <div class="field-row">
              <button type="submit" class="btn btn-small btn-primary">Save link</button>
              ${isUnlimited() && state.music.url ? '<button type="button" class="btn btn-small" data-action="clear-music">Remove player</button>' : ''}
            </div>
          </form>
          ${isUnlimited() ? '' : lockedStripHTML('The personal playlist')}
        </section>"""
app = rep(app, old_settings, new_settings, 'app.js')

# 5. Click actions: playlist controls are Ultimate only.
app = rep(
    app,
    """    case 'toggle-music-form': musicFormOpen = !musicFormOpen; render(); break;
    case 'toggle-player': playerOpen = !playerOpen; render(); break;
    case 'clear-music':
      if (!isPro()) { lockToast('The music bar'); return; }""",
    """    case 'toggle-music-form':
      if (!isUnlimited()) { lockToast('The personal playlist'); return; }
      musicFormOpen = !musicFormOpen; render();
      break;
    case 'toggle-player':
      if (!isUnlimited()) { lockToast('The personal playlist'); return; }
      playerOpen = !playerOpen; render();
      break;
    case 'clear-music':
      if (!isUnlimited()) { lockToast('The personal playlist'); return; }""",
    'app.js',
)
Path('app.js').write_text(app, encoding='utf-8')

# 6. styles.css: small upsell line in the music bar.
css = Path('styles.css').read_text(encoding='utf-8')
css = rep(
    css,
    ".music-hint { font-size: 11px; color: var(--muted); margin-top: 6px; }",
    """.music-hint { font-size: 11px; color: var(--muted); margin-top: 6px; }
.music-upsell {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin-top: 8px; font-size: 11.5px; color: var(--muted);
}
.music-upsell .upgrade-badge { padding: 5px 10px 5px 9px; font-size: 11px; }""",
    'styles.css',
)
Path('styles.css').write_text(css, encoding='utf-8')

# 7. README: playlist is Ultimate, not Pro.
readme = Path('README.md').read_text(encoding='utf-8')
readme = rep(
    readme,
    "a sticky Cleaning Music Bar with a timer.\n- **Tier 3 Ultimate ($4.00/mo or $29.99/yr):** everything in Pro, plus custom colors for days, spaces, deep clean tasks and projects, extra spaces, flexible scheduling, deep cleaning tasks, special projects, a smart reset and a Completed Projects log.",
    "a sticky Cleaning Music Bar with quick launches and a timer.\n- **Tier 3 Ultimate ($4.00/mo or $29.99/yr):** everything in Pro, plus your own embedded Spotify or YouTube Music playlist in the music bar, custom colors for days, spaces, deep clean tasks and projects, extra spaces, flexible scheduling, deep cleaning tasks, special projects, a smart reset and a Completed Projects log.",
    'README.md',
)
Path('README.md').write_text(readme, encoding='utf-8')
print('patch applied')
