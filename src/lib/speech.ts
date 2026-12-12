"use client";

/**
 * Voz en off con la síntesis de voz del navegador (Web Speech API): no hay que
 * configurar nada ni pagar nada. Usa la mejor voz en español que tenga el equipo.
 */

const PREFERRED = ["es-AR", "es-419", "es-US", "es-MX", "es-ES"];

let cachedVoice: SpeechSynthesisVoice | null | undefined;
// Referencia viva: si el navegador descarta la frase en curso, nunca avisa que terminó.
const live: { utterance: SpeechSynthesisUtterance | null } = { utterance: null };

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  const es = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("es"));
  const score = (v: SpeechSynthesisVoice) => {
    const lang = v.lang.replace("_", "-");
    const i = PREFERRED.findIndex((p) => lang.toLowerCase() === p.toLowerCase());
    let s = i === -1 ? 0 : (PREFERRED.length - i) * 10;
    // Las voces "online"/"natural" (Google, Microsoft Natural) suenan mucho mejor.
    if (/natural|neural|online|google/i.test(v.name)) s += 25;
    return s;
  };
  return es.sort((a, b) => score(b) - score(a))[0] ?? null;
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/**
 * Corta el texto en oraciones (y las muy largas, en comas): Chrome deja de hablar
 * a los ~15 segundos si se le pasa todo junto.
 */
function chunks(text: string): string[] {
  return (text.match(/[^.!?…]+[.!?…]*["”»)]*\s*/g) ?? [text])
    .flatMap((s) => (s.length > 200 ? (s.match(/[^,;:]+[,;:]*\s*/g) ?? [s]) : [s]))
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/** Lee el texto en voz alta. Devuelve una función para cortarlo. */
export function speak(text: string, onEnd?: () => void): () => void {
  if (!speechSupported() || !text.trim()) {
    onEnd?.();
    return () => {};
  }
  const synth = window.speechSynthesis;
  let cancelled = false;

  const go = () => {
    if (cancelled) return;
    if (cachedVoice === undefined || cachedVoice === null) cachedVoice = pickVoice();
    const parts = chunks(text);
    const say = (i: number) => {
      if (cancelled) return;
      if (i >= parts.length) {
        onEnd?.();
        return;
      }
      const u = new SpeechSynthesisUtterance(parts[i]);
      if (cachedVoice) {
        u.voice = cachedVoice;
        u.lang = cachedVoice.lang;
      } else {
        u.lang = "es-AR";
      }
      u.rate = 1.2;
      u.pitch = 1;
      u.onend = () => say(i + 1);
      u.onerror = () => say(i + 1);
      live.utterance = u;
      synth.speak(u);
    };
    synth.cancel();
    say(0);
  };

  // En Chrome las voces cargan de forma asíncrona la primera vez.
  if (synth.getVoices().length === 0) {
    let started = false;
    const onVoices = () => {
      if (started) return;
      started = true;
      synth.removeEventListener("voiceschanged", onVoices);
      go();
    };
    synth.addEventListener("voiceschanged", onVoices);
    setTimeout(onVoices, 800);
  } else {
    go();
  }

  return () => {
    cancelled = true;
    live.utterance = null;
    synth.cancel();
  };
}

/** Llamar en un clic (botón "Comenzar"): algunos navegadores solo hablan después de un gesto del usuario. */
export function unlockSpeech() {
  if (!speechSupported()) return;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  window.speechSynthesis.speak(u);
}
