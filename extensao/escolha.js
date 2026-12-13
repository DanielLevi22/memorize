// Escolhe as falas que valem um cartão. Só regras e listas: nada sai do navegador.
globalThis.MemorizeEscolha = (() => {
  const { phraseKey } = globalThis.MemorizeNucleo;

  // "~" aceita até duas palavras no meio ("figure it out") e "#" é um possessivo ("change my mind")
  const VERB_EXPRESSIONS = `
    back ~ up|be about to|be supposed to|be used to|be up to|blow ~ up|break down|break up|bring ~ up|burn ~ down|calm ~ down|
    call ~ back|call ~ off|care about|carry on|catch up|change # mind|check ~ out|cheer ~ up|clean ~ up|come across|come back|
    come over|come up with|count on|cover ~ up|cut ~ off|deal with|depend on|do # best|do without|draw the line|drop ~ off|
    end up|face the music|fall apart|fall asleep|fall for|fall in love|feel like|figure ~ out|fill ~ in|find ~ out|fit in|
    focus on|follow # lead|freak ~ out|get ahold of|get along|get away with|get back to|get in touch|get in trouble|get it over with|
    get out of here|get over|get rid of|get through|get to know|get used to|give ~ a hand|give ~ a break|give ~ a try|give ~ back|give ~ up|
    go ahead|go for it|go on|go through|go wrong|grow up|hand ~ over|hang in there|hang on|hang out|hang up|have no idea|
    have nothing to do with|have to do with|hear from|help ~ out|hold ~ against|hold on|hurry up|keep ~ in mind|keep an eye on|keep in touch|
    keep ~ safe|keep up|knock ~ out|know better|lay ~ off|leave ~ alone|leave ~ behind|let ~ down|let ~ go|let ~ in|let ~ know|
    lie to|live with|lock ~ up|look after|look for|look forward to|look into|look like|look ~ up|lose # mind|lose track of|make a mistake|
    make a point|make ~ up|make a deal|make a difference|make it up to|make sense|make sure|make up # mind|mean it|mess ~ up|mess with|
    mind # own business|miss out|move on|pass out|pay attention|pay ~ back|pay off|pick ~ up|piss ~ off|play along|point ~ out|
    pull ~ off|pull ~ over|put ~ away|put ~ down|put ~ off|put ~ on|put up with|rely on|rule ~ out|run away|run into|run out of|run out|
    save # life|screw ~ up|see ~ through|set ~ up|settle down|show ~ around|show off|show up|shut ~ down|shut up|sign up|
    sleep on it|slow down|sort ~ out|speak up|spend time|stand ~ up|stand for|stay away from|stay out of|stick around|stick to|stick with|
    take a break|take a chance|take a look|take a seat|take advantage of|take ~ apart|take care of|take ~ for granted|take ~ off|take ~ out|
    take over|take place|take ~ seriously|take # time|take ~ back|talk ~ into|talk ~ out of|tell ~ apart|tell the difference|
    tell the truth|think ~ over|think ~ through|throw ~ away|throw up|track ~ down|trust # gut|try ~ on|turn ~ around|turn ~ down|
    turn ~ in|turn ~ into|turn ~ off|turn ~ on|turn out|turn up|waste # time|wake ~ up|walk away|warm up|watch # back|watch out|
    wear ~ out|work ~ out|work on|worry about|would rather|wrap ~ up|write ~ down`;
  const FIXED_EXPRESSIONS = `
    a long time ago|a lot of|a matter of time|a piece of cake|all of a sudden|all the time|all the way|as far as i know|as long as|as soon as|
    as well as|at first|at least|at the end of the day|at the same time|behind # back|better late than never|by accident|by any chance|
    by the way|by now|close call|even if|even though|every now and then|fair enough|first of all|for a while|for example|for good|
    for now|for real|for sure|from now on|good point|had better|how come|if i were you|in a hurry|in a row|in advance|in case|
    in charge|in the first place|in the long run|in the middle of|in trouble|instead of|it depends|it doesn't matter|it takes time|
    it's not worth it|it's up to you|just in case|kind of|last chance|let alone|long story short|look on the bright side|
    more or less|never mind|no big deal|no matter what|no way|no wonder|none of # business|not a big deal|not at all|not even close|
    not worth it|nothing personal|now and then|of course|off the record|on purpose|on the other hand|on # own|on # way|on time|
    once in a while|one way or another|only a matter of time|out of control|out of nowhere|out of time|out of # mind|
    over my dead body|rather than|right away|side by side|so far|sooner or later|sort of|step by step|the sooner the better|
    the thing is|the whole time|there's no point|to be honest|under control|under pressure|up to you|what about|what if|
    what's going on|what's the point|what's wrong|whether or not|with all due respect|worst case|you never know`;

  const IRREGULAR = {
    be: "am are is was were been being i'm you're we're they're he's she's it's", blow: 'blew blown', break: 'broke broken', bring: 'brought', burn: 'burnt',
    catch: 'caught', come: 'came', cut: '', deal: 'dealt', do: 'does did done', draw: 'drew drawn', fall: 'fell fallen', feel: 'felt',
    find: 'found', fit: '', get: 'got gotten', give: 'gave given', go: 'goes went gone', grow: 'grew grown', hang: 'hung', have: 'has had having',
    hear: 'heard', hold: 'held', keep: 'kept', know: 'knew known', lay: 'laid', leave: 'left', let: '', lie: 'lying', lose: 'lost', make: 'made',
    mean: 'meant', pay: 'paid', put: '', run: 'ran', see: 'saw seen', set: '', show: 'shown', shut: '', sleep: 'slept', speak: 'spoke spoken',
    spend: 'spent', stand: 'stood', stick: 'stuck', take: 'took taken', tell: 'told', think: 'thought', throw: 'threw thrown', try: 'tries tried',
    wake: 'woke woken', wear: 'wore worn', worry: 'worries worried', write: 'wrote written', hurry: 'hurries hurried', carry: 'carries carried', rely: 'relies relied', would: "i'd you'd we'd they'd he'd she'd"
  };
  const forms = verb => {
    if (verb === 'would') return ['would', ...IRREGULAR.would.split(' ')];
    const double = /[^aeiou][aeiou][bdgmnprt]$/.test(verb) ? verb + verb.at(-1) : verb;
    const stem = verb.endsWith('e') ? verb.slice(0, -1) : double;
    const regular = [verb, verb + (/(s|sh|ch|x|z)$/.test(verb) ? 'es' : 's'), `${stem}ing`];
    return [...regular, ...(verb in IRREGULAR ? IRREGULAR[verb].split(' ').filter(Boolean) : [`${stem}ed`])];
  };
  const toPattern = (expression, isVerb) => {
    const [first, ...rest] = expression.split(' ');
    const part = word => word === '~' ? "(?:[\\p{L}']+\\s+){0,2}?" : `${word === '#' ? '(?:my|your|his|her|its|our|their)' : word}\\s+`;
    const body = (isVerb ? `(?:${forms(first).join('|')})\\s+` : part(first)) + rest.map(part).join('');
    return { expression: expression.replace(/ ~/g, '').replace(/#/g, 'your'), pattern: new RegExp(`(?<![\\p{L}'])${body.replace(/\\s\+$/, '')}(?![\\p{L}'])`, 'iu') };
  };
  const list = source => source.split('|').map(e => e.trim()).filter(Boolean);
  const EXPRESSIONS = [...list(VERB_EXPRESSIONS).map(e => toPattern(e, true)), ...list(FIXED_EXPRESSIONS).map(e => toPattern(e, false))];

  // Comuns demais para ensinar alguma coisa
  const WEAK = new Set(['a lot of', 'of course', 'go on', 'kind of', 'sort of', 'what about', 'look like', 'at least', 'work on', 'look for', 'feel like', 'come back']);

  /** Palavras que quem estuda já encontrou muito. Fora daqui e dos cartões, a palavra é nova. */
  const COMMON = new Set(`a about above actually after again against ago all almost alone along already also always am an and angry another any anybody anymore anyone anything anyway
    are aren't around arrive as ask asked at away baby back bad be beautiful because become bed been before began begin behind being believe best better between big bit black blue body book born both boy
    break bring brother brought business busy but buy by call called came can can't cannot car care careful case change check child children city clean close cold come coming cool could couldn't country couple crazy cut
    dad dark daughter day days dead deal dear did didn't die died different dinner do doctor does doesn't dog doing don't done door down drink drive during each early easy eat eight either else end enough even ever every
    everybody everyone everything evening exactly eye eyes face fact family far fast father feel feeling few fight find fine fire first five food for forget found four free friend friends from front full fun funny gave get getting girl give given
    glad go god goes going gone gonna good goodbye got gotta great green guess gun guy guys had hair half hand hands happen happened happy hard has hasn't hate have haven't having he he'd he'll he's head hear heard heart hello help her here
    here's hers herself hey hi high him himself his hit hold home hope hospital hot hour hours house how how's hundred hurt husband i i'd i'll i'm i've idea if important in inside into is isn't it it'll it's its job just keep kid kids kill killed kind
    knew know knows last late later leave left less let let's lie life light like little live long longer look looking lose lost lot love luck made make makes making man many married matter may maybe me mean means meet men might mind mine minute minutes miss
    moment money month months more morning most mother move mr mrs much mum mom music must my myself name need needs never new next nice night nine no nobody none not nothing now number of off office oh ok okay old on once one only open or order other our out over own
    paid pain part party pay people perfect person phone pick place plan play please point police poor pretty probably problem put question quick quiet quite ready real really reason red remember rest rich right room run sad safe said same saw say saying says school
    sea second see seen send sent serious seven she she'd she'll she's shit should shouldn't show shut sick side since sir sister sit six sleep slow small so some somebody someone something sometimes son soon sorry sound speak stand start started stay still stop
    story strange street strong stupid such supposed sure table take taken talk talking tell ten than thank thanks that that'll that's the their them then there there's these they they'd they'll they're they've thing things think this those though thought thousand three
    through time times tired to today together told tomorrow tonight too took town true trust truth try trying turn twice two under understand until up us use used very wait waiting walk want wanted wants war was wasn't watch water way we we'd we'll we're we've wear week
    weeks well went were weren't what what's when where where's which while white who who's whole why wife will win with without woman women won't word words work working world worry worse would wouldn't wow write wrong yeah year years yes yesterday yet you you'd you'll
    you're you've young your yours yourself`.split(/\s+/));

  /** O que o app contou sobre os cartões do usuário, pronto para consulta. */
  const prepareKnown = (phrases = []) => {
    const keys = new Set(phrases.map(phraseKey));
    const text = [...keys].join(' | ');
    return { keys, words: new Set(text.split(/[ |]+/)), expressions: new Set(EXPRESSIONS.filter(e => e.pattern.test(text)).map(e => e.expression)) };
  };

  const MIN_SCORE = 5;

  /**
   * Nota de uma fala. `undefined` quando não serve. `focus` é o trecho a destacar, e `why` é o motivo
   * mostrado ao usuário.
   */
  const rate = (text, known) => {
    const key = phraseKey(text);
    const words = key.split(' ');
    if (words.length < 3 || words.length > 14 || known.keys.has(key)) return undefined;
    // Pedaço de frase, fala interrompida, letreiro ou mais de duas frases na mesma legenda
    if (!/^["“'‘¿]?\p{Lu}/u.test(text) || !/[.!?]["”'’]?$/.test(text) || /(\.\.\.|…|--|—)/.test(text) || !/\p{Ll}/u.test(text)) return undefined;
    const sentences = text.split(/[.!?]+(?=\s|$)/).filter(s => s.trim()).length;
    if (sentences > 2 || /\d/.test(text)) return undefined;

    let score = words.length >= 4 && words.length <= 10 ? 2 : 0;
    if (sentences === 2) score -= 2;

    // Nome próprio só serve para aquela série
    const names = text.replace(/(^|[.!?]\s+)["“]?\p{Lu}/gu, ' ').match(/(?<![\p{L}'’])\p{Lu}[\p{L}'’]*/gu) ?? [];
    const proper = names.filter(n => !/^I(['’]|$)/.test(n));
    score -= proper.length * 3;
    const properWords = new Set(proper.map(n => n.toLowerCase().replace(/’/g, "'")));

    const plain = text.replace(/[’‘]/g, "'");
    const found = EXPRESSIONS.map(e => ({ expression: e.expression, match: plain.match(e.pattern) })).filter(e => e.match)
      .sort((a, b) => WEAK.has(a.expression) - WEAK.has(b.expression) || b.match[0].length - a.match[0].length)[0];
    const alreadyHas = found && known.expressions.has(found.expression);
    if (found) score += alreadyHas ? 0 : WEAK.has(found.expression) ? 1 : 5;

    const inExpression = new Set(found ? phraseKey(found.match[0]).split(' ') : []);
    const fresh = [...new Set(words)].filter(w => w.length > 2 && !COMMON.has(w) && !known.words.has(w) && !inExpression.has(w) && !properWords.has(w));
    // Uma palavra nova no meio do que já se conhece é o ideal; muitas tornam o cartão difícil
    score += fresh.length === 1 ? 2 : fresh.length > 2 ? -3 : 0;
    if (/\?["”]?$/.test(text)) score += 1;
    if (score < MIN_SCORE) return undefined;

    if (found && !alreadyHas && !WEAK.has(found.expression)) {
      return {
        score, expression: found.expression, focus: [found.match.index, found.match.index + found.match[0].length],
        why: known.keys.size > 0 ? `Você ainda não tem “${found.expression}”` : 'Expressão útil'
      };
    }
    const start = fresh.length === 1 ? plain.toLowerCase().indexOf(fresh[0]) : -1;
    return start >= 0
      ? { score, focus: [start, start + fresh[0].length], why: `Palavra nova: “${fresh[0]}”` }
      : { score, focus: [0, 0], why: 'Frase curta, boa para repetir' };
  };

  const POOL = 12;
  const SHOWN = 8;

  /** Acrescenta a fala às separadas, se merecer lugar. Devolve a lista nova, ou `undefined` se nada muda. */
  const addCandidate = (items, item) => {
    const same = items.find(i => phraseKey(i.text) === phraseKey(item.text) || (item.expression && i.expression === item.expression));
    if (same) return undefined;
    const next = [...items, item].sort((a, b) => b.score - a.score || a.positionMs - b.positionMs).slice(0, POOL);
    return next.includes(item) ? next : undefined;
  };

  return { rate, prepareKnown, addCandidate, SHOWN };
})();
