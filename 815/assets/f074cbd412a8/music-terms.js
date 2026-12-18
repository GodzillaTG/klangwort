// 逐项对照用户扫描本《乐理新教程》附录1，书面页167–168（PDF页177–178）。
const terms = [
  ["accelerando", "渐快", "accel.", 167],
  ["adagio", "柔板", "", 167],
  ["ad libitum", "自由速度", "ad lib.", 167],
  ["affettuoso", "深情地", "", 167],
  ["agitato", "激动、焦急地", "", 167],
  ["alla marcia", "进行曲风格", "", 167],
  ["allargando", "逐渐宽广，渐慢渐强", "", 167],
  ["allegro", "快板", "", 167],
  ["andante", "行板", "", 167],
  ["andantino", "小行板", "", 167],
  ["animato", "活泼、生气勃勃地", "", 167],
  ["appassionato", "热情地", "", 167],
  ["a tempo", "恢复原速度", "", 167],
  ["brillante", "华丽、辉煌地", "", 167],
  ["cantabile", "如歌地", "", 167],
  ["con brio", "充满活力、富有生气地", "", 167],
  ["con fuoco", "火热、热情地", "", 167],
  ["con sordini", "用弱音器（钢琴为不用延音踏板）", "sordino", 167],
  ["crescendo", "渐强", "cresc.", 167],
  ["da capo", "从头反复", "d.c.", 167],
  ["dal segno", "从记号处反复", "d.s.", 167],
  ["decrescendo", "渐弱", "decresc.", 167],
  ["diminuendo", "渐弱", "dim.|dimin.", 167],
  ["dolce", "柔和、温柔地", "", 167],
  ["espressivo", "有表情地", "", 167],
  ["forte", "强", "f", 167],
  ["fortissimo", "很强", "ff", 167],
  ["fortepiano", "强后即弱", "fp|forte piano", 167],
  ["grave", "庄板", "", 167],
  ["largo", "广板", "", 168],
  ["larghetto", "小广板", "", 168],
  ["legato", "连奏，音与音之间连贯圆滑", "", 168],
  ["leggiero", "轻巧地", "", 168],
  ["lento", "慢板", "", 168],
  ["maestoso", "庄严、高贵、宏伟地", "", 168],
  ["marcato", "各音强奏而清晰", "", 168],
  ["meno mosso", "稍慢", "", 168],
  ["mezzo forte", "中强", "mf", 168],
  ["moderato", "中板", "", 168],
  ["mezzo piano", "中弱", "mp", 168],
  ["piano", "弱", "p", 168],
  ["pianissimo", "很弱", "pp", 168],
  ["più mosso", "更快", "piu mosso", 168],
  ["presto", "急板", "", 168],
  ["rallentando", "渐慢", "rall.|rallent.", 168],
  ["ritardando", "渐慢", "rit.|ritard.", 168],
  ["ritenuto", "突慢（随后不再渐慢）", "rit.|riten.", 168],
  ["sforzando", "突强", "sf", 168]
];

export function musicTermQuestions() {
  return terms.flatMap(([term,meaning,aliases,page],index) => {
    const accepted=[term,...aliases.split("|").filter(Boolean)];
    const source=`《乐理新教程》2003 年扫描本 · 附录1 音乐常用术语 · 书面页 ${page} · PDF 页 ${page+10}`;
    const common={topic:"音乐术语",lessonId:"lesson-symbols",source,answerStatus:"教材词条核对后的原创练习",steps:[`${term}：${meaning}。`,accepted.length>1?`完整写法或本题可用缩写：${accepted.join("、")}。`:"填写完整术语，注意拼写。"],trap:term.startsWith("rit")?"rit. 在教材中同时用于 ritardando 和 ritenuto；请结合题意，完整写法最明确。":"速度、力度和表情需结合语境理解，勿把力度与速度混淆。"};
    const wrong=[...new Set(terms.map(item=>item[1]))].filter(value=>value!==meaning);
    const options=[meaning,...wrong.slice(index% (wrong.length-3),index%(wrong.length-3)+3)];
    const shift=index%4;
    const rotated=[...options.slice(shift),...options.slice(0,shift)];
    return [
      {...common,id:`term-choice-${term.replaceAll(" ","-")}`,type:"choice",prompt:`音乐术语「${term}」的含义是？`,options:rotated,answer:rotated.indexOf(meaning)},
      {...common,id:`term-fill-${term.replaceAll(" ","-")}`,type:"fill",prompt:`表示“${meaning}”的音乐术语是：____。`,answer:term,acceptedAnswers:[...new Set(terms.filter(item=>item[1]===meaning).flatMap(item=>[item[0],...item[2].split("|").filter(Boolean)]))]}
    ];
  });
}

export function withMusicTerms(pack) {
  const base=pack || {schemaVersion:1,id:"815-terms",version:"2026.12.18",title:"音乐术语练习",private:false,sources:[],coverage:[],assets:[],diagrams:[],lessons:[{id:"lesson-symbols",title:"音乐术语",summary:"区分速度、力度与表情术语，结合谱面语境理解。",topic:"音乐术语",points:["先辨别术语指向速度、力度还是演奏表情。","缩写需要结合完整写法与上下文理解。"],source:"《乐理新教程》附录1 音乐常用术语，书面页167–168"}],questions:[]};
  const terms=musicTermQuestions();
  const ids=new Set(terms.map(q=>q.id));
  return {...base,questions:[...base.questions.filter(q=>!ids.has(q.id)),...terms]};
}
