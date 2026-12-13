/**
 * Lo que se dicen los muñecos de la isla cuando se cruzan: bardean a uno que no está.
 * {x} es el nombre del bardeado. Van sin género, porque le pueden tocar a cualquiera.
 */

const CRUSHES = ["Vale", "Cande", "Guille", "Gra"];
const wow = (name: string) => `Pa, cómo está ${name}.`;
const toldMe = (name: string) => `{x} me dijo que ${name} está divina.`;

const GOSSIP = [...CRUSHES.map(wow), ...CRUSHES.map(toldMe)];

const OPENERS = [
  "{x} dijo «estoy llegando» y recién se metía a bañar.",
  "Che, ¿{x} alguna vez pagó una ronda?",
  "Le pedí a {x} que trajera hielo. Trajo excusas.",
  "¿Viste bailar a {x}? Pensé que pedía ayuda.",
  "{x} todavía me debe plata de la juntada del año pasado.",
  "{x} dice «la última y me voy» y cierra el lugar.",
  "Si {x} gana un premio, yo pido el VAR.",
  "{x} desaparece justo cuando llega la cuenta.",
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
function bag(all: string[]) {
  let left: string[] = [];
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
  const first = turn++ % 2 === 0 ? gossip() : opener();
  // «Pa, cómo está…» siempre termina mandando al frente al que no está.
  const crush = CRUSHES.find((name) => first === wow(name));
  const lines = [first, crush ? toldMe(crush) : reply()];
  if (Math.random() < 0.4) lines.push(closer());
  return lines.map((l) => l.replaceAll("{x}", victim));
}
