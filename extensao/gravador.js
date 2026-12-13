// Documento invisível que escuta a aba do episódio e recorta a fala de uma frase guardada.
// O som fica só na memória, no máximo KEEP_MS, e é descartado. Nada é gravado sem o usuário guardar a frase.
(() => {
  const KEEP_MS = 60_000;
  const MAX_CLIP_MS = 15_000;

  let recording; // { tabId, stream, context, chunks, since }

  const stop = () => {
    const { stream, context } = recording ?? {};
    recording = undefined;
    stream?.getTracks().forEach(track => track.stop());
    void context?.close();
  };

  const start = async ({ streamId, tabId }) => {
    stop();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } }
    });
    const context = new AudioContext({ latencyHint: 'interactive' });
    const source = context.createMediaStreamSource(stream);
    // Captar a aba tira o som dela dos alto-falantes; isto devolve
    source.connect(context.destination);
    await context.audioWorklet.addModule('gravador-som.js');
    const worklet = new AudioWorkletNode(context, 'som', { numberOfOutputs: 0 });
    source.connect(worklet);

    const current = { tabId, stream, context, chunks: [], since: Date.now() };
    const chunkMs = 2048 / context.sampleRate * 1000;
    worklet.port.onmessage = ({ data }) => {
      // Com o vídeo pausado só vem silêncio absoluto. Sem ele, a pausa não entra no recorte nem apaga o começo da fala
      if (data.every(value => value === 0)) return;
      const now = Date.now();
      current.chunks.push({ start: now - chunkMs, end: now, data });
      while (current.chunks.length * chunkMs > KEEP_MS) current.chunks.shift();
    };
    stream.getAudioTracks()[0].onended = () => {
      if (recording !== current) return;
      stop();
      chrome.runtime.sendMessage({ type: 'audio-ended', tabId }).catch(() => {});
    };
    recording = current;
  };

  const encode = async (samples, sampleRate) => {
    const context = new AudioContext({ sampleRate });
    try {
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.copyToChannel(samples, 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const output = context.createMediaStreamDestination();
      output.channelCount = 1;
      source.connect(output);
      // AAC toca em qualquer celular; Opus é a reserva
      const mimeType = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(output.stream, { mimeType, audioBitsPerSecond: 48_000 });
      const parts = [];
      recorder.ondataavailable = ({ data }) => parts.push(data);
      const finished = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = ({ error }) => reject(error); });
      source.onended = () => recorder.stop();
      recorder.start();
      source.start();
      await finished;
      return new Blob(parts, { type: mimeType.split(';')[0] });
    } finally {
      void context.close();
    }
  };

  const toDataUrl = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  const cut = async ({ start: from, end: to }) => {
    // Ligado no meio da fala: um áudio sem começo atrapalha mais do que ajuda
    if (!recording || from < recording.since) return undefined;
    const chunks = recording.chunks.filter(c => c.end > from && c.start < to);
    const { sampleRate } = recording.context;
    const size = Math.min(chunks.length, Math.floor(MAX_CLIP_MS / 1000 * sampleRate / 2048));
    if (size * 2048 / sampleRate < 0.3) return undefined;
    const samples = new Float32Array(size * 2048);
    chunks.slice(0, size).forEach(({ data }, i) => samples.set(data, i * 2048));
    return toDataUrl(await encode(samples, sampleRate));
  };

  chrome.runtime.onMessage.addListener((message, { tab }, respond) => {
    if (message.target !== 'gravador') return false;
    const mine = !!recording && tab?.id === recording.tabId;
    if (message.type === 'state') respond({ on: mine, since: recording?.since });
    // Tocado aqui, o toque não entra no áudio que está sendo captado da aba
    if (message.type === 'chime') {
      globalThis.memorizeTocar(message.all).then(played => respond({ played }), err => respond({ error: String(err) }));
      return true;
    }
    if (message.type === 'stop') { if (mine) stop(); respond({ on: false }); }
    if (message.type === 'start') {
      start(message).then(() => respond({ on: true }), err => { stop(); respond({ on: false, error: String(err) }); });
      return true;
    }
    if (message.type === 'cut') {
      if (!mine) { respond({}); return false; }
      cut(message).then(dataUrl => respond({ dataUrl }), err => respond({ error: String(err) }));
      return true;
    }
    return false;
  });
})();
