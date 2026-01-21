"""
Batch Transcript Extractor
Extract transcripts from a file containing YouTube URLs.
"""

import argparse
import sys
from transcript_extractor import extract_transcripts, save_results


def load_urls_from_file(filepath: str) -> list[str]:
    """Load YouTube URLs from a text file (one URL per line)."""
    urls = []
    with open(filepath, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            # Skip empty lines and comments
            if line and not line.startswith('#'):
                urls.append(line)
    return urls


def main():
    parser = argparse.ArgumentParser(
        description='Extract transcripts from multiple YouTube videos.'
    )
    parser.add_argument(
        'input',
        nargs='?',
        help='File containing YouTube URLs (one per line) or a single URL'
    )
    parser.add_argument(
        '-o', '--output',
        default='transcripts',
        help='Output directory for transcripts (default: transcripts)'
    )
    parser.add_argument(
        '-l', '--languages',
        nargs='+',
        default=['en'],
        help='Preferred languages in order (default: en)'
    )
    parser.add_argument(
        '--urls',
        nargs='+',
        help='YouTube URLs to process (alternative to input file)'
    )
    
    args = parser.parse_args()
    
    # Collect URLs
    urls = []
    
    if args.urls:
        urls.extend(args.urls)
    
    if args.input:
        # Check if it's a file or a URL
        if args.input.startswith('http') or len(args.input) == 11:
            urls.append(args.input)
        else:
            try:
                urls.extend(load_urls_from_file(args.input))
            except FileNotFoundError:
                print(f"Error: File '{args.input}' not found.")
                sys.exit(1)
    
    if not urls:
        parser.print_help()
        print("\nExample usage:")
        print("  python batch_extract.py urls.txt")
        print("  python batch_extract.py --urls https://youtu.be/VIDEO_ID")
        print("  python batch_extract.py urls.txt -o my_transcripts -l en es")
        sys.exit(1)
    
    print(f"Processing {len(urls)} video(s)...")
    print(f"Preferred languages: {', '.join(args.languages)}")
    print(f"Output directory: {args.output}\n")
    
    # Extract transcripts
    results = extract_transcripts(urls, args.languages)
    
    # Print summary
    successful = sum(1 for r in results if r.get('success'))
    failed = len(results) - successful
    
    print(f"\n{'='*50}")
    print(f"Completed: {successful} successful, {failed} failed")
    
    # Save results
    if successful > 0:
        save_results(results, args.output)
    
    # List failures
    if failed > 0:
        print("\nFailed videos:")
        for result in results:
            if not result.get('success'):
                print(f"  - {result.get('url', 'Unknown')}: {result['error']}")


if __name__ == '__main__':
    main()
