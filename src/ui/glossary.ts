export const glossary = [
  ['Ablazione', 'Maschera che spegne l’uscita di un neurone nascosto e congela i parametri incidenti durante il training.', ['ablazione', 'ablazioni', 'ablato', 'ablata', 'ablati', 'ablate']],
  ['Backpropagation', 'Applica la regola della catena per propagare i gradienti all’indietro.', ['backpropagation', 'backpropagazione']],
  ['BCE — Binary Cross-Entropy', 'Entropia incrociata binaria, usata con la sigmoid per target 0 o 1. Per ogni uscita vale −[y ln(a) + (1 − y) ln(1 − a)], dove y è il target e a è l’uscita. Penalizza fortemente le previsioni sicure ma errate.', ['BCE', 'Binary Cross-Entropy', 'entropia incrociata binaria']],
  ['CE — Cross-Entropy', 'Entropia incrociata, usata con la softmax nella classificazione multiclasse. Vale −Σ yᵢ ln(aᵢ), dove yᵢ vale 1 per la classe corretta e 0 per le altre, mentre aᵢ è la probabilità prevista per la classe i. Diminuisce quando cresce la probabilità assegnata alla classe corretta.', ['CE', 'Cross-Entropy', 'entropia incrociata']],
  ['Epoca e batch', 'Un’epoca visita tutto il training; un batch raggruppa campioni per un aggiornamento.', ['epoca', 'epoche', 'batch']],
  ['Feature e target', 'La feature è una caratteristica misurata. Il target è il risultato atteso.', ['feature', 'features', 'target', 'targets']],
  ['Gradiente e learning rate', 'Il gradiente misura la sensibilità della loss; η regola il passo di aggiornamento.', ['gradiente', 'gradienti', 'learning rate']],
  ['Logit', 'Punteggio grezzo di un neurone di uscita prima di applicare sigmoid o softmax. Corrisponde alla pre-attivazione z = Σ wᵢxᵢ + b e può assumere qualsiasi valore reale. La sigmoid trasforma un logit in una probabilità, mentre la softmax trasforma insieme i logits delle classi.', ['logit', 'logits']],
  ['Loss', 'Misura l’errore tra output e target. MSE per valori numerici, BCE per classificazione binaria, CE per classi multiple.', ['loss']],
  ['MSE — Mean Squared Error', 'Errore quadratico medio, pari alla media dei quadrati delle differenze tra uscite e target, (aᵢ − yᵢ)². È usato soprattutto nella regressione e dà maggiore peso agli errori grandi.', ['MSE', 'Mean Squared Error', 'errore quadratico medio']],
  ['Overfitting', 'Il modello aderisce troppo ai dati di training. È possibile che la loss validation cresca mentre quella train diminuisce.', ['overfitting']],
  ['Peso e bias', 'Il peso regola il contributo di un ingresso, il bias sposta l’intercetta del neurone.', ['peso', 'pesi', 'bias']],
  ['Precision, recall e F1', 'Precision = veri positivi / predetti positivi; recall = veri positivi / positivi reali; F1 = media armonica delle due.', ['precision', 'recall', 'F1']],
  ['Seed', 'Valore che determina la sequenza pseudocasuale per inizializzazione, generazione e shuffle.', ['seed']],
  ['Sigmoid', '1/(1+e⁻ᶻ), produce un valore tra 0 e 1.', ['sigmoid', 'sigmoide']],
  ['Softmax', 'Trasforma un vettore di logits in valori positivi con somma unitaria; la classe è l’argmax.', ['softmax']],
  ['Tanh, ReLU, identità', 'Tanh produce valori tra −1 e 1; ReLU vale max(0,z); identità restituisce z.', ['tanh', 'ReLU', 'identità']],
  ['Validation e test', 'Validation confronta le configurazioni. Test misura la qualità finale su dati riservati.', ['validation', 'validazione', 'test']],
] as const

const entries = new Map(glossary.flatMap(entry => entry[2].map(alias => [alias.toLowerCase(), entry] as const)))
const alternatives = [...entries.keys()].sort((a, b) => b.length - a.length).map(alias => alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')

export function glossaryMatches(text: string) {
  return [...text.matchAll(pattern)].flatMap(match => {
    const word = match[0]
    const entry = entries.get(word.toLowerCase())
    // The lowercase Italian pronoun "ce" is not the acronym CE.
    return entry && (word.toLowerCase() !== 'ce' || word === 'CE') ? [{ word, index: match.index, entry }] : []
  })
}

export function glossaryDescription(text: string): string | undefined {
  const definitions = new Set(glossaryMatches(text).map(({ entry }) => entry[1]))
  return definitions.size ? [...definitions].join('\n\n') : undefined
}
