// Roda junto com a página da Netflix, único lugar onde o estado do player é visível.
// A Netflix não documenta nada disto: cada leitura pode falhar e vira `undefined`.
(() => {
  const playerApp = () => window.netflix?.appContext?.state?.playerApp;

  const readSession = () => {
    try {
      const sessions = Object.entries(playerApp()?.getState()?.videoPlayer?.playbackStateBySessionId ?? {}).filter(([, s]) => s);
      // A prévia de um catálogo também abre sessão; a do filme é a do endereço
      const id = location.pathname.match(/\/watch\/(\d+)/)?.[1];
      const [sessionId, session] = sessions.find(([, s]) => String(s.videoId) === id) ?? sessions.find(([, s]) => s.playing) ?? [];
      return session && { sessionId, videoId: String(session.videoId), positionMs: session.currentTime, playing: !!session.playing };
    } catch {
      return undefined;
    }
  };

  const fetchMedia = async videoId => {
    const response = await fetch(`/nq/website/memberapi/release/metadata?languages=en-US&movieid=${videoId}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { video } = await response.json();
    if (video.type !== 'show') return { kind: 'movie', title: video.title };
    // `currentEpisode` pode ser o último assistido; o que está tocando é o do endereço
    for (const season of video.seasons) {
      const episode = season.episodes.find(e => String(e.id) === videoId);
      if (episode) return { kind: 'series', title: video.title, season: season.seq, episode: episode.seq, episodeTitle: episode.title };
    }
    throw new Error('episódio fora da lista');
  };

  let media = { videoId: '' };
  const tick = () => {
    const session = readSession();
    if (session && session.videoId !== media.videoId) {
      const current = { videoId: session.videoId };
      media = current;
      fetchMedia(session.videoId).then(value => { current.value = value; }, err => { current.error = err.message; });
    }
    window.postMessage({ memorize: 'player', session, media: media.value, mediaError: media.error }, location.origin);
  };
  setInterval(tick, 500);

  window.addEventListener('message', ({ source, data }) => {
    if (source !== window || data?.memorize !== 'seek') return;
    try {
      const { sessionId } = readSession();
      playerApp().getAPI().videoPlayer.getVideoPlayerBySessionId(sessionId).seek(data.positionMs);
    } catch (err) {
      console.warn('Memorize: não foi possível mudar a posição.', err);
    }
  });
})();
