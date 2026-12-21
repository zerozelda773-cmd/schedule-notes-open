'use strict';
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const JSZip = require('jszip');
const XLSX = require('xlsx');
const root = path.resolve(__dirname, '..');
const allowed = new Set(require('../build-files.json'));

async function main() {
  const server = http.createServer((req, res) => {
    const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    if (!allowed.has(file)) { res.writeHead(404).end(); return; }
    const mime = {'.js':'text/javascript', '.html':'text/html', '.css':'text/css'};
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
    res.end(fs.readFileSync(path.join(root, 'dist', file)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || undefined});
    const page = await browser.newPage({acceptDownloads:true, viewport:{width:390, height:844}});
    await page.addInitScript(fs.readFileSync(path.join(root, 'public-synthetic-data.js'), 'utf8') +
      "\nif (!localStorage.getItem('work-progress-desk-v1')) localStorage.setItem('work-progress-desk-v1', JSON.stringify(PUBLIC_SYNTHETIC_DATA.state));");
    page.setDefaultTimeout(8000);
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => document.body.dataset.runtimeReady === 'true');
    await page.click('#primaryActivityButton');
    const parentPerson = await page.evaluate(() => {
      const rows = customerProfileV1App.getMasterRecords();
      const person = rows.find(row => row.customerId === 'C_SYN_0');
      return person;
    });
    assert.ok(parentPerson);
    await page.evaluate(person => {
      const base = {activityDate:'2030-04-15', applicationDate:'2030-04-15', type:'科室会',
        product:'Primary Product A', hospital:'Synthetic Hospital', department:'Synthetic Department'};
      state.activities.push({...base, id:'A_SYN_DETAIL_SOURCE', topic:'Synthetic Source', actualMeal:0,
        hospital:'Synthetic Hospital 9', department:'Synthetic Department B', hospitalId:'H_SYN_009', departmentId:'D_SYN_8_1'});
      activityCenterApp.openEditor({...base, topic:'Synthetic Application', hospital:'Synthetic Hospital 4',
        department:'Synthetic Department Shared', hospitalId:'H_SYN_004', departmentId:person.departmentId,
        budgetMeal:71, actualMeal:null});
    }, parentPerson);
    await page.locator('#activityHospitalLevel').evaluate(el => {
      el.value = 'Synthetic Confirmed Grade';
      delete el.dataset.activityAutofilled;
    });
    await page.locator('#activityApplicant').fill('Synthetic Applicant');
    await page.locator('#activityBudgetExecutor').fill('Synthetic Executor');
    await page.locator('#activityOutputFileName').fill('Synthetic:Request.xlsx');
    await page.locator('#activityHospitalLevel').evaluate(el => {
      el.value = 'Synthetic Confirmed Grade';
      delete el.dataset.activityAutofilled;
      el.dispatchEvent(new Event('input', {bubbles:true}));
    });
    await page.click('#addActivityMeetingDetail');
    await page.selectOption('#activityMeetingSource', 'A_SYN_DETAIL_SOURCE');
    await page.click('#importActivityMeetingDetail');
    await page.click('#importActivityMeetingDetail');
    const rows = page.locator('#activityMeetingDetails input[type=checkbox]');
    assert.equal(await rows.count(), 2);
    await page.getByRole('button', {name:'编辑该明细'}).click();
    for (const id of ['activityApplicant','activityBudgetExecutor','activityOutputFileName','activityApprovalStatus']) {
      assert.ok(await page.locator('#'+id).isDisabled(), id + ' must not accept parent edits in detail mode');
    }
    await page.evaluate(() => {
      const draft = activityCenterApp.captureNavigationState().editorDraft;
      activityCenterApp.openEditor({...draft, meetingDetailDraft:{...draft.meetingDetailDraft,
        hospital:'Synthetic Hospital 9', department:'Synthetic Department B', hospitalId:'H_SYN_009',
        departmentId:'D_SYN_8_1', departmentIds:['D_SYN_8_1'], budgetMeal:0}});
    });
    await page.locator('#activityTopic').fill('Synthetic Revised Meeting');
    await page.evaluate(() => activityCenterApp.flushDraft());
    await page.locator('#activityForm [data-save-intent=draft]').click();
    await page.waitForFunction(() => document.body.textContent.includes('请先保存当前会议明细'));
    assert.equal(await page.evaluate(() => state.activities.some(item => item.topic === 'Synthetic Application')), false);
    await page.click('#addActivityMeetingDetail');
    assert.equal(await page.locator('#activityTopic').inputValue(), 'Synthetic Application');
    assert.equal(await page.locator('#activityApplicant').isEnabled(), true);
    assert.equal(await page.locator('#activityHospital').inputValue(), 'Synthetic Hospital 4');
    assert.equal(await page.locator('#activityHospitalLevel').inputValue(), 'Synthetic Confirmed Grade');
    assert.equal(await page.locator('#activityDepartment').inputValue(), 'Synthetic Department Shared');
    assert.equal(await page.locator('#activityBudgetMeal').inputValue(), '71');
    await page.evaluate(person => {
      const snapshot = activityCenterApp.captureNavigationState().editorDraft;
      activityCenterApp.openEditor({...snapshot, departmentDirector:person.customerName,
        directorCustomerId:person.customerId});
    }, parentPerson);
    await page.locator('#activityHospitalLevel').evaluate(el => {
      el.value = 'Synthetic Confirmed Grade';
      delete el.dataset.activityAutofilled;
      el.dispatchEvent(new Event('input', {bubbles:true}));
    });
    await page.getByRole('button', {name:'编辑该明细'}).click();
    await page.click('#addActivityMeetingDetail');
    assert.equal(await page.locator('#activityDepartmentDirector').inputValue(), parentPerson.customerName);
    assert.equal(await rows.count(), 2);
    await page.locator('#activityForm [data-save-intent=draft]').click();
    await page.waitForFunction(() => !document.getElementById('activityDialog').open);
    const saved = await page.evaluate(() => state.activities.find(item => item.topic === 'Synthetic Application'));
    assert.equal(saved.hospitalId, 'H_SYN_004');
    assert.equal(saved.hospitalLevel, 'Synthetic Confirmed Grade');
    assert.equal(saved.departmentId, parentPerson.departmentId);
    assert.equal(saved.budgetMeal, 71);
    assert.equal(saved.directorCustomerId, parentPerson.customerId);
    assert.equal(saved.meetingDetails.length, 2);
    assert.equal(saved.meetingDetails[0].topic, 'Synthetic Revised Meeting');
    assert.equal(saved.meetingDetails[0].hospitalId, 'H_SYN_009');
    assert.equal(saved.meetingDetails[0].budgetMeal, 0);
    assert.equal(saved.meetingDetails[0].attendees, null);
    const downloads = [];
    page.on('download', item => downloads.push(item));
    await page.evaluate(id => {
      activityCenterApp.openActivityById(id);
      state.activities.find(item => item.id === 'A_SYN_DETAIL_SOURCE').topic = 'Synthetic Changed Source';
    }, saved.id);
    assert.equal(await page.locator('#activityTopic').inputValue(), 'Synthetic Application');
    assert.equal(await page.locator('#activityHospitalLevel').inputValue(), 'Synthetic Confirmed Grade');
    assert.equal(await page.locator('#activityApplicant').inputValue(), 'Synthetic Applicant');
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => document.body.textContent.includes('会议明细来源已变更'));
    assert.equal(downloads.length, 0);
    await page.evaluate(() => { state.activities.find(item => item.id === 'A_SYN_DETAIL_SOURCE').topic = 'Synthetic Source'; });
    await page.evaluate(() => {
      const write = XLSX.write;
      XLSX.write = (...args) => {
        XLSX.write = write;
        throw new Error('Synthetic workbook generation failure');
      };
    });
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => document.body.textContent.includes('申请表准备或本地保存失败'))
      .catch(async error => {
        const context = await page.evaluate(() => {
          const draft = activityCenterApp.captureNavigationState().editorDraft;
          const person = customerProfileV1App.getMasterRecords().find(row => row.customerId === draft.directorCustomerId);
          return {hospital:draft.hospitalId, departments:draft.departmentIds, person:person && [person.hospitalId, person.departmentIds, person.departmentId]};
        });
        throw new Error('Workbook failure path: ' + await page.locator('#toast').textContent() + ' ' + JSON.stringify(context), {cause:error});
      });
    assert.equal(downloads.length, 0);
    assert.equal(await page.evaluate(id => state.activities.find(item => item.id === id).isDraft, saved.id), true);
    const tasksBefore = await page.evaluate(id => {
      const activity = state.activities.find(item => item.id === id);
      state.tasks = ActivityTaskAdapter.syncActivityTasks({...activity, approvalStatus:'已通过'}, state.tasks).tasks;
      return state.tasks.filter(task => task.sourceId === id).map(task => [task.id, task.hospitalId, task.departmentId]).sort();
    }, saved.id);
    assert.ok(tasksBefore.length);
    await page.locator('#activityApprovalStatus').evaluate(el => {
      el.value = '已通过';
      el.dispatchEvent(new Event('change', {bubbles:true}));
    });
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => !document.getElementById('activityDialog').open);
    assert.equal(downloads.length, 2);
    assert.deepEqual(downloads.map(item => item.suggestedFilename()).sort(), ['Synthetic_Request.docx', 'Synthetic_Request.xlsx']);
    const sheet = XLSX.read(fs.readFileSync(await downloads.find(item => item.suggestedFilename().endsWith('.xlsx')).path())).Sheets['Public Activity'];
    const fields = XLSX.utils.sheet_to_json(sheet, {header:1, defval:null});
    assert.deepEqual(fields.filter(row => row[0] === 'Detail ID').map(row => row[1]), saved.meetingDetails.map(detail => detail.detailId));
    assert.deepEqual(fields.filter(row => row[0] === 'Meeting Actual Meal').map(row => row[1]), [null, 0]);
    assert.equal(fields.find(row => row[0] === 'Budget Executor')[1], 'Synthetic Executor');
    assert.equal(fields.find(row => row[0] === 'Hospital ID')[1], 'H_SYN_004');
    assert.deepEqual(fields.filter(row => row[0] === 'Meeting Hospital ID').map(row => row[1]), ['H_SYN_009', 'H_SYN_009']);
    const archive = await JSZip.loadAsync(fs.readFileSync(await downloads.find(item => item.suggestedFilename().endsWith('.docx')).path()));
    const word = await archive.file('word/document.xml').async('string');
    assert.ok(word.includes('Synthetic_Request.xlsx'));
    for (const detail of saved.meetingDetails) assert.ok(word.includes(detail.detailId));
    assert.equal(await page.evaluate(id => state.activities.filter(item => item.id === id).length, saved.id), 1);
    const after = await page.evaluate(id => ({
      activity:JSON.parse(localStorage.getItem('work-progress-desk-v1')).activities.find(item => item.id === id),
      tasks:state.tasks.filter(task => task.sourceId === id).map(task => [task.id, task.hospitalId, task.departmentId]).sort()
    }), saved.id);
    assert.deepEqual(after.tasks, tasksBefore);
    assert.equal(after.activity.directorCustomerId, parentPerson.customerId);
    assert.equal(after.activity.meetingDetailDraft, undefined);
    await page.evaluate(id => {
      const activity = state.activities.find(item => item.id === id);
      activity.meetingDetails[0].speaker = 'Synthetic Unresolved Speaker';
      activityCenterApp.openActivityById(id);
    }, saved.id);
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => document.body.textContent.includes('会议明细人员身份待确认'));
    assert.equal(downloads.length, 2);
    await page.evaluate(() => activityCenterApp.openEditor({
      activityDate:'2030-04-15', applicationDate:'2030-04-15', type:'病例收集',
      product:'Primary Product A', hospital:'Synthetic Hospital', department:'Synthetic Department',
      topic:'Synthetic Case Application'
    }));
    assert.equal(await page.locator('#activityApplicant').inputValue(), '');
    assert.equal(await page.locator('#activityBudgetExecutor').inputValue(), '');
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => document.body.textContent.includes('请选择病例申请输出方式'));
    assert.equal(downloads.length, 2);
    await page.locator('#activityOutputFileName').fill('Synthetic Case');
    await page.click('#addActivityMeetingDetail');
    await page.selectOption('#activityCaseOutput', 'word-inline');
    let excelRequests = 0;
    await page.route('**/department-meeting.xlsx', route => { excelRequests++; return route.abort(); });
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => !document.getElementById('activityDialog').open);
    assert.equal(excelRequests, 0);
    assert.equal(downloads.length, 3);
    const inlineZip = await JSZip.loadAsync(fs.readFileSync(await downloads[2].path()));
    const inline = await inlineZip.file('word/document.xml').async('string');
    const caseRecord = await page.evaluate(() => state.activities.find(item => item.topic === 'Synthetic Case Application'));
    const caseDetailId = caseRecord.meetingDetails[0].detailId;
    assert.equal(caseRecord.caseOutput, 'word-inline');
    assert.ok(inline.includes(caseDetailId));
    assert.ok(!inline.includes('Synthetic Case.xlsx'));
    await page.unroute('**/department-meeting.xlsx');
    await page.evaluate(id => activityCenterApp.openActivityById(id), caseRecord.id);
    assert.equal(await page.locator('#activityCaseOutput').inputValue(), 'word-inline');
    await page.selectOption('#activityCaseOutput', 'word-excel');
    await page.click('#exportActivityButton');
    await page.waitForFunction(() => !document.getElementById('activityDialog').open);
    assert.equal(downloads.length, 5);
    const bundle = downloads.slice(3);
    const attachment = bundle.find(item => item.suggestedFilename().endsWith('.xlsx'));
    const cover = bundle.find(item => item.suggestedFilename().endsWith('.docx'));
    const coverZip = await JSZip.loadAsync(fs.readFileSync(await cover.path()));
    const coverXml = await coverZip.file('word/document.xml').async('string');
    assert.ok(coverXml.includes(attachment.suggestedFilename()));
    assert.ok(!coverXml.includes(caseDetailId));
    const caseSheet = XLSX.read(fs.readFileSync(await attachment.path())).Sheets['Public Activity'];
    assert.ok(XLSX.utils.sheet_to_json(caseSheet, {header:1}).some(row => row[0] === 'Detail ID' && row[1] === caseDetailId));
    console.log(JSON.stringify({status:'PASS', checks:['meeting exports preserved', 'detail edit and draft reopen', 'source and identity rejection', 'failed workbook preserves draft', 'missing versus zero', 'manual fields stay blank', 'case requires explicit mode', 'case Word-only with inline details and no Excel fetch', 'case Word with exact Excel attachment reference and details', 'case mode survives reopen']}));
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
