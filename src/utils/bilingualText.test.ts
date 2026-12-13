import { describe, expect, it, vi } from 'vitest';
import { cleanPdfLines, parseBilingualText, separateLanguages, splitIntoSentences } from './bilingualText';
import { bilingualPdf } from './fixtures/bilingualPdf';
import { planImport, processChunkWithAI, translateSentences } from './readingProcessor';

describe('texto bilíngue de PDF', () => {
  const lines = parseBilingualText(bilingualPdf)!;

  it('traz cada frase em inglês uma vez, com a tradução do material', () => {
    expect(lines.map(l => [l.original, l.translated])).toEqual([
      ["My sister went on to open the town's first bakery with a wood oven, Old Stone,", 'Minha irmã seguiu em frente e abriu a primeira padaria com forno a lenha da cidade, Old Stone,'],
      ['and is now the most popular baker in the region.', 'e é agora a padeira mais popular da região.'],
      ['In a surprising turn of events,', 'Em uma surpreendente série de eventos,'],
      ['the hotel bought the bakery, and she moved to the hotel.', 'o hotel comprou a padaria, e ela se mudou para o hotel.'],
      ["I'm pretty sure none of this would have happened if she hadn't lost her job at the Bank.", 'Eu tenho muita certeza de que nada disso teria acontecido se ela não tivesse perdido o emprego no Banco.'],
      ['It was a bitter lesson,', 'Foi uma lição amarga,'],
      ['but I guess she needed it.', 'mas eu creio que ela precisava.'],
      ['Sometimes life is gonna close a door.', 'Às vezes a vida vai fechar uma porta.'],
      ["Don't give up.", 'Não desista.'],
      ["You've got to find what you enjoy.", 'Você tem que encontrar o que você gosta.'],
      ['And the years roll on.', 'E os anos se passam.'],
      ["So keep baking. Don't stop.", 'Então continue assando. Não pare.']
    ]);
  });

  it('guarda explicações e exemplos como dica da frase', () => {
    const guess = lines.find(l => l.original.includes('I guess'))!.context!;
    expect(guess).toContain('O verbo "guess" significa');
    expect(guess).toContain("I don't know. I'm just guessing.\nEu não sei.");
    expect(guess).toContain("Guess where I'm going on my vacation!");
    expect(lines.find(l => l.original.startsWith("You've got"))!.context).toContain('You gotta = Você tem que…');
  });

  it('mantém os exemplos como frases quando não há texto corrido para comparar', () => {
    const result = parseBilingualText('I am here.\nEu estou aqui.\nShe is not at home.\nEla não está em casa.')!;
    expect(result.map(l => l.original)).toEqual(['I am here.', 'She is not at home.']);
  });

  it('não mexe em texto de um idioma só, inclusive espanhol', () => {
    expect(parseBilingualText('She went home.\nIt was cold outside.')).toBeNull();
    expect(parseBilingualText('Ella no está en la casa.\nYo quiero comer una manzana.\nEl perro come.')).toBeNull();
  });
});

describe('limpeza do PDF', () => {
  it('tira cabeçalho repetido, mas mantém refrão', () => {
expect(cleanPdfLines('Livro X\n1\nHey Jude\nNa na na\nHey Jude\nLivro X\n2\nNa na na\nBye'))
      .toEqual(['Hey Jude', 'Na na na', 'Hey Jude', 'Na na na', 'Bye']);
  });

  it('mantém a frase da lição que abre duas páginas', () => {
    const page = 'Livro X\n1\nShe went to the market with\nher mother.';
    expect(cleanPdfLines(`${page}\n${page.replace('1', '2')}`))
      .toEqual(['She went to the market with', 'her mother.', 'She went to the market with', 'her mother.']);
  });

  it('junta linhas cortadas pela margem e preserva versos', () => {
    expect(splitIntoSentences(['The quick brown fox jumps over the lazy dog near the old', 'River bank. It was cold.', 'Short verse', 'Another verse']))
      .toEqual(['The quick brown fox jumps over the lazy dog near the old River bank.', 'It was cold.', 'Short verse', 'Another verse']);
  });
});

describe('importação do texto bilíngue', () => {
  it('mantém as frases e traduções do material mesmo se a IA juntar os idiomas', async () => {
    const plan = planImport(bilingualPdf, 30);
    const generateContent = vi.fn().mockResolvedValue(JSON.stringify({
      title: 'T',
      lines: [{ original: "Don't give up. Não desista. It was a bitter lesson,", translated: '', highlights: ['bitter', 'give up'] }]
    }));
    const { lines } = await processChunkWithAI(plan.chunks[0], { generateContent }, plan.translations);
    expect(lines.map(l => l.original)).toEqual(plan.chunks[0]);
    expect(lines.every(l => l.translated)).toBe(true);
    expect(lines.find(l => l.original === "Don't give up.")).toMatchObject({ translated: 'Não desista.', highlights: ['give up'] });
    expect(generateContent.mock.calls[0][0].messages[0].content.split('PROCESSADO:')[1]).not.toContain('Não');
  });

  it('tradução gratuita não gasta a cota com o que já veio traduzido', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const plan = planImport(bilingualPdf, 30);
    expect((await translateSentences(plan.chunks[0], plan.translations)).every(l => l.translated)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('separa o português que a IA deixou junto do inglês', () => {
    expect(separateLanguages('She is not at home. Ela não está em casa.', '')).toEqual({ original: 'She is not at home.', translated: 'Ela não está em casa.' });
    expect(separateLanguages('Ela não está em casa.', '')).toBeNull();
  });
});
