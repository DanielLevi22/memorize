/**
 * Leitura de material de estudo em inglês com a tradução em português no mesmo texto.
 *
 * PDFs de aula costumam trazer o texto corrido, depois o mesmo texto linha a linha com a tradução,
 * e no meio disso explicações, exemplos, cabeçalhos e rodapés. Separar os idiomas aqui, por regra,
 * garante que a frase em inglês nunca chegue à IA misturada com português.
 */

export interface StudyLine {
  original: string;
  /** Vazio quando o texto não trouxe a tradução. */
  translated: string;
  /** Explicações e exemplos que vinham logo depois da frase. */
  context?: string;
}

const EN_WORDS = new Set((
  'the and of to in is that was he she it with his her on you i they we at be this have has had from are were my your our their its ' +
  'but not if what when where who which how why will would could should can may must there here than then them him us an or by about into ' +
  'out up down so just only some any all been being did does get got go going went gonna gotta wanna know think like one two people time ' +
  'work life love good great new first last more most other another very really because before after over again never always every much many ' +
  'good morning yes please thank thanks hello stop look looking keep make made take say said see want need let still even back well way'
).split(' '));

const PT_WORDS = new Set((
  'o e os um uma uns umas de da dos das em na nos nas num numa que se com por pelo pela para pra ao aos à às é não sim eu ele ela eles elas ' +
  'você vocês nós seu sua seus suas meu minha meus minhas isso isto esse essa este esta aquele aquela aquilo foi ser são está estão estava ' +
  'ter tem têm tinha vai vão mas mais muito muita já quando como onde quem porque então também só até sem sobre entre depois antes sempre ' +
  'nunca nada tudo todo toda todos todas bem bom boa fazer faz fez era eram há lembre observe exemplo exemplos atente significa frase texto ' +
  'mundo vida tempo coisa anos dia trabalho gosto obrigado obrigada olá agora aqui ali assim qualquer ainda'
).split(' '));

type Language = 'en' | 'pt' | 'unknown';

/** Idioma provável de um trecho. Palavras que existem nos dois ("a", "as", "do", "no"...) não contam. */
export function detectLanguage(text: string): Language {
  const words = text.toLowerCase().replace(/[’‘]/g, "'").match(/[a-zà-ÿ']+/g) || [];
  let en = 0;
  let pt = 0;
  for (const raw of words) {
    const word = raw.replace(/^'+|'+$/g, '');
    if (EN_WORDS.has(word) || /'(s|t|m|re|ve|ll|d)$/.test(word)) en++;
    else if (PT_WORDS.has(word)) pt++;
    else if (/[ãõçáéíóúâêôà]/.test(word)) pt += 2;
  }
  if (en === pt) return 'unknown';
  return en > pt ? 'en' : 'pt';
}

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
const lettersOnly = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
/** A frase acabou: pontuação final, talvez seguida de aspas ou parênteses. */
const endsSentence = (text: string) => /[.!?…:]["'”’)]*$/.test(text);
const countSentences = (text: string) => (text.match(/[.!?…]+["'”’)]*(?=\s|$)/g) || []).length;
const startsUppercase = (text: string) => /^["'“‘(¿¡]*[A-ZÀ-Þ0-9]/.test(text);
/** "You have to = Você tem que…": equivalência dada numa explicação, não uma frase do texto. */
const isEquivalence = (text: string) => /\s=(\s|$)/.test(text);

/** Número de página, aviso de direitos autorais ou código de identificação da cópia. */
const isPageMark = (line: string) =>
  /^(p[aá]g(ina|e)?\.?\s*)?\d+(\s*(de|of|\/)\s*\d+)?$/i.test(line)
  || /^page\s+\d+/i.test(line)
  || /^-+\s*page \d+\s*-+$/i.test(line)
  || /^(©|\(c\)\s|copyright\b)/i.test(line)
  || /^[A-Za-z0-9+/]{10,}={1,2}$/.test(line);

/** Linhas do texto sem cabeçalhos, rodapés e números de página. */
export function cleanPdfLines(text: string): string[] {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const marks = lines.map(isPageMark);

  // Cabeçalho é a linha que sempre se repete colada a uma marca de página. Refrão não é, nem a
  // frase da lição que por acaso abre duas páginas: ela tem pontuação ou continua na linha de baixo
  const seen = new Map<string, { total: number; besideMark: number; isText: boolean }>();
  lines.forEach((line, i) => {
    const count = seen.get(line) || { total: 0, besideMark: 0, isText: /[.!?…:;,]["'”’)]*$/.test(line) };
    count.total++;
    if (marks[i - 1] || marks[i + 1]) count.besideMark++;
    if (!marks[i + 1] && /^[a-zà-ÿ]/.test(lines[i + 1] || '')) count.isText = true;
    seen.set(line, count);
  });
  const isHeader = (line: string) => {
    const { total, besideMark, isText } = seen.get(line)!;
    return !isText && total > 1 && besideMark === total;
  };
  return lines.filter((line, i) => !marks[i] && !isHeader(line));
}

/** Uma linha deste tamanho sem ponto final foi cortada pela margem da página, não pelo autor. */
const WRAPPED_LINE_LENGTH = 55;

/** Divide o texto em frases, juntando antes as linhas que a página cortou no meio. */
export function splitIntoSentences(lines: string[]): string[] {
  const paragraphs: string[] = [];
  let previous = '';
  for (const line of lines) {
    const continues = previous && !endsSentence(previous)
      && (previous.length >= WRAPPED_LINE_LENGTH || /^[a-zà-ÿ]/.test(line));
    if (continues) paragraphs[paragraphs.length - 1] += ` ${line}`;
    else paragraphs.push(line);
    previous = line;
  }
  // Fim de frase seguido de maiúscula ou número, ignorando abreviações como "Dr."
  return paragraphs.flatMap(p => p
    .replace(/(?<!\b(?:Dr|Mr|Ms|Mrs|Jr|Sr|vs|Prof|St|i\.e|e\.g))([.!?]["'”’]?)\s+(?=["'“‘]?[A-Z0-9À-Þ])/g, '$1\n')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean));
}

interface Run {
  language: 'en' | 'pt';
  lines: string[];
}

/** Agrupa as linhas seguidas do mesmo idioma. */
function groupByLanguage(lines: string[]): Run[] {
  const runs: Run[] = [];
  let previous = '';
  for (const line of lines) {
    const current = runs[runs.length - 1];
    let language: Run['language'];
    const detected = detectLanguage(line);
    if (isEquivalence(line)) language = 'pt';
    else if (current && /=$/.test(previous)) language = current.language;
    else if (detected !== 'unknown') language = detected;
    else if (!current) language = 'en';
    // Sem pista: continua a frase aberta ou, se ela acabou, é a vez do outro idioma
    else if (endsSentence(previous)) language = current.language === 'en' ? 'pt' : 'en';
    else language = current.language;

    if (current?.language === language) current.lines.push(line);
    else runs.push({ language, lines: [line] });
    previous = line;
  }
  return runs;
}

/** Os tamanhos são compatíveis com um trecho ser a tradução do outro? */
function isPlausibleTranslation(original: string, translated: string): boolean {
  // "Exemplos:" apresenta o que vem depois; não traduz o que veio antes
  if (/:$/.test(translated) && !/[:,]$/.test(original)) return false;
  const en = countWords(original);
  const pt = countWords(translated);
  return Math.abs(en - pt) <= 4 || (pt / en >= 0.4 && pt / en <= 2.5);
}

/** Separa a tradução da explicação que vem logo depois dela, no mesmo idioma. */
function splitTranslation(original: string, lines: string[]): { translated: string; note: string[] } {
  const sentences = countSentences(original);
  for (let i = 1; i < lines.length; i++) {
    const soFar = lines.slice(0, i).join(' ');
    if (isEquivalence(lines[i])
      || (endsSentence(lines[i - 1]) && startsUppercase(lines[i]) && countSentences(soFar) >= sentences)) {
      return { translated: soFar, note: lines.slice(i) };
    }
  }
  return { translated: lines.join(' '), note: [] };
}

type Item =
  | { kind: 'pair'; original: string; translated: string }
  | { kind: 'english'; lines: string[] }
  | { kind: 'note'; text: string };

function pairRuns(runs: Run[]): Item[] {
  const items: Item[] = [];
  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
    if (run.language === 'pt') {
      items.push({ kind: 'note', text: run.lines.join(' ') });
      continue;
    }
    const next = runs[r + 1];
    // A frase traduzida pode vir colada ao fim do texto corrido: tenta o trecho todo e depois finais menores
    const starts = run.lines.map((_, i) => i)
      .filter(i => i === 0 || (endsSentence(run.lines[i - 1]) && startsUppercase(run.lines[i])));
    const candidates = next ? starts
      .map(start => {
        const original = run.lines.slice(start).join(' ');
        return { start, original, ...splitTranslation(original, next.lines) };
      })
      .filter(m => isPlausibleTranslation(m.original, m.translated)) : [];
    const match = candidates.find(m => countSentences(m.original) === countSentences(m.translated)) ?? candidates[0];
    if (!match) {
      items.push({ kind: 'english', lines: run.lines });
      continue;
    }
    if (match.start > 0) items.push({ kind: 'english', lines: run.lines.slice(0, match.start) });
    items.push({ kind: 'pair', original: match.original, translated: match.translated });
    if (match.note.length > 0) items.push({ kind: 'note', text: match.note.join(' ') });
    r++;
  }
  return items;
}

/** A partir deste tamanho, um trecho só em inglês é o texto corrido da lição. */
const FULL_TEXT_WORDS = 25;

/**
 * Extrai as frases com as traduções que já vieram no texto, sem repetir o texto corrido.
 * Devolve `null` se o texto não for bilíngue.
 */
export function parseBilingualText(text: string): StudyLine[] | null {
  const lines = cleanPdfLines(text);
  const items = pairRuns(groupByLanguage(lines));
  const pairs = items.filter(i => i.kind === 'pair');
  // Em outros idiomas de estudo a detecção não é confiável: melhor não mexer no texto
  const confident = pairs.filter(p => detectLanguage(p.original) === 'en' && detectLanguage(p.translated) === 'pt');
  if (pairs.length === 0 || confident.length < pairs.length / 2) return null;
  if (pairs.length === 1 && items.length > 1) return null;

  const fullText = lettersOnly(items
    .flatMap(i => i.kind === 'english' && countWords(i.lines.join(' ')) >= FULL_TEXT_WORDS ? i.lines : [])
    .join(' '));
  const isInFullText = (original: string) => fullText.includes(lettersOnly(original));
  // Com o texto corrido em mãos, dá para saber quais pares são da lição e quais são só exemplos
  const canSpotExamples = pairs.filter(p => isInFullText(p.original)).length >= pairs.length / 2;
  const pairedText = lettersOnly(pairs.map(p => p.original).join(' '));

  const result: StudyLine[] = [];
  let insideNote = false;
  const addContext = (extra: string) => {
    const last = result[result.length - 1];
    if (last) last.context = [last.context, extra].filter(Boolean).join('\n');
  };

  for (const item of items) {
    if (item.kind === 'note') {
      addContext(item.text);
      insideNote = result.length > 0;
    } else if (item.kind === 'pair') {
      if (canSpotExamples && insideNote && !isInFullText(item.original)) {
        addContext(`${item.original}\n${item.translated}`);
      } else {
        result.push({ original: item.original, translated: item.translated });
        insideNote = false;
      }
    } else {
      const joined = item.lines.join(' ');
      // Título solto
      if (!/[.!?…,;]["'”’)]*$/.test(joined) && countWords(joined) <= 12) continue;
      for (const sentence of splitIntoSentences(item.lines)) {
        if (!pairedText.includes(lettersOnly(sentence))) {
          result.push({ original: sentence, translated: '' });
          insideNote = false;
        }
      }
    }
  }
  return result;
}

/**
 * Corrige uma frase em que a IA deixou a tradução junto do original.
 * Devolve `null` se não sobrar nada em inglês.
 */
export function separateLanguages(original: string, translated: string): { original: string; translated: string } | null {
  const sentences = splitIntoSentences(original.split('\n').map(l => l.trim()).filter(Boolean));
  const portuguese = sentences.filter(s => detectLanguage(s) === 'pt');
  if (portuguese.length === 0) return { original, translated };
  const rest = sentences.filter(s => !portuguese.includes(s));
  if (rest.length === 0) return null;
  return { original: rest.join(' '), translated: translated || portuguese.join(' ') };
}
