// Entrega o som em pedaços pequenos e em um canal só, que basta para voz.
class Som extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(2048);
    this.size = 0;
  }

  process([input]) {
    const frames = input[0]?.length ?? 0;
    for (let i = 0; i < frames; i++) {
      let sum = 0;
      for (const channel of input) sum += channel[i];
      this.chunk[this.size++] = sum / input.length;
      if (this.size === this.chunk.length) {
        this.port.postMessage(this.chunk);
        this.chunk = new Float32Array(2048);
        this.size = 0;
      }
    }
    return true;
  }
}
registerProcessor('som', Som);
