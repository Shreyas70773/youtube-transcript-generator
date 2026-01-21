# YouTube Transcript Generator

A web application to extract transcripts from multiple YouTube videos.

![Python](https://img.shields.io/badge/Python-3.10+-blue.svg)
![Flask](https://img.shields.io/badge/Flask-3.0+-green.svg)

## Features

- ✅ **Paste multiple YouTube URLs** - Process many videos at once
- ✅ **View transcripts on screen** - Expandable cards with full transcript text
- ✅ **Download as ZIP** - Get all transcripts as a ZIP file with individual text files
- ✅ **Download individual files** - Download any single transcript as a text file
- ✅ **Dark mode UI** - Easy on the eyes
- ✅ **Timestamps included** - Each line includes the timestamp

## Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/Shreyas70773/youtube-transcript-generator.git
cd youtube-transcript-generator
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Run the app

```bash
python app.py
```

### 4. Open in browser

Go to [http://localhost:5000](http://localhost:5000)

## Usage

1. **Paste YouTube URLs** into the text area (one per line)
2. Choose your option:
   - **View Transcripts** - See all transcripts on screen with expandable cards
   - **Download as ZIP** - Get a ZIP file containing all transcripts as text files

## Supported URL Formats

- `https://www.youtube.com/watch?v=VIDEO_ID`
- `https://youtu.be/VIDEO_ID`
- `https://www.youtube.com/embed/VIDEO_ID`

## Command Line Usage (Alternative)

You can also use the command-line tools:

```bash
# Interactive mode
python transcript_extractor.py

# Batch mode from file
python batch_extract.py urls.txt

# Direct URLs
python batch_extract.py --urls https://youtu.be/VIDEO_ID1 https://youtu.be/VIDEO_ID2
```

## Project Structure

```
youtube-transcript-generator/
├── app.py                 # Flask web app
├── transcript_extractor.py # Core extraction module
├── batch_extract.py       # CLI batch tool
├── requirements.txt       # Python dependencies
├── templates/
│   └── index.html        # Web interface
├── static/
│   ├── style.css         # Styles
│   └── script.js         # Frontend JavaScript
└── README.md
```

## Limitations

- Only works with videos that have captions/subtitles enabled
- Some videos have subtitles disabled by the uploader
- Auto-generated captions may have accuracy issues

## License

MIT LicenseMIT License
- `https://youtu.be/VIDEO_ID`
- `https://www.youtube.com/embed/VIDEO_ID`
- `https://www.youtube.com/v/VIDEO_ID`
- Just the video ID: `VIDEO_ID`

## Features

- Extracts transcripts from multiple videos at once
- Supports multiple languages with fallback
- Handles auto-generated captions
- Saves both JSON (with timestamps) and plain text formats
- Graceful error handling for unavailable videos
