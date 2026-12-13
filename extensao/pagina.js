// Roda junto com a página da Netflix, único lugar onde o estado do player é visível.
// A Netflix não documenta nada disto: cada leitura pode falhar, e o painel funciona sem ela.
(() => {
  const playerApp = () => window.netflix?.appContext?.state?.playerApp;

  const attempt = read => {
    try { return read(); } catch { return undefined; }
  };

  const readSession = () => {
    const id = location.pathname.match(/\/watch\/(\d+)/)?.[1];
    if (!id) return undefined;
    const sessions = attempt(() => Object.entries(playerApp().getState().videoPlayer.playbackStateBySessionId).filter(([, s]) => s)) ?? [];
    // A prévia de um catálogo também abre sessão; a do filme é a do endereço
    const [sessionId, session] = sessions.find(([, s]) => String(s.videoId) === id) ?? [];
    if (session) {
      const language = attempt(() => playerApp().getAPI().videoPlayer.getVideoPlayerBySessionId(sessionId).getTimedTextTrack()?.bcp47);
      return { videoId: id, positionMs: session.currentTime, durationMs: session.duration, playing: !!session.playing, language };
    }
    // Sem o estado do player, o próprio elemento de vídeo ainda diz se está tocando
    const video = document.querySelector('video');
    return video ? { videoId: id, positionMs: video.currentTime * 1000, durationMs: video.duration * 1000, playing: !video.paused && video.readyState > 2 } : undefined;
  };

  const fetchMedia = async videoId => {
    const response = await fetch(`/nq/website/memberapi/release/metadata?languages=en-US&movieid=${videoId}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { video } = await response.json();
    const showId = String(video.id ?? videoId);
    if (video.type !== 'show') return { showId, kind: 'movie', title: video.title };
    // `currentEpisode` pode ser o último assistido; o que está tocando é o do endereço
    for (const season of video.seasons) {
      const episode = season.episodes.find(e => String(e.id) === videoId);
      if (episode) return { showId, kind: 'series', title: video.title, season: season.seq, episode: episode.seq };
    }
    throw new Error('episódio fora da lista');
  };

  let current = { videoId: '' };
  setInterval(() => {
    const session = readSession();
    if (session && session.videoId !== current.videoId) {
      const request = { videoId: session.videoId };
      current = request;
      fetchMedia(session.videoId).then(media => { request.media = media; }, () => { request.failed = true; });
    }
    window.postMessage({ from: 'memorize-page', session, media: current.media, mediaFailed: !!current.failed }, location.origin);
  }, 500);
})();
