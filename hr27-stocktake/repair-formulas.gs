// Run from the spreadsheet's bound editor. No inventory inputs or source notes are written.
function hrFormulaSource_(name) {
  return "'" + name.replace(/'/g, "''") + "'!";
}

function hrFillDaily_(sheet, rows) {
  const formulas = Array.from({length: rows}, (_, i) => stocktakeFormulas_(i + 5));
  sheet.getRange(5, 6, rows, 1).setFormulas(formulas.map(f => [f.difference]));
  sheet.getRange(5, 8, rows, 3).setFormulas(formulas.map(f => f.helpers));
}

function hrDailyTotals_(summary, source) {
  const from = hrFormulaSource_(source.getName());
  const sku = from + '$C$5:$C', day = from + '$H$5:$H';
  const diff = from + '$F$5:$F', who = from + '$I$5:$I';
  const rows = summary.getLastRow() - 4;
  const results = Array.from({length: rows}, (_, i) => {
    const a = 'A' + (i + 5);
    const conditions = day + ',' + a + ',' + sku + ',"<>"';
    const count = extra => 'COUNTIFS(' + conditions + extra + ')';
    return [
      count(''), count(',' + diff + ',0,' + diff + ',"<>"'),
      count(',' + diff + ',"<0"'), count(',' + diff + ',">0"'),
      'SUMIFS(' + diff + ',' + conditions + ')',
      'IFNA(INDEX(FILTER(' + who + ',' + day + '=' + a + ',' + sku + '<>"",' + who + '<>""),1),"")'
    ].map(f => '=IF(' + a + '="","",' + f + ')');
  });
  summary.getRange(5, 2, rows, 6).setFormulas(results);
}

function hrModelReport_(report, source) {
  const from = hrFormulaSource_(source.getName());
  const col = letter => from + '$' + letter + '$5:$' + letter;
  const model = 'ARRAYFORMULA(TRIM(' + col('C') + '))';
  const good = 'ARRAYFORMULA(' + ['D','E','F','H'].map(c => 'ISNUMBER(' + col(c) + ')').join('*') + ')';
  const staged = '=IFNA(FILTER(HSTACK(ARRAYFORMULA("@"&' + model + '),' + from + '$D$5:$F,' +
    col('H') + ',' + good + '),ARRAYFORMULA(LEN(' + model + ')>0)),"")';
  const unique = '=IF($L$5="","",LET(names,FILTER($L$5:$L,$L$5:$L<>""),folded,ARRAYFORMULA(UPPER(names)),' +
    'MAP(UNIQUE(folded),LAMBDA(model_key,REPLACE(XLOOKUP(model_key,folded,names,"",0),1,1,"")))))';
  const selected = letter => 'FILTER($' + letter + '$5:$' + letter + ',$R$5:$R<>"")';
  const map = (columns, names, expression) => '=IF($R$5="","",MAP(' +
    columns.map(selected).join(',') + ',LAMBDA(' + names.join(',') + ',' + expression + ')))';
  // Include a text prefix so numeric-looking codes retain leading zeros in COUNTIFS.
  const exact = '"@"&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(model_key,"~","~~"),"*","~*"),"?","~?")';
  const matched = '$L$5:$L,' + exact;
  const complete = matched + ',$Q$5:$Q,1';
  const latest = complete + ',$P$5:$P,last_date';
  const latestAmount = c => map(['R','S','T'], ['model_key','done_count','last_date'],
    'IF(done_count=0,"",IF(COUNTIFS(' + latest + ')>1,"待核对",SUMIFS($' + c + '$5:$' + c + ',' + latest + ')))');
  const signSum = sign => map(['R','S'], ['model_key','done_count'],
    'IF(done_count=0,"",SUMIFS($O$5:$O,' + complete + ',$O$5:$O,"' + sign + '0"))');
  const formulas = [
    unique,
    map(['R'], ['model_key'], 'COUNTIFS(' + complete + ')'),
    map(['R','S'], ['model_key','done_count'], 'IF(done_count=0,"",MAXIFS($P$5:$P,' + complete + '))'),
    latestAmount('M'), latestAmount('N'), latestAmount('O'), signSum('<'), signSum('>'),
    map(['S','X','Y'], ['done_count','short_total','over_total'], 'IF(done_count=0,"",short_total+over_total)'),
    map(['R','S'], ['model_key','done_count'], 'COUNTIF($L$5:$L,' + exact + ')-done_count'),
    map(['S','W','AA'], ['done_count','latest_diff','open_count'],
      'IF(done_count=0,"待完成",IF(latest_diff="待核对",IF(open_count>0,"同日多条；有未完成记录","同日多条，待核对"),' +
      'IF(open_count>0,"有未完成记录",IF(latest_diff<0,"最近少货",IF(latest_diff>0,"最近多货","最近一致")))))')
  ];
  const sorted = '=IF($R$5="","",LET(items,FILTER($R$5:$AB,$R$5:$R<>""),sort_col,MATCH($B$3,$R$4:$AB$4,0),' +
    'ascending,$F$3="升序",IF(sort_col=1,SORT(items,1,ascending),IF(sort_col=11,SORT(items,11,ascending,1,TRUE),' +
    'SORT(items,ARRAYFORMULA(IF(ISNUMBER(CHOOSECOLS(items,sort_col)),0,1)),TRUE,sort_col,ascending,1,TRUE)))))';
  const reportTitle = '="型号盘点汇总　｜　"&IF($R$5="",0,ROWS(FILTER($R$5:$R,$R$5:$R<>"")))&' +
    '"个型号　已完成"&SUM($S$5:$S)&"条　未完成"&SUM($AA$5:$AA)&"条"';
  const totals = '="记录少货 "&SUM($X$5:$X)&"　多货 "&SUM($Y$5:$Y)&"　净差异 "&SUM($Z$5:$Z)';
  const last = report.getLastRow();
  if (last > 4) report.getRange(5, 12, last - 4, 17).clearContent();
  report.getRange('L4:Q4').setValues([['型号匹配','盘前库存','实盘数量','盘点差异','盘点日期','已完成']]);
  report.getRange('L5').setFormula(staged);
  report.getRange('R5:AB5').setFormulas([formulas]);
  report.getRange('A1').setFormula(reportTitle);
  report.getRange('H3').setFormula(totals);
  report.getRange('A5').setFormula(sorted);
}

function hrCheck_(ok, message) {
  if (!ok) throw Error(message);
}

function hrTestFormulas_(book, reportHeaders) {
  const suffix = Utilities.getUuid().slice(0,8);
  const source = book.insertSheet('_HR27_QA_data_' + suffix);
  let report;
  try {
    source.hideSheet();
    report = book.insertSheet('_HR27_QA_model_' + suffix);
    report.hideSheet();
    if (report.getMaxColumns() < 28) report.insertColumnsAfter(report.getMaxColumns(),28-report.getMaxColumns());
    report.getRange('R4:AB4').setValues([reportHeaders]);
    report.getRange('B3').setValue(reportHeaders[0]); report.getRange('F3').setValue('升序');
    const d1 = new Date('2026-11-20T12:00:00Z'), d2 = new Date('2026-11-21T12:00:00Z');
    source.getRange('A4:J4').setValues([['日期','盘点人','产品名称','库存数','盘点数','差异','备注','实际日期','实际盘点人','重复提示']]);
    source.getRange('A5:E12').setValues([
      [d1,'ANA','TEST*1',2,0], ['','','TESTX1',0,0], ['','','TEST*1',1,2],
      ['','','','',''], [d2,'','LATEST',10,8], ['','LUIS','PENDING',2,''],
      ['','','LATEST',10,12], ['','','PENDING',2,3]
    ]);
    hrFillDaily_(source,10);
    hrModelReport_(report,source);
    SpreadsheetApp.flush();
    function rows() { return report.getRange('A5:K9').getValues().filter(r => r[0] !== ''); }
    function inspect() {
      const result = rows(); const byName = new Map(result.map(r=>[r[0],r]));
      hrCheck_(result.length===4, '测试型号数量异常 '+JSON.stringify(result));
      const wild=byName.get('TEST*1'), zero=byName.get('TESTX1'), last=byName.get('LATEST'), pending=byName.get('PENDING');
      hrCheck_(wild && wild[1]===2 && wild[5]==='待核对' && wild[6]===-2 && wild[7]===1 && wild[8]===-1,'完整型号及重复盘点异常');
      hrCheck_(zero && zero[3]===0 && zero[4]===0 && zero[5]===0 && zero[10]==='最近一致','零库存盘点异常');
      hrCheck_(last && last[5]==='待核对' && last[6]===-2 && last[7]===2 && last[10]==='同日多条，待核对','同日多次盘点异常');
      hrCheck_(pending && pending[1]===1 && pending[9]===1 && pending[10]==='有未完成记录','未完成盘点分类异常');
    }
    inspect();
    hrCheck_(source.getRange('H8').getValue()==='' && source.getRange('I9').getValue()==='' &&
      source.getRange('I10').getValue()==='LUIS' && source.getRange('F10').getValue()==='', '空行或跨日盘点人异常');
    source.deleteRow(8); // Only this temporary sheet is used for deletion tests.
    report.getRange('B3').setValue(reportHeaders[8]); report.getRange('F3').setValue('降序');
    SpreadsheetApp.flush(); inspect();
    hrCheck_(rows()[0][0]==='PENDING' && rows()[0][8]===1,'排序或删行后的计算异常');
  } finally {
    if (report) book.deleteSheet(report);
    book.deleteSheet(source);
  }
}

function repairHR27Formulas() {
  const daily = target_().sheet, book = daily.getParent();
  const byDay = book.getSheetByName('每日汇总'), byModel = book.getSheetByName('型号汇总');
  hrCheck_(byDay && byModel, '未找到原汇总页');
  const headers = byModel.getRange('A4:K4').getDisplayValues()[0];
  hrCheck_(headers.join('|')===byModel.getRange('R4:AB4').getDisplayValues()[0].join('|') &&
    headers[0]==='产品名称/型号' && headers[10]==='状态','型号汇总表头已变动');
  hrCheck_(byDay.getRange('A4:G4').getDisplayValues()[0].join('|')==='汇总日期|盘点产品数|无差异|少货|多货|总差异|盘点人','每日汇总表头已变动');
  hrTestFormulas_(book,headers);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const rows = daily.getMaxRows()-4;
    if (byModel.getMaxRows()<daily.getMaxRows()) {
      const last=byModel.getMaxRows(); byModel.insertRowsAfter(last,daily.getMaxRows()-last);
    }
    hrFillDaily_(daily,rows);
    hrDailyTotals_(byDay,daily);
    hrModelReport_(byModel,daily);
    SpreadsheetApp.flush();
    const title=byModel.getRange('A1').getDisplayValue();
    hrCheck_(title.indexOf('型号盘点汇总')===0 && byModel.getRange('A5').getDisplayValue()[0]!=='#','汇总结果仍有错误');
    console.log(title+' / '+byModel.getRange('H3').getDisplayValue());
    console.log('实测通过：删除中间行、同日重复、实盘零件、未完成、换日盘点人及排序。');
  } finally { lock.releaseLock(); }
}
