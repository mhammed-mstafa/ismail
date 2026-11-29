async () => {
  // Scenario for the regrouping-addition game (custom-interaction, stepped flow).
  // Run on a freshly loaded page with an EMPTY localStorage. Returns { passed, failed[], details }.
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = id => document.getElementById(id);
  soundOn = false; // never call the ElevenLabs API from tests

  const failed = [];
  const check = (name, cond, info) => { if (!cond) failed.push(info === undefined ? name : `${name} — ${JSON.stringify(info)}`); };
  const details = {};

  const choices = () => [...document.querySelectorAll('#choices .choice')];
  const pickValue = async v => { const b = choices().find(x => x._value === v); if (!b) return false; b.click(); await sleep(950); return true; };
  const vis = id => { const el = $(id); return el && !el.hidden && getComputedStyle(el).display !== 'none'; };
  const addStudentUI = async n => { $('newStudent').value = n; $('addStudent').click(); await sleep(50); };
  const start = async (student, seconds) => {
    $('studentSelect').value = student; $('timerInput').value = seconds || 60;
    $('startBtn').click(); await sleep(400);
  };
  const ansCells = () => [document.querySelector('[data-cell="ansT"]')?.textContent, document.querySelector('[data-cell="ansO"]')?.textContent];

  // --- setup: force carry questions + stepped mode + 4 choices
  await addStudentUI('أحمد'); await addStudentUI('سارة');
  $('mode').value = 'carry';
  $('stepped').checked = true;
  $('numChoices').value = '4';

  // --- stepped round with regrouping
  await start('أحمد');
  check('start: problem step line shown', $('problem').textContent.includes('الآحاد'), $('problem').textContent);
  check('start: 4 choices rendered', choices().length === 4, choices().length);
  check('start: timer running', /[0-9٠-٩]/.test($('timerDisplay').textContent));

  const os1 = onesSum, ts1 = tensSum, tot1 = total, carry1 = needCarry, bt1 = baseTens;
  details.first = { a, b, onesSum: os1, tensSum: ts1, total: tot1, needCarry: carry1 };
  check('carry mode produced a carry question', carry1 === true, { a, b });

  // step 1: ones — one wrong tap first (must not end the round)
  const wrongOne = choices().find(x => x._value !== os1);
  if (wrongOne) { wrongOne.click(); await sleep(200); }
  check('wrong step tap: round still running', choices().some(b => !b.disabled));
  check('wrong step tap marked wrong', wrongOne ? wrongOne.classList.contains('wrong') : true);
  check('step pick: correct ones value exists', await pickValue(os1), { onesSum: os1 });

  // after ones: blocks appear beside the ones column
  check('ones blocks beside ones column', vis('onesSide') && document.querySelectorAll('#onesBox .unit').length === os1,
    { units: document.querySelectorAll('#onesBox .unit').length, onesSum: os1 });
  check('ones label shows the count', $('onesLabel').textContent.includes(String(os1).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d])), $('onesLabel').textContent);

  // step 2: regroup button + animation
  check('regroup button appears', vis('regroupBtn'));
  $('regroupBtn').click(); await sleep(400);
  check('regroup: units merging', document.querySelectorAll('#onesBox .unit.to-rod, #onesBox .unit.absorbed').length >= 10, { merging: document.querySelectorAll('#onesBox .unit.to-rod, #onesBox .unit.absorbed').length });
  await sleep(2100);
  check('regroup: carry 1 in a box above tens', !!document.querySelector('.carry-badge.show'));
  check('regroup: ones digit written', ansCells()[1] === String(os1 - 10).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]), ansCells());
  check('regroup: new rod beside tens column', document.querySelectorAll('#tensBox .rod').length === bt1 + 1,
    { rods: document.querySelectorAll('#tensBox .rod').length, baseTens: bt1 });
  check('regroup: remaining units beside ones', document.querySelectorAll('#onesBox .unit').length >= 0 && vis('onesSide'));

  // step 3: tens
  await sleep(600);
  check('step pick: correct tens value exists', await pickValue(ts1), { tensSum: ts1 });
  check('tens digit written', ansCells()[0] === String(ts1).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]), ansCells());

  // step 4: total (the answer the student built)
  await sleep(500);
  const totBtn = choices().find(x => x._value === tot1);
  check('final: correct total exists', !!totBtn, { total: tot1 });
  if (totBtn) { totBtn.click(); await sleep(500); }
  check('correct: ✅ message with student name', $('status').textContent.includes('✅') && $('status').textContent.includes('أحمد'), $('status').textContent);
  check('correct: ok=1', results['أحمد'] && results['أحمد'].ok === 1 && results['أحمد'].bad === 0, results['أحمد']);
  await sleep(2600); // rotation happens after the finishRound delay (2500 ms)
  check('correct: next student selected', $('studentSelect').value === 'سارة', $('studentSelect').value);

  // --- direct mode (steps off)
  $('stepped').checked = false;
  await start('سارة');
  check('direct: asks for total immediately', choices().some(b => b._value === total), { total });
  const wrongTot = choices().find(x => x._value !== total);
  if (wrongTot) { wrongTot.click(); await sleep(500); }
  check('direct wrong: ❌ message', $('status').textContent.includes('❌'), $('status').textContent);
  check('direct wrong: bad=1', results['سارة'] && results['سارة'].bad === 1, results['سارة']);

  details.passed = failed.length === 0;
  return { passed: failed.length === 0, failed, details };
}
