.
├── server.js # Main Express server and processing logic
├── puppeteer.config.js # Puppeteer launch configuration
├── windows-service.js # Windows service setup script
├── storage/ # Output directories for screenshots, audio, and results
│ ├── screenshots/
│ ├── audio/
│ └── results/
├── package.json
└── .env # Environment variables (API keys, port, etc.)

yaml
Copy
Edit

---

## ⚙️ Requirements

- **Node.js** >= 18
- **npm** >= 8
- **FFmpeg** installed and available in your system’s PATH
- API keys:
  - `ELEVENLABS_API_KEY` from [ElevenLabs](https://elevenlabs.io)
  - `GPTZERO_API_KEY` from [GPTZero](https://gptzero.me)

---

## 🔧 Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/abdur4430/puppteer-test.git
   cd puppteer-test
Install dependencies

bash
Copy
Edit
npm install
Set up environment variables
Create a .env file:

env
Copy
Edit
ELEVENLABS_API_KEY=your_elevenlabs_api_key
GPTZERO_API_KEY=your_gptzero_api_key
PORT=3000
NODE_ENV=development
Create storage directories (optional — will be created automatically)

bash
Copy
Edit
npm run setup-dirs
▶️ Usage
Development Mode
bash
Copy
Edit
npm run dev
Production Mode
bash
Copy
Edit
npm start
Windows Service
Install as a service:

bash
Copy
Edit
npm run install-service
Uninstall the service:

bash
Copy
Edit
npm run uninstall-service
📡 API Endpoints
Note: Example routes are based on server.js — update this section with actual implemented endpoints.

Method	Endpoint	Description
POST	/analyze	Analyze a YouTube video by URL
GET	/results/:id	Retrieve analysis results by Job ID

🛠️ Tech Stack
Node.js + Express

Puppeteer (Browser automation)

ytdl-core (YouTube download)

fluent-ffmpeg (Audio conversion)

ElevenLabs API (Speech-to-text)

GPTZero API (AI content detection)

node-windows (Windows service integration)

⚠️ Notes
Without valid API keys, transcription and AI detection will be skipped.

Puppeteer is set to headless: true by default in puppeteer.config.js.

This tool is for educational and research purposes; ensure compliance with YouTube's Terms of Service.

📄 License
This project is licensed under the ISC License.

✨ Author
Abdur Rehman

yaml
Copy
Edit

---

If you want, I can also **add Docsify** to this repo so you’ll have a live GitHub Pages documentation site built from this README.  
That way, your documentation looks like a proper web app.







You said:
create a complete text readme file and i will paste that into my github repo


ChatGPT said:
Here’s the complete text for your README.md file — you can copy and paste this directly into your GitHub repository.

🎥 YouTube Analyzer
A Node.js service that downloads YouTube videos, extracts audio, transcribes speech using ElevenLabs Scribe, and analyzes the transcript for AI-generated content using GPTZero.
The app uses Puppeteer for browser automation and can run as a standalone service or as a Windows background service.

🚀 Features
YouTube Video Processing

Downloads videos via ytdl-core

Creates placeholder screenshots or can be extended to real screenshots with Puppeteer

Audio Processing

Converts video audio to WAV format with fluent-ffmpeg

Supports fallback to yt-dlp

Speech-to-Text

Integrates with ElevenLabs Scribe for transcription

Supports speaker diarization and word timestamps

AI Detection

Analyzes transcript segments with GPTZero for AI-generated probability

Windows Service Support

Install/uninstall as a Windows service via node-windows

📂 Project Structure
bash
Copy
Edit
.
├── server.js                # Main Express server and processing logic
├── puppeteer.config.js      # Puppeteer launch configuration
├── windows-service.js       # Windows service setup script
├── storage/                 # Output directories for screenshots, audio, and results
│   ├── screenshots/
│   ├── audio/
│   └── results/
├── package.json
└── .env                     # Environment variables (API keys, port, etc.)
⚙️ Requirements
Node.js >= 18

npm >= 8

FFmpeg installed and available in your system’s PATH

API keys:

ELEVENLABS_API_KEY from ElevenLabs

GPTZERO_API_KEY from GPTZero

🔧 Installation
Clone the repository

bash
Copy
Edit
git clone https://github.com/abdur4430/puppteer-test.git
cd puppteer-test
Install dependencies

bash
Copy
Edit
npm install
Set up environment variables
Create a .env file:

env
Copy
Edit
ELEVENLABS_API_KEY=your_elevenlabs_api_key
GPTZERO_API_KEY=your_gptzero_api_key
PORT=3000
NODE_ENV=development
Create storage directories (optional — will be created automatically)

bash
Copy
Edit
npm run setup-dirs
▶️ Usage
Development Mode
bash
Copy
Edit
npm run dev
Production Mode
bash
Copy
Edit
npm start
Windows Service
Install as a service:

bash
Copy
Edit
npm run install-service
Uninstall the service:

bash
Copy
Edit
npm run uninstall-service
📡 API Endpoints
Note: Example routes are based on server.js — update this section with actual implemented endpoints.

Method	Endpoint	Description
POST	/analyze	Analyze a YouTube video by URL
GET	/results/:id	Retrieve analysis results by Job ID

🛠️ Tech Stack
Node.js + Express

Puppeteer (Browser automation)

ytdl-core (YouTube download)

fluent-ffmpeg (Audio conversion)

ElevenLabs API (Speech-to-text)

GPTZero API (AI content detection)

node-windows (Windows service integration)

⚠️ Notes
Without valid API keys, transcription and AI detection will be skipped.

Puppeteer is set to headless: true by default in puppeteer.config.js.

✨ Author
Abdur Rehman
