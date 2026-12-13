// Toque curto de meta concluída, feito na hora, sem arquivo de som. Com tudo do dia feito, ganha uma nota a mais.
globalThis.memorizeTocar = async all => {
  const context = new AudioContext();
  try {
    // Sem nenhum clique na página o navegador não deixa tocar; o aviso na tela continua valendo
    if (context.state === 'suspended') await Promise.race([context.resume(), new Promise(resolve => { setTimeout(resolve, 1000); })]);
    if (context.state !== 'running') return false;
    const notes = all ? [659.25, 783.99, 1046.5] : [659.25, 987.77];
    notes.forEach((frequency, i) => {
      const start = context.currentTime + 0.05 + i * 0.16;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.16, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.7);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.7);
    });
    await new Promise(resolve => { setTimeout(resolve, 1300); });
    return true;
  } finally {
    void context.close();
  }
};
