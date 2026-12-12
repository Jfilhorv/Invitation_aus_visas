const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8000/');
  await page.waitForSelector('#rankBody tr');
  await page.locator('[data-scope=WA]').click();
  await page.waitForFunction(()=>document.querySelector('#gLatestRound').textContent.includes('Dec'));
  assert.match(await page.locator('#gLatestRound').innerText(),/1 Dec(?:ember)? 2026/);
  assert.equal(await page.locator('#gInvitations').innerText(),'2,470');
  await page.locator('#fBusca').fill('331212');
  await page.waitForFunction(()=>document.querySelector('#histTitle').textContent==='Carpenter');
  assert.match(await page.locator('#histSub').innerText(),/2026-12/);
  assert.equal(await page.locator('#kLast').innerText(),'65');
  await page.waitForTimeout(1800); // Capture after the existing chart animation.
  await page.screenshot({path:path.join(__dirname,'../dados/validacao/2026-12-12/home-wa.png'),fullPage:true});
  await page.locator('[data-scope=ACT]').click();
  await page.locator('#fBusca').fill('');
  await page.waitForFunction(()=>document.querySelector('#gLatestRound').textContent.includes('Nov'));
  assert.match(await page.locator('#gLatestRound').innerText(),/30 Nov(?:ember)? 2026/);
  assert.equal(await page.locator('#gInvitations').innerText(),'255');
  await page.goto('http://127.0.0.1:8000/analytics.html');
  await page.waitForSelector('.overview-card');
  const cards=await page.locator('#overviewGrid').innerText();
  assert.match(cards,/1 Dec 2026/);assert.match(cards,/30 Nov 2026/);assert.match(cards,/15 Oct 2026/);
  assert.match(await page.locator('#coverageGrid').innerText(),/14 Dec 2026/);
  assert.equal(await page.locator('#coverageGrid').getByText('TAS',{exact:true}).count(),0);
  await page.screenshot({path:path.join(__dirname,'../dados/validacao/2026-12-12/analytics.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.goto('http://127.0.0.1:8000/');await page.waitForSelector('#rankBody tr',{state:'attached'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:path.join(__dirname,'../dados/validacao/2026-12-12/home-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);console.log(JSON.stringify({result:'PASS',Home:'WA 1 Dec / ACT 30 Nov',Analytics:'dates and schedules updated',mobileOverflow:false,errors}));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
