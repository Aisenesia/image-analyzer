// Main application entry point

class ImageAnalyzerApp {
    constructor() {
        this.renderer = null;
        this.imageProcessor = new ImageProcessor();
        this.currentPixelData = null;
        this.isInitialized = false;
        
        // UI elements
        this.canvas = null;
        this.imageInput = null;
        this.fillModeSelect = null;
        this.gridSizeSlider = null;
        this.pixelSizeSlider = null;
        this.loadingDiv = null;
        this.errorDiv = null;
        this.imageInfoDiv = null;
        
        // Settings
        this.currentFillMode = 'normalized';
        this.currentGridSize = 32;
        this.currentPixelSize = 1.0;
    }

    async initialize() {
        try {
            console.log('Initializing WebGPU Image Analyzer...');
            
            // Get UI elements
            this.setupUIElements();
            
            // Initialize renderer
            this.renderer = new Renderer();
            await this.renderer.initialize(this.canvas);
            
            // Set up event listeners
            this.setupEventListeners();
            
            // Initialize wireframe and axes
            this.updateVisualization();
            
            // Start render loop after initialization is complete
            console.log('Starting render loop...');
            // Use requestAnimationFrame to start the render loop properly
            requestAnimationFrame((time) => this.renderer.render(time));
            
            this.isInitialized = true;
            console.log('Application initialized successfully');
            
        } catch (error) {
            console.error('Failed to initialize application:', error);
            this.showError(`Failed to initialize WebGPU: ${error.message}`);
        }
    }

    setupUIElements() {
        this.canvas = document.getElementById('webgpuCanvas');
        this.imageInput = document.getElementById('imageInput');
        this.fillModeSelect = document.getElementById('fillMode');
        this.gridSizeSlider = document.getElementById('gridSize');
        this.pixelSizeSlider = document.getElementById('pixelSize');
        this.loadingDiv = document.getElementById('loading');
        this.errorDiv = document.getElementById('error');
        this.imageInfoDiv = document.getElementById('imageDetails');
        
        // Update slider value displays
        document.getElementById('gridSizeValue').textContent = this.gridSizeSlider.value;
        document.getElementById('pixelSizeValue').textContent = this.pixelSizeSlider.value;
        
        if (!this.canvas) {
            throw new Error('Canvas element not found');
        }
    }

    setupEventListeners() {
        // Image upload
        this.imageInput.addEventListener('change', (e) => this.handleImageUpload(e));
        
        // Fill mode change
        this.fillModeSelect.addEventListener('change', (e) => {
            this.currentFillMode = e.target.value;
            this.regenerateVisualization();
        });
        
        // Grid size change
        this.gridSizeSlider.addEventListener('input', (e) => {
            this.currentGridSize = parseInt(e.target.value);
            document.getElementById('gridSizeValue').textContent = this.currentGridSize;
            this.renderer.setGridSize(this.currentGridSize);
            this.updateVisualization();
            this.regenerateVisualization();
        });
        
        // Pixel size change
        this.pixelSizeSlider.addEventListener('input', (e) => {
            this.currentPixelSize = parseFloat(e.target.value);
            document.getElementById('pixelSizeValue').textContent = this.currentPixelSize;
            this.renderer.pixelSize = this.currentPixelSize;
        });
        
        // Control buttons
        document.getElementById('resetCamera').addEventListener('click', () => {
            this.renderer.resetCamera();
        });
        
        document.getElementById('toggleWireframe').addEventListener('click', (e) => {
            this.renderer.toggleWireframe();
            e.target.textContent = this.renderer.showWireframe ? 'Hide Wireframe' : 'Show Wireframe';
        });
        
        // Window resize
        window.addEventListener('resize', () => {
            if (this.renderer) {
                this.renderer.resize();
            }
        });
        
        // Drag and drop support
        this.setupDragAndDrop();
    }

    setupDragAndDrop() {
        const container = document.getElementById('canvasContainer');
        
        container.addEventListener('dragover', (e) => {
            e.preventDefault();
            container.style.backgroundColor = 'rgba(76, 175, 80, 0.2)';
        });
        
        container.addEventListener('dragleave', (e) => {
            e.preventDefault();
            container.style.backgroundColor = '';
        });
        
        container.addEventListener('drop', (e) => {
            e.preventDefault();
            container.style.backgroundColor = '';
            
            const files = e.dataTransfer.files;
            if (files.length > 0 && files[0].type.startsWith('image/')) {
                this.processImage(files[0]);
            }
        });
    }

    async handleImageUpload(event) {
        const file = event.target.files[0];
        if (file && file.type.startsWith('image/')) {
            await this.processImage(file);
        }
    }

    async processImage(file) {
        if (!this.isInitialized) return;
        
        try {
            this.showLoading(true);
            this.hideError();
            
            console.log('Processing image:', file.name);
            
            // Load and process image
            const img = await this.imageProcessor.loadImage(file);
            this.currentPixelData = this.imageProcessor.extractPixelData(img, 15000);
            
            console.log(`Extracted ${this.currentPixelData.totalPixels} pixels from ${this.currentPixelData.width}x${this.currentPixelData.height} image`);
            
            // Update image info
            this.updateImageInfo();
            
            // Generate and update visualization
            this.regenerateVisualization();
            
            this.showLoading(false);
            
        } catch (error) {
            console.error('Error processing image:', error);
            this.showError(`Error processing image: ${error.message}`);
            this.showLoading(false);
        }
    }

    regenerateVisualization() {
        if (!this.currentPixelData || !this.isInitialized) {
            console.warn('Cannot regenerate visualization:', { 
                hasPixelData: !!this.currentPixelData, 
                isInitialized: this.isInitialized 
            });
            return;
        }
        
        try {
            console.log('Regenerating visualization with:', {
                gridSize: this.currentGridSize,
                fillMode: this.currentFillMode,
                totalPixels: this.currentPixelData.totalPixels
            });
            
            // Generate vertex data based on current settings
            const vertexData = this.imageProcessor.generateVertexData(
                this.currentPixelData,
                this.currentGridSize,
                this.currentFillMode
            );
            
            console.log(`Generated ${vertexData.length / 7} vertices for visualization`);
            
            // Update renderer
            this.renderer.updatePixelData(vertexData);
            
            console.log('Pixel data updated in renderer');
            
        } catch (error) {
            console.error('Error generating visualization:', error);
            this.showError(`Error generating visualization: ${error.message}`);
        }
    }

    updateVisualization() {
        if (!this.isInitialized) return;
        
        // Update wireframe
        const wireframeData = this.imageProcessor.generateWireframeData(this.currentGridSize);
        console.log('Generated wireframe vertices:', wireframeData.length);
        this.renderer.updateWireframeData(wireframeData);
        
        // Update axes
        const axisData = this.imageProcessor.generateAxisData(this.currentGridSize);
        console.log('Generated axis vertices:', axisData.length);
        this.renderer.updateAxisData(axisData);
    }

    updateImageInfo() {
        if (!this.currentPixelData) {
            this.imageInfoDiv.textContent = 'No image loaded';
            return;
        }
        
        const stats = this.imageProcessor.getImageStats(this.currentPixelData);
        
        this.imageInfoDiv.innerHTML = `
            <strong>Dimensions:</strong> ${stats.dimensions}<br>
            <strong>Pixels analyzed:</strong> ${stats.totalPixels.toLocaleString()}<br>
            <strong>Average brightness:</strong> ${stats.avgBrightness}<br>
            <strong>Dominant RGB:</strong> (${stats.dominantColor.r}, ${stats.dominantColor.g}, ${stats.dominantColor.b})<br>
            <strong>Color distribution:</strong> R:${stats.colorDistribution.r}% G:${stats.colorDistribution.g}% B:${stats.colorDistribution.b}%
        `;
    }

    showLoading(show) {
        if (show) {
            this.loadingDiv.classList.remove('hidden');
        } else {
            this.loadingDiv.classList.add('hidden');
        }
    }

    showError(message) {
        this.errorDiv.textContent = message;
        this.errorDiv.classList.remove('hidden');
        setTimeout(() => this.hideError(), 5000);
    }

    hideError() {
        this.errorDiv.classList.add('hidden');
    }

    cleanup() {
        if (this.renderer) {
            this.renderer.cleanup();
        }
        if (this.imageProcessor) {
            this.imageProcessor.cleanup();
        }
    }
}

// Initialize application when page loads
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 DOM Content Loaded - Starting application...');
    
    // Check WebGPU support
    if (!navigator.gpu) {
        console.error('❌ WebGPU not supported');
        const errorDiv = document.getElementById('error');
        errorDiv.textContent = 'WebGPU is not supported in this browser. Please use Chrome 113+ or Edge 113+ with WebGPU enabled.';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    console.log('✅ WebGPU is supported');
    
    // Create and initialize app
    window.app = new ImageAnalyzerApp();
    
    try {
        console.log('📦 Initializing application...');
        await window.app.initialize();
        console.log('✅ Application initialized successfully!');
    } catch (error) {
        console.error('❌ Failed to start application:', error);
        const errorDiv = document.getElementById('error');
        errorDiv.textContent = 'Failed to initialize: ' + error.message;
        errorDiv.classList.remove('hidden');
    }
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (window.app) {
        window.app.cleanup();
    }
});