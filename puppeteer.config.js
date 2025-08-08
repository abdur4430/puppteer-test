const os = require('os');

const puppeteerConfig = {
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--no-first-run',
    '--no-zygote',
    '--disable-gpu'
  ]
};

// Windows-specific Chrome path (if needed)
if (os.platform() === 'win32') {
  // Puppeteer will auto-detect Chrome installation
  // But you can specify manually if needed:
  // puppeteerConfig.executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
}

module.exports = puppeteerConfig;