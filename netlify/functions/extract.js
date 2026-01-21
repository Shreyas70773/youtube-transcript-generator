const https = require('https');

// Extract video ID from URL
function extractVideoId(url) {
    const patterns = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([a-zA-Z0-9_-]{11})/,
        /^([a-zA-Z0-9_-]{11})$/
    ];
    
    for (const pattern of patterns) {
        const match = url.trim().match(pattern);
        if (match) return match[1];
    }
    return null;
}

// Simple HTTPS GET request
function httpsGet(url) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { 
            headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept-Language': 'en-US,en;q=0.9'
            },
            timeout: 8000
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, data }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    });
}

// Try multiple methods to get transcript
async function getTranscript(videoId) {
    // Method 1: Try youtubetranscript.com API (free, no auth)
    try {
        const apiUrl = `https://youtubetranscript.com/?server_vid2=${videoId}`;
        const response = await httpsGet(apiUrl);
        
        if (response.status === 200 && response.data) {
            const segments = [];
            // Parse the XML response
            const textRegex = /<text start="([\d.]+)" dur="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
            let match;
            
            while ((match = textRegex.exec(response.data)) !== null) {
                const start = parseFloat(match[1]);
                let text = match[3]
                    .replace(/&amp;/g, '&')
                    .replace(/&lt;/g, '<')
                    .replace(/&gt;/g, '>')
                    .replace(/&quot;/g, '"')
                    .replace(/&#39;/g, "'")
                    .replace(/&nbsp;/g, ' ')
                    .replace(/<[^>]*>/g, '')
                    .trim();
                
                if (text) {
                    segments.push({ text, start });
                }
            }
            
            if (segments.length > 0) {
                const fullText = segments.map(s => s.text).join(' ');
                const formattedLines = segments.map(s => {
                    const minutes = Math.floor(s.start / 60);
                    const seconds = Math.floor(s.start % 60);
                    return `[${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}] ${s.text}`;
                });
                
                return {
                    success: true,
                    video_id: videoId,
                    language: 'en',
                    full_text: fullText,
                    formatted_text: formattedLines.join('\n')
                };
            }
        }
    } catch (e) {
        // Continue to next method
    }
    
    // Method 2: Try direct YouTube innertube API
    try {
        const response = await httpsGet(`https://www.youtube.com/watch?v=${videoId}`);
        if (response.status === 200) {
            const html = response.data;
            
            // Find caption tracks
            const captionMatch = html.match(/"captionTracks":(\[.*?\])/);
            if (captionMatch) {
                let captionsData;
                try {
                    captionsData = JSON.parse(captionMatch[1]);
                } catch (e) {
                    // Try cleaning up the JSON
                    const cleaned = captionMatch[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
                    captionsData = JSON.parse(cleaned);
                }
                
                if (captionsData && captionsData.length > 0) {
                    // Find English or first available
                    let track = captionsData.find(t => t.languageCode?.startsWith('en')) || captionsData[0];
                    
                    if (track && track.baseUrl) {
                        const transcriptResp = await httpsGet(track.baseUrl);
                        if (transcriptResp.status === 200) {
                            const segments = [];
                            const textRegex = /<text start="([\d.]+)" dur="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
                            let match;
                            
                            while ((match = textRegex.exec(transcriptResp.data)) !== null) {
                                const start = parseFloat(match[1]);
                                let text = match[3]
                                    .replace(/&amp;/g, '&')
                                    .replace(/&lt;/g, '<')
                                    .replace(/&gt;/g, '>')
                                    .replace(/&quot;/g, '"')
                                    .replace(/&#39;/g, "'")
                                    .replace(/&nbsp;/g, ' ')
                                    .replace(/<[^>]*>/g, '')
                                    .trim();
                                
                                if (text) {
                                    segments.push({ text, start });
                                }
                            }
                            
                            if (segments.length > 0) {
                                const fullText = segments.map(s => s.text).join(' ');
                                const formattedLines = segments.map(s => {
                                    const minutes = Math.floor(s.start / 60);
                                    const seconds = Math.floor(s.start % 60);
                                    return `[${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}] ${s.text}`;
                                });
                                
                                return {
                                    success: true,
                                    video_id: videoId,
                                    language: track.languageCode || 'unknown',
                                    full_text: fullText,
                                    formatted_text: formattedLines.join('\n')
                                };
                            }
                        }
                    }
                }
            }
        }
    } catch (e) {
        // Continue
    }
    
    return {
        success: false,
        video_id: videoId,
        error: 'Could not extract transcript. The video may not have captions available.'
    };
}

exports.handler = async (event) => {
    // CORS headers
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Content-Type': 'application/json'
    };

    // Handle preflight
    if (event.httpMethod === 'OPTIONS') {
        return { statusCode: 200, headers, body: '' };
    }

    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers,
            body: JSON.stringify({ error: 'Method not allowed' })
        };
    }

    try {
        const { urls } = JSON.parse(event.body);
        
        if (!urls || !Array.isArray(urls) || urls.length === 0) {
            return {
                statusCode: 400,
                headers,
                body: JSON.stringify({ error: 'No URLs provided' })
            };
        }

        // Limit to 5 videos to prevent timeout (process in parallel)
        const limitedUrls = urls.slice(0, 5);
        
        // Process videos in parallel for speed
        const promises = limitedUrls.map(async (url) => {
            const videoId = extractVideoId(url);
            if (videoId) {
                const result = await getTranscript(videoId);
                result.url = url;
                return result;
            } else {
                return {
                    success: false,
                    url: url,
                    error: 'Invalid YouTube URL'
                };
            }
        });
        
        const results = await Promise.all(promises);

        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ results })
        };
    } catch (error) {
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Server error: ' + error.message })
        };
    }
};
