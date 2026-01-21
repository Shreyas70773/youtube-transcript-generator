"""
YouTube Transcript Generator - Web App
A simple web application to extract transcripts from YouTube videos.
"""

from flask import Flask, render_template, request, jsonify, send_file
from youtube_transcript_api import YouTubeTranscriptApi
import re
import io
import zipfile
from datetime import datetime

app = Flask(__name__)


def extract_video_id(url: str) -> str | None:
    """Extract video ID from various YouTube URL formats."""
    patterns = [
        r'(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([a-zA-Z0-9_-]{11})',
        r'^([a-zA-Z0-9_-]{11})$'
    ]
    for pattern in patterns:
        match = re.search(pattern, url.strip())
        if match:
            return match.group(1)
    return None


def get_transcript(video_id: str, languages: list[str] = None) -> dict:
    """Get transcript for a single video."""
    if languages is None:
        languages = ['en', 'en-GB', 'en-US']
    
    try:
        ytt_api = YouTubeTranscriptApi()
        transcript_data = ytt_api.fetch(video_id, languages=languages)
        
        # Combine all text segments
        full_text = ' '.join([snippet.text for snippet in transcript_data.snippets])
        
        # Format with timestamps
        formatted_lines = []
        for snippet in transcript_data.snippets:
            minutes = int(snippet.start // 60)
            seconds = int(snippet.start % 60)
            formatted_lines.append(f"[{minutes:02d}:{seconds:02d}] {snippet.text}")
        formatted_text = '\n'.join(formatted_lines)
        
        return {
            'success': True,
            'video_id': video_id,
            'language': transcript_data.language,
            'full_text': full_text,
            'formatted_text': formatted_text
        }
    except Exception as e:
        error_msg = str(e)
        # Simplify error message for users
        if 'Subtitles are disabled' in error_msg:
            error_msg = 'Subtitles are disabled for this video'
        elif 'No transcripts were found' in error_msg:
            error_msg = 'No English transcript available for this video'
        elif 'Video unavailable' in error_msg:
            error_msg = 'Video is unavailable or private'
        
        return {
            'success': False,
            'video_id': video_id,
            'error': error_msg
        }


@app.route('/')
def index():
    """Render the main page."""
    return render_template('index.html')


@app.route('/extract', methods=['POST'])
def extract_transcripts():
    """Extract transcripts from provided URLs."""
    data = request.get_json()
    urls = data.get('urls', [])
    
    if not urls:
        return jsonify({'error': 'No URLs provided'}), 400
    
    results = []
    for url in urls:
        video_id = extract_video_id(url)
        if video_id:
            result = get_transcript(video_id)
            result['url'] = url
            results.append(result)
        else:
            results.append({
                'success': False,
                'url': url,
                'error': 'Invalid YouTube URL'
            })
    
    return jsonify({'results': results})


@app.route('/download-zip', methods=['POST'])
def download_zip():
    """Generate and download a ZIP file with all transcripts."""
    data = request.get_json()
    urls = data.get('urls', [])
    
    if not urls:
        return jsonify({'error': 'No URLs provided'}), 400
    
    # Create ZIP in memory
    zip_buffer = io.BytesIO()
    
    with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
        for url in urls:
            video_id = extract_video_id(url)
            if video_id:
                result = get_transcript(video_id)
                if result['success']:
                    # Create content for the file
                    content = f"YouTube Video: https://youtube.com/watch?v={video_id}\n"
                    content += f"Language: {result['language']}\n"
                    content += "=" * 50 + "\n\n"
                    content += result['formatted_text']
                    
                    zip_file.writestr(f"{video_id}.txt", content)
    
    zip_buffer.seek(0)
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    
    return send_file(
        zip_buffer,
        mimetype='application/zip',
        as_attachment=True,
        download_name=f'transcripts_{timestamp}.zip'
    )


@app.route('/download-single/<video_id>')
def download_single(video_id):
    """Download a single transcript as a text file."""
    result = get_transcript(video_id)
    
    if not result['success']:
        return jsonify({'error': result['error']}), 400
    
    content = f"YouTube Video: https://youtube.com/watch?v={video_id}\n"
    content += f"Language: {result['language']}\n"
    content += "=" * 50 + "\n\n"
    content += result['formatted_text']
    
    buffer = io.BytesIO(content.encode('utf-8'))
    buffer.seek(0)
    
    return send_file(
        buffer,
        mimetype='text/plain',
        as_attachment=True,
        download_name=f'{video_id}_transcript.txt'
    )


if __name__ == '__main__':
    app.run(debug=True, port=5000)
