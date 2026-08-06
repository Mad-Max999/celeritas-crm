const puppeteer = require('puppeteer');
const { spawn } = require('child_process');

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

(async () => {
  console.log('Starting backend...');
  const backend = spawn('node', ['server.js'], { cwd: 'C:/SALES DATABASE/backend', shell: true });
  
  console.log('Starting frontend...');
  const frontend = spawn('npm.cmd', ['run', 'dev'], { cwd: 'C:/SALES DATABASE/frontend', shell: true });

  await delay(5000); // wait for servers to start

  console.log('Launching browser...');
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', error => console.log('PAGE ERROR:', error.message));

  try {
    console.log('Navigating to app...');
    await page.goto('http://localhost:5173', { waitUntil: 'networkidle2' });

    console.log('Logging in...');
    await page.type('input[type="text"]', 'admin');
    await page.type('input[type="password"]', 'admin');
    await page.click('button[type="submit"]');

    await delay(2000);

    console.log('Navigating to Database tab...');
    const tabs = await page.$$('.nav-item');
    for (const tab of tabs) {
      const text = await page.evaluate(el => el.textContent, tab);
      if (text.includes('DATABASE')) {
        await tab.click();
        break;
      }
    }

    await delay(2000);

    const rows = await page.$$('.data-table tbody tr');
    if (rows.length > 0) {
      await rows[0].click();
      await delay(2000);
      
      const modal = await page.$('.modal-overlay');
      if (modal) {
        console.log('Modal successfully opened!');
      } else {
        console.log('Modal did NOT open!');
      }
    } else {
      console.log('No rows found in table!');
    }

  } catch (err) {
    console.error('Error during test:', err);
  } finally {
    console.log('Cleaning up...');
    await browser.close();
    backend.kill();
    frontend.kill();
    process.exit(0);
  }
})();
