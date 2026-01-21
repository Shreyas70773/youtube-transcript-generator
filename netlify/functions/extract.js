const axios = require('axios');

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

// Fetch transcript directly from YouTube with timeout
async function getTranscript(videoId) {
    try {
        // Get the video page to find caption tracks
        const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const response = await axios.get(videoUrl, {
            timeout: 5000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9'
            }
        });
        
        const html = response.data;
        
        // Extract captions data from the page
        let captionsData = null;
        const patterns = [
            /"captionTracks":(\[.*?\]),\s*"audioTracks"/,
            /"captionTracks":(\[.*?\]),\s*"translationLanguages"/,
            /"captionTracks":(\[.*?\])\s*,\s*"/
        ];
        
        for (const pattern of patterns) {
            const match = html.match(pattern);
            if (match) {
                try {
                    captionsData = JSON.parse(match[1]);
                    break;
                } catch (e) {
                    continue;
                }
            }
        }
        
        if (!captionsData || captionsData.length === 0) {
            return {
                success: false,
                video_id: videoId,
                error: 'No captions available for this video'
            };
        }
        
        // Find English captions or use first available
        let captionTrack = captionsData.find(t => 
            t.languageCode === 'en' || 
            t.languageCode === 'en-US' || 
            t.languageCode === 'en-GB' ||
            t.languageCode?.startsWith('en')
        );
        if (!captionTrack) {
            captionTrack = captionsData[0];
        }
        
        // Fetch the transcript XML
        const transcriptUrl = captionTrack.baseUrl;
        const transcriptResponse = await axios.get(transcriptUrl, { timeout: 5000 });
        const transcriptXml = transcriptResponse.data;
        
        // Parse XML transcript
        const segments = [];
        const textRegex = /<text start="([\d.]+)" dur="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
        let match;
        
        while ((match = textRegex.exec(transcriptXml)) !== null) {
            const start = parseFloat(match[1]);
            const duration = parseFloat(match[2]);
            let text = match[3]
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'")
                .replace(/&nbsp;/g, ' ')
                .replace(/\\n/g, ' ')
                .replace(/<[^>]*>/g, '')
                .trim();
            
            if (text) {
                segments.push({ text, start, duration });
            }
        }
        
        if (segments.length === 0) {
            return {
                success: false,
                video_id: videoId,
                error: 'Failed to extract transcript text'
            };
        }
        
        const fullText = segments.map(s => s.text).join(' ');
        
        const formattedLines = segments.map(s => {
            const minutes = Math.floor(s.start / 60);
            const seconds = Math.floor(s.start % 60);
            return `[${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}] ${s.text}`;
        });
        
        return {
            success: true,
            video_id: videoId,
            language: captionTrack.languageCode || 'unknown',
            full_text: fullText,
            formatted_text: formattedLines.join('\n')
        };
        
    } catch (error) {
        let errMsg = error.message || 'Unknown error';
        if (error.code === 'ECONNABORTED' || errMsg.includes('timeout')) {
            errMsg = 'Request timed out - try again';
        }
        return {
            success: false,
            video_id: videoId,
            error: errMsg
        };
    }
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
