// Image processing and pixel data extraction

class ImageProcessor {
    constructor() {
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.currentImageData = null;
        this.originalImage = null;
    }

    async loadImage(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                this.originalImage = img;
                resolve(img);
            };
            img.onerror = reject;
            img.src = URL.createObjectURL(file);
        });
    }

    extractPixelData(img, maxPixels = 10000) {
        // Set canvas size to image size
        this.canvas.width = img.width;
        this.canvas.height = img.height;
        
        // Draw image to canvas
        this.ctx.drawImage(img, 0, 0);
        
        // Get image data
        const imageData = this.ctx.getImageData(0, 0, img.width, img.height);
        this.currentImageData = imageData;
        
        const pixels = [];
        const data = imageData.data;
        const totalPixels = img.width * img.height;
        
        // Calculate sampling rate to limit total pixels
        let sampleRate = 1;
        if (totalPixels > maxPixels) {
            sampleRate = Math.ceil(totalPixels / maxPixels);
        }
        
        // Extract pixel data with sampling
        for (let i = 0; i < data.length; i += 4 * sampleRate) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];
            
            // Skip transparent pixels
            if (a < 128) continue;
            
            // Calculate original pixel position
            const pixelIndex = i / 4;
            const x = pixelIndex % img.width;
            const y = Math.floor(pixelIndex / img.width);
            
            pixels.push({
                r, g, b, a,
                originalX: x,
                originalY: y,
                brightness: (r + g + b) / 3
            });
        }
        
        return {
            pixels,
            width: img.width,
            height: img.height,
            totalPixels: pixels.length,
            samplingRate: sampleRate
        };
    }

    // Convert pixels to 3D vertex data
    generateVertexData(pixelData, gridSize = 32, fillMode = 'normalized') {
        const vertices = [];
        const { pixels } = pixelData;
        
        console.log(`generateVertexData: ${pixels.length} input pixels, gridSize=${gridSize}, fillMode=${fillMode}`);
        
        // Track voxel occupancy for normalized mode
        const voxelData = new Map();
        
        // First pass: collect all pixels that map to the same voxel
        pixels.forEach(pixel => {
            const gridPos = MathUtils.normalizeRGB(pixel.r, pixel.g, pixel.b, gridSize);
            const voxelKey = `${Math.floor(gridPos.x)},${Math.floor(gridPos.y)},${Math.floor(gridPos.z)}`;
            
            if (!voxelData.has(voxelKey)) {
                voxelData.set(voxelKey, []);
            }
            voxelData.get(voxelKey).push(pixel);
        });
        
        console.log(`Mapped to ${voxelData.size} unique voxels`);
        
        // Second pass: create vertex data based on fill mode
        for (const [voxelKey, voxelPixels] of voxelData) {
            const [x, y, z] = voxelKey.split(',').map(Number);
            
            let intensity, color;
            
            if (fillMode === 'normalized') {
                // Use the count of pixels in this voxel, normalized by max count
                const maxCount = Math.max(...Array.from(voxelData.values()).map(v => v.length));
                intensity = Math.max(0.3, voxelPixels.length / maxCount); // Ensure minimum visibility
                
                // Average color of all pixels in this voxel
                const avgR = voxelPixels.reduce((sum, p) => sum + p.r, 0) / voxelPixels.length / 255;
                const avgG = voxelPixels.reduce((sum, p) => sum + p.g, 0) / voxelPixels.length / 255;
                const avgB = voxelPixels.reduce((sum, p) => sum + p.b, 0) / voxelPixels.length / 255;
                color = [avgR, avgG, avgB];
                
            } else if (fillMode === 'gaussian') {
                // Use Gaussian-like distribution based on distance from RGB axes
                const centerR = voxelPixels.reduce((sum, p) => sum + p.r, 0) / voxelPixels.length;
                const centerG = voxelPixels.reduce((sum, p) => sum + p.g, 0) / voxelPixels.length;
                const centerB = voxelPixels.reduce((sum, p) => sum + p.b, 0) / voxelPixels.length;
                
                // Calculate intensity based on color saturation
                const maxColor = Math.max(centerR, centerG, centerB);
                const colorSaturation = maxColor / 255;
                intensity = MathUtils.gaussian(1 - colorSaturation, 0.5);
                
                color = [centerR / 255, centerG / 255, centerB / 255];
            }
            
            // Create multiple points for higher intensity (more "filling")
            const pointCount = Math.max(1, Math.floor(intensity * 10));
            
            for (let i = 0; i < pointCount; i++) {
                // Add slight randomization for visual variety
                const offsetX = (Math.random() - 0.5) * 0.8;
                const offsetY = (Math.random() - 0.5) * 0.8;
                const offsetZ = (Math.random() - 0.5) * 0.8;
                
                vertices.push(
                    // Position
                    x + 0.5 + offsetX, y + 0.5 + offsetY, z + 0.5 + offsetZ,
                    // Color
                    color[0], color[1], color[2],
                    // Intensity
                    intensity * (0.5 + Math.random() * 0.5) // Add some variation
                );
            }
        }
        
        console.log(`Generated ${vertices.length / 7} vertices (${vertices.length} floats)`);
        
        return new Float32Array(vertices);
    }

    // Generate wireframe for the grid
    generateWireframeData(gridSize = 32) {
        const vertices = [];
        const step = Math.max(1, Math.floor(gridSize / 8)); // Reduce density for larger grids
        
        // Grid lines along X axis (red) - only major lines
        for (let y = 0; y <= gridSize; y += step) {
            for (let z = 0; z <= gridSize; z += step) {
                vertices.push(0, y, z, gridSize, y, z);
            }
        }
        
        // Grid lines along Y axis (green) - only major lines
        for (let x = 0; x <= gridSize; x += step) {
            for (let z = 0; z <= gridSize; z += step) {
                vertices.push(x, 0, z, x, gridSize, z);
            }
        }
        
        // Grid lines along Z axis (blue) - only major lines
        for (let x = 0; x <= gridSize; x += step) {
            for (let y = 0; y <= gridSize; y += step) {
                vertices.push(x, y, 0, x, y, gridSize);
            }
        }
        
        // Add cube outline for better reference
        const s = gridSize;
        // Bottom face
        vertices.push(0,0,0, s,0,0, s,0,0, s,0,s, s,0,s, 0,0,s, 0,0,s, 0,0,0);
        // Top face  
        vertices.push(0,s,0, s,s,0, s,s,0, s,s,s, s,s,s, 0,s,s, 0,s,s, 0,s,0);
        // Vertical edges
        vertices.push(0,0,0, 0,s,0, s,0,0, s,s,0, s,0,s, s,s,s, 0,0,s, 0,s,s);
        
        return new Float32Array(vertices);
    }

    // Create axis indicators
    generateAxisData(gridSize = 32) {
        const vertices = [];
        const size = gridSize * 1.2;
        
        // X axis (Red) - thicker line with multiple segments
        for (let i = 0; i <= size; i += 2) {
            vertices.push(i, 0, 0, Math.min(i + 2, size), 0, 0);
            vertices.push(i, 0.5, 0, Math.min(i + 2, size), 0.5, 0);
            vertices.push(i, 0, 0.5, Math.min(i + 2, size), 0, 0.5);
        }
        
        // Y axis (Green) - thicker line with multiple segments  
        for (let i = 0; i <= size; i += 2) {
            vertices.push(0, i, 0, 0, Math.min(i + 2, size), 0);
            vertices.push(0.5, i, 0, 0.5, Math.min(i + 2, size), 0);
            vertices.push(0, i, 0.5, 0, Math.min(i + 2, size), 0.5);
        }
        
        // Z axis (Blue) - thicker line with multiple segments
        for (let i = 0; i <= size; i += 2) {
            vertices.push(0, 0, i, 0, 0, Math.min(i + 2, size));
            vertices.push(0.5, 0, i, 0.5, 0, Math.min(i + 2, size));
            vertices.push(0, 0.5, i, 0, 0.5, Math.min(i + 2, size));
        }
        
        return new Float32Array(vertices);
    }

    // Get image statistics
    getImageStats(pixelData) {
        const { pixels, width, height } = pixelData;
        
        const stats = {
            dimensions: `${width} × ${height}`,
            totalPixels: pixels.length,
            avgBrightness: 0,
            dominantColor: { r: 0, g: 0, b: 0 },
            colorDistribution: { r: 0, g: 0, b: 0 }
        };
        
        if (pixels.length === 0) return stats;
        
        let totalR = 0, totalG = 0, totalB = 0, totalBrightness = 0;
        
        pixels.forEach(pixel => {
            totalR += pixel.r;
            totalG += pixel.g;
            totalB += pixel.b;
            totalBrightness += pixel.brightness;
        });
        
        stats.avgBrightness = Math.round(totalBrightness / pixels.length);
        stats.dominantColor = {
            r: Math.round(totalR / pixels.length),
            g: Math.round(totalG / pixels.length),
            b: Math.round(totalB / pixels.length)
        };
        
        // Calculate color distribution (how much each channel contributes)
        const total = totalR + totalG + totalB;
        stats.colorDistribution = {
            r: Math.round((totalR / total) * 100),
            g: Math.round((totalG / total) * 100),
            b: Math.round((totalB / total) * 100)
        };
        
        return stats;
    }

    cleanup() {
        if (this.originalImage) {
            URL.revokeObjectURL(this.originalImage.src);
        }
    }
}

// Export for use in other modules
window.ImageProcessor = ImageProcessor;