/**
 * Lo que se dicen los muñecos de la isla cuando se cruzan: bardean a uno que no está.
 * {x} es el nombre del bardeado. Van sin género, porque le pueden tocar a cualquiera.
 */

const CRUSHES = ["Vale", "Cande", "Guille", "Gra"];
const wow = (name: string) => `Pa, cómo está ${name}.`;
const toldMe = (name: string) => `{x} me dijo que ${name} está divina.`;

const OPENERS = [
  ...CRUSHES.map(wow),
  ...CRUSHES.map(toldMe),
  "{x} dijo «estoy llegando» y recién se metía a bañar.",
  "Che, ¿{x} alguna vez pagó una ronda?",
  "{x} clava el visto y después dice que no tenía señal.",
  "Le pedí a {x} que trajera hielo. Trajo excusas.",
  "{x} se votó en todos los premios, te lo firmo.",
  "¿Viste bailar a {x}? Pensé que pedía ayuda.",
  "{x} cuenta siempre la misma anécdota, y cada año le agrega algo.",
  "A {x} lo único que le corre es el delivery.",
  "{x} todavía me debe plata de la juntada del año pasado.",
  "{x} dice «la última y me voy» y cierra el lugar.",
  "{x} lava un vaso y quiere un aplauso.",
  "Si {x} maneja, yo voy caminando.",
  "{x} pone música y se vacía la fiesta.",
  "{x} canta en la ducha y el agua se corta sola.",
  "El GPS le dice a {x} «hacé lo que quieras».",
  "{x} opina de todo y no acierta nada.",
  "{x} mandó un audio de ocho minutos para decir que no viene.",
  "{x} llegó tarde hasta a la foto grupal.",
  "{x} empezó el gimnasio. Duró lo que dura una historia de Instagram.",
  "Dicen que {x} una vez llegó en hora. Yo no lo creo.",
  "{x} pide «un poquito» y te deja sin papas.",
  "{x} juega al truco y las señas se ven desde la otra isla.",
  "{x} cocinó una vez y todavía hablamos de eso. Mal.",
  "{x} tiene menos batería social que mi celular.",
  "{x} se cree el alma de la fiesta y es quien pide bajar la música.",
  "Si {x} gana un premio, yo pido el VAR.",
  "{x} ensayó el discurso. No tiene ni una nominación.",
  "A {x} le explicás un chiste y te pide los subtítulos.",
  "{x} desaparece justo cuando llega la cuenta.",
  "{x} dijo que hoy no tomaba. Hace tres vasos de eso.",
];

const REPLIES = [
  "Y eso que hoy vino con lo mejor que tiene.",
  "Jajaja, pará que está por ahí.",
  "Lo peor es que se lo toma como un halago.",
  "Yo no dije nada, pero sí.",
  "Eso no es nada, esperá a la segunda botella.",
  "Igual se le quiere. Poquito.",
  "Y después se pregunta por qué no le avisamos.",
  "¿{x}? Un caso perdido.",
  "Le hacemos un premio solo para eso.",
  "Hay capturas. Muchas.",
  "Que no se entere, que se pone a llorar.",
  "Clásico de {x}.",
  "Con {x} no hay garantía ni devolución.",
  "¿Y quién invitó a {x}?",
  "No me hagas acordar.",
  "{x} nos está mirando. Saludá y sonreí.",
];

const CLOSERS = [
  "Bueno, disimulá.",
  "Shhh, hacé como que hablamos del clima.",
  "Yo le dije «te quiero» una vez y me arrepentí.",
  "Vos no digas que fui yo.",
  "Después se lo decimos en la cara. O no.",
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

const opener = bag(OPENERS);
const reply = bag(REPLIES);
const closer = bag(CLOSERS);

/** Las frases de una charla, en orden: habla uno, contesta el otro y a veces remata el primero. */
export function banter(victim: string): string[] {
  const first = opener();
  // «Pa, cómo está…» siempre termina mandando al frente al que no está.
  const crush = CRUSHES.find((name) => first === wow(name));
  const lines = [first, crush ? toldMe(crush) : reply()];
  if (Math.random() < 0.4) lines.push(closer());
  return lines.map((l) => l.replaceAll("{x}", victim));
}
