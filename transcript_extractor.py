"""
YouTube Transcript Extractor
Extracts transcripts from multiple YouTube videos.
"""

import re
import json
import os
from datetime import datetime
from youtube_transcript_api import YouTubeTranscriptApi


def extract_video_id(url: str) -> str | None:
    """
    Extract the video ID from various YouTube URL formats.
    
    Supports:
    - https://www.youtube.com/watch?v=VIDEO_ID
    - https://youtu.be/VIDEO_ID
    - https://www.youtube.com/embed/VIDEO_ID
    - https://www.youtube.com/v/VIDEO_ID
    """
    patterns = [
        r'(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([a-zA-Z0-9_-]{11})',
        r'^([a-zA-Z0-9_-]{11})$'  # Just the video ID
    ]
    
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    return None


def get_transcript(video_id: str, languages: list[str] = None) -> dict:
    """
    Get the transcript for a single video.
    
    Args:
        video_id: The YouTube video ID
        languages: List of language codes to try (e.g., ['en', 'es'])
    
    Returns:
        Dictionary with transcript data or error information
    """
    if languages is None:
        languages = ['en']
    
    try:
        # Use the new API - fetch transcript directly
        ytt_api = YouTubeTranscriptApi()
        transcript_data = ytt_api.fetch(video_id, languages=languages)
        
        # Convert to list of dicts with text, start, duration
        segments = []
        for snippet in transcript_data.snippets:
            segments.append({
                'text': snippet.text,
                'start': snippet.start,
                'duration': snippet.duration
            })
        
        # Combine all text segments
        full_text = ' '.join([segment['text'] for segment in segments])
        
        return {
            'success': True,
            'video_id': video_id,
            'language': transcript_data.language,
            'language_code': transcript_data.language_code,
            'is_generated': transcript_data.is_generated,
            'segments': segments,
            'full_text': full_text
        }
        
    except Exception as e:
        return {
            'success': False,
            'video_id': video_id,
            'error': str(e)
        }


def extract_transcripts(urls: list[str], languages: list[str] = None) -> list[dict]:
    """
    Extract transcripts from multiple YouTube URLs.
    
    Args:
        urls: List of YouTube URLs or video IDs
        languages: List of preferred language codes
    
    Returns:
        List of transcript results
    """
    results = []
    
    for url in urls:
        video_id = extract_video_id(url.strip())
        
        if video_id is None:
            results.append({
                'success': False,
                'url': url,
                'error': 'Could not extract video ID from URL'
            })
            continue
        
        print(f"Extracting transcript for: {video_id}...")
        result = get_transcript(video_id, languages)
        result['url'] = url
        results.append(result)
    
    return results


def save_results(results: list[dict], output_dir: str = 'transcripts') -> None:
    """
    Save transcript results to files.
    
    Args:
        results: List of transcript results
        output_dir: Directory to save transcripts
    """
    os.makedirs(output_dir, exist_ok=True)
    
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    
    # Save full results as JSON
    json_path = os.path.join(output_dir, f'transcripts_{timestamp}.json')
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    print(f"\nFull results saved to: {json_path}")
    
    # Save individual transcripts as text files
    for result in results:
        if result.get('success'):
            video_id = result['video_id']
            txt_path = os.path.join(output_dir, f'{video_id}.txt')
            with open(txt_path, 'w', encoding='utf-8') as f:
                f.write(f"Video ID: {video_id}\n")
                f.write(f"Language: {result['language']} ({result['language_code']})\n")
                f.write(f"Auto-generated: {result['is_generated']}\n")
                f.write("-" * 50 + "\n\n")
                f.write(result['full_text'])
            print(f"Transcript saved to: {txt_path}")


def format_transcript_with_timestamps(segments: list[dict]) -> str:
    """
    Format transcript with timestamps.
    
    Args:
        segments: List of transcript segments
    
    Returns:
        Formatted transcript string
    """
    lines = []
    for segment in segments:
        start = segment['start']
        minutes = int(start // 60)
        seconds = int(start % 60)
        timestamp = f"[{minutes:02d}:{seconds:02d}]"
        lines.append(f"{timestamp} {segment['text']}")
    return '\n'.join(lines)


def main():
    """Main function to run the transcript extractor."""
    print("=" * 60)
    print("YouTube Transcript Extractor")
    print("=" * 60)
    
    # Example usage - you can modify this list with your URLs
    youtube_urls = [
        # Add your YouTube URLs here, one per line
        # "https://www.youtube.com/watch?v=VIDEO_ID",
        # "https://youtu.be/VIDEO_ID",
    ]
    
    if not youtube_urls:
        print("\nNo URLs provided. Enter YouTube URLs (one per line).")
        print("Press Enter twice when done:\n")
        
        while True:
            url = input()
            if url.strip() == '':
                break
            youtube_urls.append(url.strip())
    
    if not youtube_urls:
        print("No URLs provided. Exiting.")
        return
    
    print(f"\nProcessing {len(youtube_urls)} video(s)...\n")
    
    # Extract transcripts
    results = extract_transcripts(youtube_urls, languages=['en', 'es', 'fr', 'de'])
    
    # Print summary
    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)
    
    successful = sum(1 for r in results if r.get('success'))
    failed = len(results) - successful
    
    print(f"Total videos: {len(results)}")
    print(f"Successful: {successful}")
    print(f"Failed: {failed}")
    
    # Print details
    for result in results:
        print("\n" + "-" * 40)
        if result.get('success'):
            print(f"✓ Video: {result['video_id']}")
            print(f"  Language: {result['language']}")
            print(f"  Length: {len(result['full_text'])} characters")
        else:
            print(f"✗ URL: {result.get('url', 'Unknown')}")
            print(f"  Error: {result['error']}")
    
    # Save results
    if successful > 0:
        print("\n")
        save_results(results)


if __name__ == '__main__':
    main()
