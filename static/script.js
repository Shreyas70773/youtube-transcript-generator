// DOM Elements
const urlsInput = document.getElementById('urls');
const viewBtn = document.getElementById('viewBtn');
const downloadBtn = document.getElementById('downloadBtn');
const loading = document.getElementById('loading');
const results = document.getElementById('results');
const resultCount = document.getElementById('resultCount');
const transcriptList = document.getElementById('transcriptList');

// Get URLs from textarea
function getUrls() {
    const text = urlsInput.value.trim();
    if (!text) return [];
    return text.split('\n')
        .map(url => url.trim())
        .filter(url => url.length > 0);
}

// Show loading state
function showLoading() {
    loading.classList.remove('hidden');
    results.classList.add('hidden');
    viewBtn.disabled = true;
    downloadBtn.disabled = true;
}

// Hide loading state
function hideLoading() {
    loading.classList.add('hidden');
    viewBtn.disabled = false;
    downloadBtn.disabled = false;
}

// Create transcript card HTML
function createTranscriptCard(result) {
    const card = document.createElement('div');
    card.className = `transcript-card ${result.success ? '' : 'error'}`;
    
    if (result.success) {
        card.innerHTML = `
            <div class="transcript-header" onclick="toggleCard(this)">
                <div class="video-info">
                    <span class="status-icon">✅</span>
                    <div>
                        <span class="video-id">${result.video_id}</span>
                        <span class="video-title"> - ${result.language || 'Unknown'}</span>
                    </div>
                </div>
                <div class="header-actions">
                    <button class="btn btn-secondary btn-small" onclick="event.stopPropagation(); downloadSingle('${result.video_id}')">
                        📥 Download
                    </button>
                    <span class="expand-icon">▼</span>
                </div>
            </div>
            <div class="transcript-content">
                <div class="transcript-text">${escapeHtml(result.formatted_text || result.full_text)}</div>
            </div>
        `;
    } else {
        card.innerHTML = `
            <div class="transcript-header">
                <div class="video-info">
                    <span class="status-icon">❌</span>
                    <div>
                        <span class="video-id">${result.video_id || 'Invalid URL'}</span>
                    </div>
                </div>
            </div>
            <div class="error-message">${escapeHtml(result.error)}</div>
        `;
    }
    
    return card;
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Toggle card expansion
function toggleCard(header) {
    const card = header.parentElement;
    card.classList.toggle('expanded');
}

// Download single transcript
function downloadSingle(videoId) {
    window.location.href = `/download-single/${videoId}`;
}

// View transcripts on screen
async function viewTranscripts() {
    const urls = getUrls();
    if (urls.length === 0) {
        alert('Please enter at least one YouTube URL');
        return;
    }

    showLoading();

    try {
        const response = await fetch('/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ urls })
        });

        const data = await response.json();
        
        if (data.error) {
            alert(data.error);
            hideLoading();
            return;
        }

        // Display results
        transcriptList.innerHTML = '';
        let successCount = 0;
        
        data.results.forEach(result => {
            if (result.success) successCount++;
            transcriptList.appendChild(createTranscriptCard(result));
        });

        resultCount.textContent = `${successCount} of ${data.results.length} successful`;
        results.classList.remove('hidden');
        
    } catch (error) {
        alert('An error occurred. Please try again.');
        console.error(error);
    }

    hideLoading();
}

// Download as ZIP
async function downloadZip() {
    const urls = getUrls();
    if (urls.length === 0) {
        alert('Please enter at least one YouTube URL');
        return;
    }

    showLoading();

    try {
        const response = await fetch('/download-zip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ urls })
        });

        if (!response.ok) {
            const data = await response.json();
            alert(data.error || 'An error occurred');
            hideLoading();
            return;
        }

        // Download the ZIP file
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transcripts_${new Date().toISOString().slice(0, 10)}.zip`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();

    } catch (error) {
        alert('An error occurred. Please try again.');
        console.error(error);
    }

    hideLoading();
}

// Event listeners
viewBtn.addEventListener('click', viewTranscripts);
downloadBtn.addEventListener('click', downloadZip);

// Allow Ctrl+Enter to submit
urlsInput.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
        viewTranscripts();
    }
});
