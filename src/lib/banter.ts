/**
 * Lo que se dicen los muñecos de la isla cuando se cruzan: bardean a uno que no está.
 * {x} es el nombre del bardeado. Van sin género, porque le pueden tocar a cualquiera.
 */

/** Si la frase tiene respuesta fija, va segunda; si no, se contesta con una de REPLIES. */
const GOSSIP: [string, string?][] = [
  ["Pa, cómo está Vale.", "{x} me dijo que Vale está divina."],
  ["Pa, cómo está Cande.", "{x} me dijo que Cande está divina."],
  ["Pa, cómo está Guille.", "{x} me dijo que Guille está divina."],
  ["Pa, cómo está Gra.", "{x} me dijo que Gra está divina."],
  ["{x} me dijo que Vale está divina."],
  ["{x} me dijo que Cande está divina."],
  ["{x} me dijo que Guille está divina."],
  ["{x} me dijo que Gra está divina."],
];

const OPENERS = [
  "Che, ¿{x} alguna vez pagó una ronda?",
  "¿Viste bailar a {x}? Pensé que pedía ayuda.",
  "{x} todavía me debe plata de la juntada del año pasado.",
  "Si {x} gana un premio, yo pido el VAR.",
  "{x} desaparece justo cuando llega la cuenta.",
  "{x} clava el visto y después dice que no tenía señal.",
  "{x} cuenta siempre la misma anécdota, y cada año le agrega algo.",
  "Si {x} maneja, yo voy caminando.",
  "{x} pone música y se vacía la fiesta.",
  "{x} mandó un audio de ocho minutos para decir que no viene.",
  "{x} empezó el gimnasio. Duró lo que dura una historia de Instagram.",
  "{x} juega al truco y las señas se ven desde la otra isla.",
];

const REPLIES = [
  "Jajaja, pará que está por ahí.",
  "Lo peor es que se lo toma como un halago.",
  "Yo no dije nada, pero sí.",
  "Igual se le quiere. Poquito.",
  "Hay capturas. Muchas.",
  "Que no se entere, que se pone a llorar.",
  "Clásico de {x}.",
  "¿Y quién invitó a {x}?",
];

const CLOSERS = [
  "Shhh, hacé como que hablamos del clima.",
  "Vos no digas que fui yo.",
  "Esto queda entre nosotros y toda la isla.",
];

/** Saca al azar sin repetir hasta que se usaron todas. */
function bag<T>(all: T[]) {
  let left: T[] = [];
  return () => {
    if (left.length === 0) left = [...all];
    return left.splice(Math.floor(Math.random() * left.length), 1)[0];
  };
}

const gossip = bag(GOSSIP);
const opener = bag(OPENERS);
const reply = bag(REPLIES);
const closer = bag(CLOSERS);

let turn = 0;

/** Las frases de una charla, en orden: habla uno, contesta el otro y a veces remata el primero. */
export function banter(victim: string): string[] {
  // Una y una: chusmerío, bardeo, chusmerío…
  const [first, answer] = turn++ % 2 === 0 ? gossip() : [opener()];
  const lines = [first, answer ?? reply()];
  if (Math.random() < 0.4) lines.push(closer());
  return lines.map((l) => l.replaceAll("{x}", victim));
}
