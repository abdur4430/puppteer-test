// Load environment variables
require('dotenv').config();

const express = require('express');
const puppeteer = require('puppeteer');
const ytdl = require('ytdl-core');
const ffmpeg = require('fluent-ffmpeg');
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 8080;

// Debug environment variables
console.log('PORT from env:', process.env.PORT);
console.log('Environment loaded:', process.env.NODE_ENV);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Storage directories
const STORAGE_DIR = './storage';
const SCREENSHOTS_DIR = './storage/screenshots';
const AUDIO_DIR = './storage/audio';
const RESULTS_DIR = './storage/results';

// Initialize storage directories
async function initializeStorage() {
    const dirs = [STORAGE_DIR, SCREENSHOTS_DIR, AUDIO_DIR, RESULTS_DIR];
    for (const dir of dirs) {
        try {
            await fs.mkdir(dir, { recursive: true });
        } catch (error) {
            console.error(`Error creating directory ${dir}:`, error);
        }
    }
}

// Configuration validation
function validateConfig() {
    const requiredEnvVars = ['ELEVENLABS_API_KEY', 'GPTZERO_API_KEY'];
    const missing = requiredEnvVars.filter(env => !process.env[env] || process.env[env] === 'your_elevenlabs_api_key_here' || process.env[env] === 'your_gptzero_api_key_here');
    
    if (missing.length > 0) {
        console.warn('Missing or placeholder API keys:', missing.join(', '));
        console.warn('Some features may not work properly without real API keys');
    } else {
        console.log('✅ API keys configured');
    }
}

// Utility function to validate YouTube URL
function isValidYouTubeURL(url) {
    const ytRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+/;
    return ytRegex.test(url);
}

// Function to create placeholder screenshot (Skip actual screenshot capture)
async function createPlaceholderScreenshot(url, screenshotPath) {
    try {
        console.log('Creating placeholder screenshot...');
        
        // Create a simple SVG placeholder
        const placeholderSvg = `
<svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg">
    <defs>
        <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#ff6b6b;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#4ecdc4;stop-opacity:1" />
        </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#grad1)"/>
    <rect x="10" y="10" width="1900" height="1060" fill="none" stroke="#ffffff" stroke-width="4"/>
    <text x="50%" y="45%" font-family="Arial, sans-serif" font-size="64" text-anchor="middle" fill="#ffffff" font-weight="bold">
        🎥 YouTube Video Analysis
    </text>
    <text x="50%" y="55%" font-family="Arial, sans-serif" font-size="32" text-anchor="middle" fill="#ffffff">
        Screenshot capture skipped for faster processing
    </text>
    <text x="50%" y="65%" font-family="Arial, sans-serif" font-size="24" text-anchor="middle" fill="#ffffff" opacity="0.8">
        URL: ${url}
    </text>
</svg>`;
        
        // Save as SVG file
        const svgPath = screenshotPath.replace('.png', '.svg');
        await fs.writeFile(svgPath, placeholderSvg);
        
        console.log(`Placeholder screenshot created: ${svgPath}`);
        return true;
        
    } catch (error) {
        console.error('Failed to create placeholder screenshot:', error);
        return false;
    }
}

// Updated audio download function with better error handling and fallbacks
async function downloadAndConvertAudio(url, outputPath) {
    return new Promise(async (resolve, reject) => {
        try {
            console.log('Starting audio download...');
            console.log('Checking video info...');
            
            // First, validate the video and get info
            let info;
            try {
                info = await ytdl.getInfo(url);
                console.log(`Video title: ${info.videoDetails.title}`);
                console.log(`Duration: ${info.videoDetails.lengthSeconds} seconds`);
            } catch (infoError) {
                console.error('Failed to get video info:', infoError.message);
                throw new Error(`Cannot access video: ${infoError.message}`);
            }
            
            // Check if video is available
            if (!info.videoDetails.isLiveContent && info.videoDetails.lengthSeconds === '0') {
                throw new Error('Video appears to be unavailable or has no content');
            }
            
            // Get available formats and filter for audio
            const audioFormats = ytdl.filterFormats(info.formats, 'audioonly');
            console.log(`Found ${audioFormats.length} audio formats`);
            
            if (audioFormats.length === 0) {
                throw new Error('No audio formats available for this video');
            }
            
            // Try different audio quality options
            const qualityOptions = [
                { quality: 'highestaudio', filter: 'audioonly' },
                { quality: 'lowestaudio', filter: 'audioonly' },
                { filter: 'audioonly' },
                { quality: 'highest', filter: (format) => format.hasAudio }
            ];
            
            let stream = null;
            let lastError = null;
            
            for (const option of qualityOptions) {
                try {
                    console.log(`Trying option:`, option);
                    stream = ytdl(url, option);
                    
                    // Test if stream is working by listening for data
                    await new Promise((resolve, reject) => {
                        const timeout = setTimeout(() => {
                            reject(new Error('Stream timeout - no data received'));
                        }, 10000);
                        
                        stream.once('response', () => {
                            clearTimeout(timeout);
                            resolve();
                        });
                        
                        stream.once('error', (err) => {
                            clearTimeout(timeout);
                            reject(err);
                        });
                    });
                    
                    console.log('Stream established successfully');
                    break;
                    
                } catch (streamError) {
                    console.warn(`Option failed:`, streamError.message);
                    lastError = streamError;
                    stream = null;
                    continue;
                }
            }
            
            if (!stream) {
                throw new Error(`All stream options failed. Last error: ${lastError?.message}`);
            }
            
            // Convert with ffmpeg
            const ffmpegCommand = ffmpeg(stream)
                .audioBitrate(128)
                .audioChannels(1)
                .audioFrequency(16000)
                .format('wav')
                .on('start', (commandLine) => {
                    console.log('FFmpeg started with command: ' + commandLine);
                })
                .on('progress', (progress) => {
                    if (progress.percent) {
                        console.log('Processing: ' + Math.round(progress.percent) + '% done');
                    }
                })
                .on('error', (err) => {
                    console.error('FFmpeg error:', err);
                    reject(new Error('Audio conversion failed: ' + err.message));
                })
                .on('end', () => {
                    console.log(`Audio converted successfully: ${outputPath}`);
                    resolve();
                });
            
            // Add timeout for the entire conversion process
            const conversionTimeout = setTimeout(() => {
                ffmpegCommand.kill('SIGKILL');
                reject(new Error('Conversion timeout - process took too long'));
            }, 300000); // 5 minutes
            
            ffmpegCommand.on('end', () => {
                clearTimeout(conversionTimeout);
            });
            
            ffmpegCommand.on('error', () => {
                clearTimeout(conversionTimeout);
            });
            
            ffmpegCommand.save(outputPath);
                
        } catch (error) {
            console.error('Audio download failed:', error);
            reject(new Error('Failed to download audio: ' + error.message));
        }
    });
}

// Alternative function using yt-dlp as fallback (if you want to install it)
async function downloadAudioWithYtDlp(url, outputPath) {
    const { exec } = require('child_process');
    const util = require('util');
    const execPromise = util.promisify(exec);
    
    try {
        console.log('Using yt-dlp as fallback...');
        
        // Check if yt-dlp is available
        try {
            await execPromise('yt-dlp --version');
        } catch (error) {
            throw new Error('yt-dlp not found. Please install it: pip install yt-dlp');
        }
        
        const command = `yt-dlp -x --audio-format wav --audio-quality 0 -o "${outputPath.replace('.wav', '.%(ext)s')}" "${url}"`;
        
        console.log('Executing:', command);
        const { stdout, stderr } = await execPromise(command, { timeout: 300000 });
        
        console.log('yt-dlp output:', stdout);
        if (stderr) console.warn('yt-dlp warnings:', stderr);
        
        return true;
        
    } catch (error) {
        console.error('yt-dlp failed:', error);
        throw error;
    }
}

// Function to transcribe audio with ElevenLabs Scribe
async function transcribeAudio(audioPath) {
    if (!process.env.ELEVENLABS_API_KEY || process.env.ELEVENLABS_API_KEY === 'your_elevenlabs_api_key_here') {
        throw new Error('ElevenLabs API key not configured properly');
    }

    try {
        console.log('Starting transcription with ElevenLabs...');
        const audioBuffer = await fs.readFile(audioPath);
        
        // Create FormData for multipart upload
        const FormData = require('form-data');
        const formData = new FormData();
        
        formData.append('audio', audioBuffer, {
            filename: 'audio.wav',
            contentType: 'audio/wav'
        });
        formData.append('model', 'scribe-v1');
        formData.append('enable_speaker_diarization', 'true');
        formData.append('enable_word_timestamps', 'true');
        
        const response = await axios.post(
            'https://api.elevenlabs.io/v1/speech-to-text',
            formData,
            {
                headers: {
                    'xi-api-key': process.env.ELEVENLABS_API_KEY,
                    ...formData.getHeaders()
                },
                timeout: 300000 // 5 minutes timeout
            }
        );
        
        console.log('Transcription completed successfully');
        return response.data;
        
    } catch (error) {
        console.error('Transcription failed:', error.response?.data || error.message);
        throw new Error('Failed to transcribe audio with ElevenLabs: ' + (error.response?.data?.detail || error.message));
    }
}

// Function to analyze text with GPTZero
async function analyzeWithGPTZero(text) {
    if (!process.env.GPTZERO_API_KEY || process.env.GPTZERO_API_KEY === 'your_gptzero_api_key_here') {
        console.warn('GPTZero API key not configured properly, skipping AI analysis');
        return null;
    }

    try {
        const response = await axios.post(
            'https://api.gptzero.me/v2/predict/text',
            {
                document: text,
                version: '2024-01-09'
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.GPTZERO_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                timeout: 30000
            }
        );
        
        return response.data.documents?.[0]?.average_generated_prob || 0;
        
    } catch (error) {
        console.error('GPTZero analysis failed:', error.response?.data || error.message);
        return null;
    }
}

// Function to process transcript with AI probability analysis
async function processTranscript(transcript) {
    if (!transcript.segments || !Array.isArray(transcript.segments)) {
        console.warn('No segments found in transcript');
        return transcript;
    }
    
    console.log(`Processing ${transcript.segments.length} transcript segments...`);
    const processedSegments = [];
    
    for (let i = 0; i < transcript.segments.length; i++) {
        const segment = transcript.segments[i];
        const segmentText = segment.text || '';
        
        console.log(`Analyzing segment ${i + 1}/${transcript.segments.length}`);
        
        if (segmentText.trim()) {
            const aiProbability = await analyzeWithGPTZero(segmentText);
            
            processedSegments.push({
                ...segment,
                ai_probability: aiProbability
            });
            
            // Add small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 100));
        } else {
            processedSegments.push({
                ...segment,
                ai_probability: null
            });
        }
    }
    
    console.log('Transcript processing completed');
    return {
        ...transcript,
        segments: processedSegments
    };
}

// Updated main analysis function with better error handling
async function analyzeYouTubeVideo(url, jobId) {
    const screenshotPath = path.join(SCREENSHOTS_DIR, `${jobId}.png`);
    const audioPath = path.join(AUDIO_DIR, `${jobId}.wav`);
    const resultPath = path.join(RESULTS_DIR, `${jobId}.json`);
    
    try {
        console.log(`🚀 Starting analysis for job ${jobId}`);
        console.log(`📹 Video URL: ${url}`);
        
        // Validate YouTube URL format more thoroughly
        if (!ytdl.validateURL(url)) {
            throw new Error('Invalid YouTube URL format');
        }
        
        // Step 1: Create placeholder screenshot (Skip actual capture)
        console.log('📸 Creating placeholder screenshot...');
        await createPlaceholderScreenshot(url, screenshotPath);
        
        // Step 2: Download and convert audio with retries
        console.log('🎵 Downloading and converting audio...');
        let audioDownloaded = false;
        let lastError = null;
        
        // Try the main method first
        try {
            await downloadAndConvertAudio(url, audioPath);
            audioDownloaded = true;
            console.log('✅ Audio downloaded successfully with ytdl-core');
        } catch (error) {
            console.warn('❌ ytdl-core failed:', error.message);
            lastError = error;
        }
        
        // If main method fails, try yt-dlp fallback
        if (!audioDownloaded) {
            console.log('🔄 Trying yt-dlp fallback method...');
            try {
                await downloadAudioWithYtDlp(url, audioPath);
                audioDownloaded = true;
                console.log('✅ Audio downloaded successfully with yt-dlp');
            } catch (altError) {
                console.error('❌ yt-dlp also failed:', altError.message);
                throw new Error(`Audio download failed: ${lastError.message}. Fallback also failed: ${altError.message}`);
            }
        }
        
        // Verify audio file was created and has content
        try {
            const audioStats = await fs.stat(audioPath);
            if (audioStats.size < 1000) { // Less than 1KB indicates likely failure
                throw new Error('Audio file appears to be empty or corrupted');
            }
            console.log(`Audio file size: ${(audioStats.size / 1024 / 1024).toFixed(2)} MB`);
        } catch (statError) {
            throw new Error('Audio file verification failed: ' + statError.message);
        }
        
        // Step 3: Transcribe audio
        console.log('📝 Transcribing audio with ElevenLabs...');
        let transcript;
        try {
            transcript = await transcribeAudio(audioPath);
            console.log('✅ Transcription completed');
        } catch (transcribeError) {
            console.error('❌ Transcription failed:', transcribeError.message);
            throw new Error(`Transcription failed: ${transcribeError.message}`);
        }
        
        // Step 4: Analyze with GPTZero
        console.log('🤖 Analyzing content with GPTZero...');
        let processedTranscript;
        try {
            processedTranscript = await processTranscript(transcript);
            console.log('✅ AI analysis completed');
        } catch (analysisError) {
            console.warn('❌ AI analysis failed:', analysisError.message);
            // Continue without AI analysis if it fails
            processedTranscript = transcript;
        }
        
        // Step 5: Save results
        const result = {
            id: jobId,
            url: url,
            timestamp: new Date().toISOString(),
            screenshot_path: screenshotPath.replace('.png', '.svg'),
            audio_path: audioPath,
            transcript: processedTranscript,
            status: 'completed',
            processing_info: {
                screenshot_method: 'placeholder',
                audio_format: '16kHz mono WAV',
                transcription_service: 'ElevenLabs Scribe',
                ai_detection_service: 'GPTZero'
            }
        };
        
        await fs.writeFile(resultPath, JSON.stringify(result, null, 2));
        
        console.log(`✅ Analysis completed successfully for job ${jobId}`);
        return result;
        
    } catch (error) {
        console.error(`❌ Analysis failed for job ${jobId}:`, error.message);
        
        const errorResult = {
            id: jobId,
            url: url,
            timestamp: new Date().toISOString(),
            error: error.message,
            status: 'failed',
            error_details: {
                message: error.message,
                stack: error.stack,
                troubleshooting: {
                    common_causes: [
                        'Video may be private, deleted, or region-blocked',
                        'YouTube may have changed their API',
                        'Network connectivity issues',
                        'FFmpeg not properly installed'
                    ],
                    suggestions: [
                        'Try a different YouTube video',
                        'Check if the video is publicly accessible',
                        'Verify FFmpeg installation',
                        'Update ytdl-core: npm update ytdl-core',
                        'Consider installing yt-dlp as fallback: pip install yt-dlp'
                    ]
                }
            }
        };
        
        try {
            await fs.writeFile(resultPath, JSON.stringify(errorResult, null, 2));
        } catch (writeError) {
            console.error('Failed to save error result:', writeError);
        }
        
        throw error;
    } finally {
        // Cleanup: Remove audio file if processing failed to save disk space
        if (audioPath) {
            try {
                const resultExists = await fs.access(resultPath).then(() => true).catch(() => false);
                if (!resultExists) {
                    await fs.unlink(audioPath).catch(() => {}); // Ignore cleanup errors
                }
            } catch (cleanupError) {
                // Ignore cleanup errors
            }
        }
    }
}

// Routes
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>YouTube Video Analyzer</title>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <style>
                * { box-sizing: border-box; }
                body { 
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    margin: 0;
                    padding: 20px;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    min-height: 100vh;
                }
                .container {
                    max-width: 800px;
                    margin: 0 auto;
                    background: white;
                    border-radius: 15px;
                    padding: 40px;
                    box-shadow: 0 20px 40px rgba(0,0,0,0.1);
                }
                h1 { 
                    color: #333;
                    text-align: center;
                    margin-bottom: 10px;
                    font-size: 2.5em;
                }
                .subtitle {
                    text-align: center;
                    color: #666;
                    margin-bottom: 40px;
                    font-size: 1.2em;
                }
                .form-group { margin-bottom: 25px; }
                label { 
                    display: block; 
                    margin-bottom: 8px; 
                    font-weight: 600;
                    color: #333;
                }
                input[type="url"] { 
                    width: 100%; 
                    padding: 15px; 
                    font-size: 16px; 
                    border: 2px solid #e1e1e1;
                    border-radius: 8px;
                    transition: border-color 0.3s ease;
                }
                input[type="url"]:focus {
                    border-color: #667eea;
                    outline: none;
                    box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
                }
                button { 
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white; 
                    padding: 15px 30px; 
                    border: none; 
                    border-radius: 8px; 
                    cursor: pointer; 
                    font-size: 16px;
                    font-weight: 600;
                    width: 100%;
                    transition: transform 0.2s ease;
                }
                button:hover { 
                    transform: translateY(-2px);
                    box-shadow: 0 5px 15px rgba(102, 126, 234, 0.3);
                }
                .features {
                    background: #f8f9fa;
                    padding: 25px;
                    border-radius: 10px;
                    margin: 30px 0;
                }
                .features h3 {
                    color: #333;
                    margin-bottom: 15px;
                }
                .features ul {
                    list-style: none;
                    padding: 0;
                }
                .features li {
                    padding: 8px 0;
                    color: #666;
                }
                .features li:before {
                    content: "✅ ";
                    margin-right: 8px;
                }
                .api-section {
                    margin-top: 30px;
                    padding-top: 30px;
                    border-top: 1px solid #e1e1e1;
                }
                .endpoint {
                    background: #f1f3f4;
                    padding: 12px 15px;
                    margin: 8px 0;
                    border-radius: 6px;
                    font-family: 'Courier New', monospace;
                    font-size: 14px;
                    border-left: 4px solid #667eea;
                }
                .status {
                    padding: 15px;
                    border-radius: 8px;
                    margin-top: 20px;
                }
                .note {
                    background: #fff3cd;
                    color: #856404;
                    border: 1px solid #ffeaa7;
                    padding: 15px;
                    border-radius: 8px;
                    margin-top: 20px;
                }
                .update {
                    background: #d1ecf1;
                    color: #0c5460;
                    border: 1px solid #bee5eb;
                    padding: 15px;
                    border-radius: 8px;
                    margin-top: 20px;
                }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>🎥 YouTube Video Analyzer</h1>
                <p class="subtitle">AI-powered transcription and content analysis</p>
                
                <form action="/analyze" method="post">
                    <div class="form-group">
                        <label for="url">YouTube URL:</label>
                        <input type="url" id="url" name="url" 
                               placeholder="https://www.youtube.com/watch?v=..." 
                               required>
                    </div>
                    <button type="submit">🚀 Analyze Video</button>
                </form>
                
                <div class="features">
                    <h3>🔥 Features</h3>
                    <ul>
                        <li>High-quality audio extraction and conversion</li>
                        <li>ElevenLabs transcription with speaker diarization</li>
                        <li>Word-level timestamps for precise analysis</li>
                        <li>AI-generated content detection with GPTZero</li>
                        <li>Comprehensive JSON results with metadata</li>
                        <li>Automatic fallback to yt-dlp if ytdl-core fails</li>
                    </ul>
                </div>
                
                <div class="update">
                    <strong>🔧 Updated:</strong> Enhanced audio download with better error handling and yt-dlp fallback support!
                </div>
                
                <div class="note">
                    <strong>Note:</strong> Screenshot capture is temporarily disabled for faster processing. 
                    All other features are fully functional!
                </div>
                
                <div class="api-section">
                    <h2>📡 API Endpoints</h2>
                    <div class="endpoint"><strong>POST /analyze</strong> - Submit URL for analysis</div>
                    <div class="endpoint"><strong>GET /result/:id</strong> - Get complete analysis results</div>
                    <div class="endpoint"><strong>GET /status/:id</strong> - Check processing status</div>
                    <div class="endpoint"><strong>GET /health</strong> - Service health check</div>
                </div>
            </div>
        </body>
        </html>
    `);
});

// POST /analyze endpoint
app.post('/analyze', async (req, res) => {
    try {
        const { url } = req.body;
        
        if (!url || !isValidYouTubeURL(url)) {
            return res.status(400).json({
                error: 'Valid YouTube URL is required',
                example: 'https://www.youtube.com/watch?v=VIDEO_ID'
            });
        }
        
        const jobId = uuidv4();
        
        console.log(`📥 New analysis request: ${url} (Job: ${jobId})`);
        
        // Start analysis in background
        analyzeYouTubeVideo(url, jobId).catch(error => {
            console.error(`Background analysis failed for ${jobId}:`, error.message);
        });
        
        res.json({
            id: jobId,
            url: url,
            status: 'processing',
            message: 'Analysis started successfully. Check the result URL for progress.',
            check_url: `/result/${jobId}`,
            status_url: `/status/${jobId}`,
            estimated_time: '2-5 minutes'
        });
        
    } catch (error) {
        console.error('Analyze endpoint error:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

// GET /result/:id endpoint
app.get('/result/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const resultPath = path.join(RESULTS_DIR, `${id}.json`);
        
        try {
            const resultData = await fs.readFile(resultPath, 'utf8');
            const result = JSON.parse(resultData);
            res.json(result);
        } catch (fileError) {
            res.status(404).json({
                error: 'Result not found',
                id: id,
                message: 'Job may still be processing or does not exist',
                status_url: `/status/${id}`
            });
        }
        
    } catch (error) {
        console.error('Result endpoint error:', error);
        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

// GET /status/:id endpoint
app.get('/status/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const resultPath = path.join(RESULTS_DIR, `${id}.json`);
        
        try {
            const resultData = await fs.readFile(resultPath, 'utf8');
            const result = JSON.parse(resultData);
            res.json({
                id: result.id,
                status: result.status,
                timestamp: result.timestamp,
                url: result.url,
                error: result.error || null
            });
        } catch (fileError) {
            res.json({
                id: id,
                status: 'processing',
                message: 'Job is currently being processed',
                estimated_time: '2-5 minutes'
            });
        }
        
    } catch (error) {
        console.error('Status endpoint error:', error);
        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '1.0.1',
        node_version: process.version,
        environment: process.env.NODE_ENV,
        port: PORT,
        features: {
            screenshot_capture: false,
            audio_processing: true,
            transcription: !!process.env.ELEVENLABS_API_KEY,
            ai_detection: !!process.env.GPTZERO_API_KEY
        }
    });
});

// Error handler
app.use((error, req, res, next) => {
    console.error('Unhandled error:', error);
    res.status(500).json({
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
    });
});

// Initialize and start server
async function startServer() {
    try {
        validateConfig();
        await initializeStorage();
        
        app.listen(PORT, '0.0.0.0', () => {
            console.log('🎥 YouTube Analyzer Service Started!');
            console.log(`🌐 Server: http://localhost:${PORT}`);
            console.log(`💚 Health: http://localhost:${PORT}/health`);
            console.log(`📁 Storage: ${path.resolve(STORAGE_DIR)}`);
            console.log('🔄 Ready to analyze YouTube videos!');
            console.log('📸 Screenshot: Disabled (using placeholders)');
            console.log('🎵 Audio: Enabled');
            console.log('📝 Transcription: ' + (process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_API_KEY !== 'your_elevenlabs_api_key_here' ? 'Enabled' : 'Disabled'));
            console.log('🤖 AI Detection: ' + (process.env.GPTZERO_API_KEY && process.env.GPTZERO_API_KEY !== 'your_gptzero_api_key_here' ? 'Enabled' : 'Disabled'));
        });
        
    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('Received SIGTERM, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('Received SIGINT, shutting down gracefully');
    process.exit(0);
});

startServer();