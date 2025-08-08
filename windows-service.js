// windows-service.js
const Service = require('node-windows').Service;
const path = require('path');

// Create a new service object
const svc = new Service({
  name: 'YouTube Analyzer Service',
  description: 'YouTube video analysis with transcription and AI detection',
  script: path.join(__dirname, 'server.js'),
  nodeOptions: [
    '--harmony',
    '--max_old_space_size=4096'
  ]
});

// Listen for the "install" event, which indicates the process is available as a service.
svc.on('install', function() {
  console.log('Service installed successfully');
  svc.start();
});

svc.on('start', function() {
  console.log('Service started successfully');
});

// Install the service
if (process.argv[2] === 'install') {
  svc.install();
} else if (process.argv[2] === 'uninstall') {
  svc.uninstall();
} else {
  console.log('Usage: node windows-service.js [install|uninstall]');
}