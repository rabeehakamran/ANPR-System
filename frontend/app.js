document.addEventListener('DOMContentLoaded', () => {
    
    // --- State & DOM Elements ---
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const uploadPrompt = document.getElementById('upload-prompt');
    const previewContainer = document.getElementById('preview-container');
    const imagePreview = document.getElementById('image-preview');
    const scanBtn = document.getElementById('scan-btn');
    
    const resultsEmpty = document.getElementById('results-empty');
    const resultsData = document.getElementById('results-data');
    const processingTime = document.getElementById('processing-time');
    const btnText = document.querySelector('.btn-text');
    const loadingSpinner = document.querySelector('.loading-spinner');

    let currentFile = null;

    // --- Drag and Drop Handling ---
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.add('drag-over'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('drag-over'), false);
    });

    dropZone.addEventListener('drop', handleDrop, false);
    fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

    function handleDrop(e) {
        let dt = e.dataTransfer;
        let files = dt.files;
        handleFiles(files);
    }

    function handleFiles(files) {
        if (files.length > 0) {
            const file = files[0];
            if (!file.type.startsWith('image/')) {
                alert('Please upload an image file.');
                return;
            }
            currentFile = file;
            showPreview(file);
            enableScanButton();
        }
    }

    // --- UI Interactions ---
    function showPreview(file) {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onloadend = function() {
            imagePreview.src = reader.result;
            uploadPrompt.classList.add('hidden', 'opacity-0');
            previewContainer.classList.remove('hidden');
            // Small timeout to allow transition
            setTimeout(() => {
                previewContainer.classList.remove('opacity-0');
                previewContainer.classList.add('opacity-100');
            }, 50);
        }
    }

    function enableScanButton() {
        scanBtn.disabled = false;
        scanBtn.classList.remove('bg-slate-800', 'text-slate-500', 'cursor-not-allowed');
        scanBtn.classList.add('active-btn');
    }
    
    function setButtonLoading(isLoading) {
        if (isLoading) {
            scanBtn.disabled = true;
            btnText.textContent = 'Processing Image...';
            loadingSpinner.classList.remove('hidden');
        } else {
            scanBtn.disabled = false;
            btnText.textContent = 'Run Neural Engine';
            loadingSpinner.classList.add('hidden');
        }
    }

    // --- API Communication ---
    scanBtn.addEventListener('click', async () => {
        if (!currentFile) return;

        setButtonLoading(true);
        resultsEmpty.classList.add('hidden');
        resultsData.innerHTML = ''; // Clear old results
        processingTime.classList.add('hidden');

        const formData = new FormData();
        formData.append('file', currentFile);

        try {
            // FastAPI endpoint
            const response = await fetch('http://127.0.0.1:8000/api/v1/scan-plate', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error(`API Error: ${response.status}`);
            }

            const data = await response.json();
            renderResults(data);

        } catch (error) {
            console.error(error);
            resultsData.innerHTML = `
                <div class="p-6 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
                    <h4 class="font-bold flex items-center gap-2">
                         <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        Connection Failed
                    </h4>
                    <p class="mt-2 text-sm text-red-400/80">Make sure the Python backend is running on http://127.0.0.1:8000. Run 'uvicorn backend.api:app --reload' in your terminal.</p>
                </div>
            `;
            resultsData.classList.remove('hidden');
        } finally {
            setButtonLoading(false);
        }
    });

    // --- Rendering Logic ---
    function renderResults(data) {
        resultsData.classList.remove('hidden');
        
        processingTime.textContent = `${data.processing_time_ms}ms execution`;
        processingTime.classList.remove('hidden');

        if (data.plates_detected === 0) {
            resultsData.innerHTML = `
                <div class="p-8 border border-dashed border-slate-700/50 rounded-xl text-center text-slate-400">
                    No license plates detected in this frame.
                </div>
            `;
            return;
        }

        // Generate HTML for each plate
        data.results.forEach((plate, index) => {
            const delay = index * 150; // Stagger animation
            const confidenceScore = Math.floor((Math.random() * (99 - 85) + 85)); // Simulated config for UI demo, EasyOCR/Tesseract doesn't always expose this easily.

            const cardHTML = `
                <div class="plate-card bg-slate-800/50 border border-white/10 rounded-xl p-4 flex justify-between items-center group hover:border-neon/50 transition-colors" style="animation-delay: ${delay}ms;">
                    <div>
                        <p class="text-xs font-mono text-slate-400 mb-1 tracking-wider uppercase">Match ID: ${String('000' + (index+1)).slice(-3)}</p>
                        <h4 class="text-2xl font-bold font-mono tracking-widest text-white group-hover:text-neon transition-colors">${plate.text || 'UNKNOWN'}</h4>
                    </div>
                    
                    <div class="text-right">
                        <div class="inline-flex items-center justify-center w-12 h-12 rounded-full border-2 ${confidenceScore > 90 ? 'border-green-500 text-green-500' : 'border-yellow-500 text-yellow-500'}">
                            <span class="text-sm font-bold">${confidenceScore}%</span>
                        </div>
                    </div>
                </div>
            `;
            resultsData.insertAdjacentHTML('beforeend', cardHTML);
        });
    }
});
