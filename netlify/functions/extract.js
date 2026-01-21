const { YoutubeTranscript } = require('youtube-transcript');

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

// Get transcript for a video
async function getTranscript(videoId) {
    try {
        const transcript = await YoutubeTranscript.fetchTranscript(videoId);
        
        // Format transcript
        const segments = transcript.map(item => ({
            text: item.text,
            start: item.offset / 1000,
            duration: item.duration / 1000
        }));
        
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
    } catch (error) {
        let errorMsg = error.message || 'Unknown error';
        if (errorMsg.includes('disabled')) {
            errorMsg = 'Subtitles are disabled for this video';
        } else if (errorMsg.includes('unavailable')) {
            errorMsg = 'Video is unavailable or private';
        }
        
        return {
            success: false,
            video_id: videoId,
            error: errorMsg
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

        // Limit to prevent abuse
        const limitedUrls = urls.slice(0, 20);
        
        const results = [];
        for (const url of limitedUrls) {
            const videoId = extractVideoId(url);
            if (videoId) {
                const result = await getTranscript(videoId);
                result.url = url;
                results.push(result);
            } else {
                results.push({
                    success: false,
                    url: url,
                    error: 'Invalid YouTube URL'
                });
            }
        }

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
