import { findMissedWords, pronunciationSimilarity } from './phoneticScoring';
import { diffWords, type DiffWord } from './srs';

export interface ShadowingAttempt {
  spoken: string;
  score: number;
  diff: DiffWord[];
  missedWords: string[];
}

export const PASS_SCORE = 80;

const toWords = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9'\s]/g, ' ').replace(/'/g, '')
    .split(/\s+/).filter(Boolean);

/** Compara o que foi dito com a frase, com a mesma tolerância a sotaque do karaokê. */
export function evaluateAttempt(spoken: string, expected: string): ShadowingAttempt {
  const spokenWords = toWords(spoken);
  const expectedWords = toWords(expected);
  return {
    spoken,
    score: pronunciationSimilarity(spokenWords, expectedWords),
    diff: diffWords(spoken, expected),
    missedWords: findMissedWords(spokenWords, expectedWords)
  };
}

const getRecognition = () => (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
export const isSpeechRecognitionSupported = () => !!getRecognition();

/** Ouve uma frase em inglês. Resolve com '' se nada foi dito. */
export function listenOnce(signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve('');
    const recognition = new (getRecognition())();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;

    let transcript = '';
    const abort = () => recognition.abort();
    signal.addEventListener('abort', abort, { once: true });
    recognition.onresult = (event: any) => { transcript = event.results[0][0].transcript; };
    recognition.onerror = (event: any) => {
      // Silêncio e cancelamento não são falhas
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      reject(new Error(event.error === 'not-allowed'
        ? 'Acesso ao microfone negado. Libere o microfone nas permissões do site.'
        : 'Não foi possível reconhecer a fala. Verifique o microfone e a internet.'));
    };
    recognition.onend = () => {
      signal.removeEventListener('abort', abort);
      resolve(transcript);
    };
    recognition.start();
  });
}

/** Lê a frase com a voz do sistema e resolve quando termina. */
export function speakSentence(text: string, options: { rate: number; voice?: string }, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const synth = window.speechSynthesis;
    if (!synth || signal.aborted) return resolve();
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = options.rate;
    const voice = options.voice && synth.getVoices().find(v => v.name === options.voice);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    const abort = () => { synth.cancel(); resolve(); };
    signal.addEventListener('abort', abort, { once: true });
    utterance.onend = utterance.onerror = () => {
      signal.removeEventListener('abort', abort);
      resolve();
    };
    synth.speak(utterance);
  });
}

/** Toca só um trecho do áudio, de `start` a `end` segundos. */
export async function playSegment(file: Blob, start: number, end: number, rate: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  const url = URL.createObjectURL(file);
  const audio = new Audio(url);
  let timer: ReturnType<typeof setInterval> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener('abort', () => resolve(), { once: true });
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('Não foi possível reproduzir este trecho do áudio.'));
      audio.onloadedmetadata = () => {
        audio.currentTime = start;
        audio.playbackRate = rate;
        audio.play().catch(reject);
        // `timeupdate` dispara poucas vezes por segundo e deixaria vazar a frase seguinte
        timer = setInterval(() => { if (audio.currentTime >= end) resolve(); }, 30);
      };
    });
  } finally {
    clearInterval(timer);
    audio.onerror = null;
    audio.pause();
    URL.revokeObjectURL(url);
  }
}
