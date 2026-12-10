// Watch tracking for both YouTube embeds and self-hosted video.
(function () {
  var data = document.getElementById('player-data');
  if (!data) return;

  var partId = Number(data.dataset.partId);
  var ytId = data.dataset.youtubeId;
  var hasFile = data.dataset.hasFile === '1';

  var duration = parseFloat(data.dataset.duration || '0') || 0;
  var maxPos = parseFloat(data.dataset.position || '0') || 0;
  var completed = data.dataset.completed === '1';

  var unsent = 0;
  var lastPos = null;
  var playing = false;
  var lastSend = 0;

  var statusEl = document.getElementById('status');
  var pill = document.getElementById('done-pill');
  var barEl = document.querySelector('.card .bar.lg span');
  var pctEl = document.querySelector('.big-pct.small');

  function fmt(s) {
    s = Math.max(0, Math.round(s || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function render() {
    var pct = duration > 0 ? Math.min(100, (maxPos / duration) * 100) : 0;
    if (barEl) barEl.style.width = pct + '%';
    if (pctEl) pctEl.textContent = Math.round(pct) + '%';
    if (statusEl && duration > 0 && maxPos > 0) {
      statusEl.textContent = 'وقفت عند ' + fmt(maxPos) + ' من ' + fmt(duration);
    }
  }

  function send(useBeacon) {
    if (unsent < 1 && !(maxPos > 0)) return;
    var payload = JSON.stringify({
      partId: partId,
      position: Math.round(maxPos),
      duration: Math.round(duration),
      played: Math.round(unsent),
    });
    var sentPlayed = unsent;
    unsent = 0;
    lastSend = Date.now();
    if (useBeacon && navigator.sendBeacon) {
      navigator.sendBeacon('/api/progress', new Blob([payload], { type: 'application/json' }));
      return;
    }
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.completed && !completed) {
          completed = true;
          if (pill) { pill.textContent = 'خلصت الجزء ده'; pill.classList.add('ok'); }
        }
      })
      .catch(function () { unsent += sentPlayed; });
  }

  function tick(pos) {
    if (pos == null || !isFinite(pos)) return;
    if (lastPos != null && playing) {
      var d = pos - lastPos;
      if (d > 0 && d < 3) unsent += d;
    }
    if (pos > maxPos) maxPos = pos;
    lastPos = pos;
    render();
  }

  // ---- local file ----
  if (hasFile) {
    var video = document.getElementById('v');
    if (video) {
      video.addEventListener('loadedmetadata', function () {
        duration = video.duration || duration;
        if (maxPos > 5 && maxPos < (duration || 1e9) - 10 && !completed) video.currentTime = maxPos;
        render();
      });
      video.addEventListener('play', function () { playing = true; lastPos = video.currentTime; });
      video.addEventListener('pause', function () { playing = false; send(false); });
      video.addEventListener('timeupdate', function () { tick(video.currentTime); });
      video.addEventListener('ended', function () { playing = false; send(false); });
    }
  }

  // ---- youtube ----
  var ytPlayer = null;
  if (ytId) {
    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
    window.onYouTubeIframeAPIReady = function () {
      ytPlayer = new window.YT.Player('yt', {
        videoId: ytId,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: function (e) {
            duration = e.target.getDuration() || duration;
            if (maxPos > 5 && maxPos < duration - 10 && !completed) e.target.seekTo(maxPos, true);
            render();
          },
          onStateChange: function (e) {
            var YT = window.YT;
            playing = e.data === YT.PlayerState.PLAYING;
            if (playing) lastPos = e.target.getCurrentTime();
            if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) send(false);
          },
        },
      });
    };
  }

  setInterval(function () {
    if (ytPlayer && ytPlayer.getCurrentTime) tick(ytPlayer.getCurrentTime());
    if (Date.now() - lastSend > 10000) send(false);
  }, 1000);

  window.addEventListener('pagehide', function () { send(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') send(true);
  });

  render();
})();
