// Simple hash function for password verification
function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return hash.toString();
}

// Credentials check (hashed for basic obfuscation)
// Default: username = "admin", password = "transcript2026"
const VALID_HASH = "-1225036918"; // Hash of "admin:transcript2026"

function checkCredentials(username, password) {
    const combined = `${username}:${password}`;
    return simpleHash(combined) === VALID_HASH;
}

// Auth state
function isAuthenticated() {
    return sessionStorage.getItem('authenticated') === 'true';
}

function setAuthenticated(value) {
    if (value) {
        sessionStorage.setItem('authenticated', 'true');
    } else {
        sessionStorage.removeItem('authenticated');
    }
}

// DOM Elements
const loginScreen = document.getElementById('loginScreen');
const mainApp = document.getElementById('mainApp');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');

const urlsInput = document.getElementById('urls');
const viewBtn = document.getElementById('viewBtn');
const downloadBtn = document.getElementById('downloadBtn');
const loading = document.getElementById('loading');
const results = document.getElementById('results');
const resultCount = document.getElementById('resultCount');
const transcriptList = document.getElementById('transcriptList');

// Initialize
function init() {
    if (isAuthenticated()) {
        showMainApp();
    } else {
        showLoginScreen();
    }
}

function showLoginScreen() {
    loginScreen.classList.remove('hidden');
    mainApp.classList.add('hidden');
}

function showMainApp() {
    loginScreen.classList.add('hidden');
    mainApp.classList.remove('hidden');
}

// Login handler
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    if (checkCredentials(username, password)) {
        setAuthenticated(true);
        loginError.classList.add('hidden');
        showMainApp();
    } else {
        loginError.classList.remove('hidden');
    }
});

// Logout handler
logoutBtn.addEventListener('click', () => {
    setAuthenticated(false);
    showLoginScreen();
    document.getElementById('username').value = '';
    document.getElementById('password').value = '';
});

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
                    <button class="btn btn-secondary btn-small" onclick="event.stopPropagation(); downloadSingle('${result.video_id}', \`${escapeHtml(result.formatted_text || result.full_text).replace(/`/g, '\\`')}\`)">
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

// Store results for download
let currentResults = [];

// Download single transcript
function downloadSingle(videoId, text) {
    const content = `YouTube Video: https://youtube.com/watch?v=${videoId}\n${'='.repeat(50)}\n\n${text}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${videoId}_transcript.txt`;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    a.remove();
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
        const response = await fetch('/.netlify/functions/extract', {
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

        // Store results and display
        currentResults = data.results;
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

// Download as ZIP (using JSZip library)
async function downloadZip() {
    const urls = getUrls();
    if (urls.length === 0) {
        alert('Please enter at least one YouTube URL');
        return;
    }

    showLoading();

    try {
        // First get the transcripts
        const response = await fetch('/.netlify/functions/extract', {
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

        // Load JSZip dynamically
        if (typeof JSZip === 'undefined') {
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
            document.head.appendChild(script);
            await new Promise(resolve => script.onload = resolve);
        }

        // Create ZIP
        const zip = new JSZip();
        let hasFiles = false;

        data.results.forEach(result => {
            if (result.success) {
                const content = `YouTube Video: https://youtube.com/watch?v=${result.video_id}\nLanguage: ${result.language}\n${'='.repeat(50)}\n\n${result.formatted_text || result.full_text}`;
                zip.file(`${result.video_id}.txt`, content);
                hasFiles = true;
            }
        });

        if (!hasFiles) {
            alert('No transcripts were successfully extracted.');
            hideLoading();
            return;
        }

        // Generate and download
        const blob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transcripts_${new Date().toISOString().slice(0, 10)}.zip`;
        document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(url);
        a.remove();

        // Also show results
        currentResults = data.results;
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

// Event listeners
viewBtn.addEventListener('click', viewTranscripts);
downloadBtn.addEventListener('click', downloadZip);

// Allow Ctrl+Enter to submit
urlsInput.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
        viewTranscripts();
    }
});

// Initialize on load
init();
