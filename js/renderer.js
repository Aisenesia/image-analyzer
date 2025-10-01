// WebGPU renderer for 3D pixel visualization

class Renderer {
    constructor() {
        this.webgpu = new WebGPUUtils();
        this.canvas = null;
        this.camera = new Camera();

        // Render pipeline states
        this.pixelPipeline = null;
        this.wireframePipeline = null;
        this.axisPipeline = null;

        // Buffers
        this.pixelVertexBuffer = null;
        this.wireframeVertexBuffer = null;
        this.axisVertexBuffer = null;
        this.uniformBuffer = null;

        // Bind groups
        this.bindGroup = null;

        // Render states
        this.showWireframe = true; // Enable by default to see the grid
        this.showAxes = true; // Enable by default for debugging
        this.pixelSize = 1.0;
        this.gridSize = 32;

        // Current data
        this.pixelCount = 0;
        this.depthTexture = null;

        // Animation
        this.startTime = Date.now();
        this.lastFrameTime = 0;

        // Uniform data structure (must match shader)
        // mvpMatrix (16) + viewMatrix (16) + projectionMatrix (16) + cameraPosition (4 with padding) = 52 floats
        // Align to 256-byte boundary for WebGPU (64 floats minimum)
        this.uniformData = new Float32Array(64);
    }

    async initialize(canvas) {
        this.canvas = canvas;

        console.log('=== RENDERER INITIALIZATION ===');
        console.log('Canvas element:', canvas);
        console.log('Canvas dimensions:', canvas.width, 'x', canvas.height);
        console.log('Canvas parent:', canvas.parentElement);

        // Initialize WebGPU
        await this.webgpu.initialize(canvas);
        
        console.log('WebGPU initialized');
        console.log('Device:', this.webgpu.device);
        console.log('Context:', this.webgpu.context);
        console.log('Format:', this.webgpu.format);


        // Set up camera controls
        this.camera.setupControls(canvas);

        // Create uniform buffer
        this.uniformBuffer = this.webgpu.createUniformBuffer(this.uniformData.byteLength);

        // Create render pipelines
        await this.createPipelines();

        // Create depth texture
        this.createDepthTexture();

        // Resize canvas to fit container
        this.resize();

        console.log('=== POST-INITIALIZATION ===');
        console.log('Final canvas size:', this.canvas.width, 'x', this.canvas.height);
        console.log('Wireframe buffer created:', !!this.wireframeVertexBuffer);
        console.log('Axis buffer created:', !!this.axisVertexBuffer);
        console.log('Uniform buffer created:', !!this.uniformBuffer);
        
        // Create initial visualization data
        this.createInitialVisualization();
        
        console.log('After createInitialVisualization:');
        console.log('Wireframe buffer:', !!this.wireframeVertexBuffer);
        console.log('Axis buffer:', !!this.axisVertexBuffer);
        console.log('=== END INITIALIZATION ===');

        return true;
    }

    async createPipelines() {
        // Create shaders
        const vertexShader = this.webgpu.createShaderModule(window.SHADERS.VERTEX_SHADER);
        const fragmentShader = this.webgpu.createShaderModule(window.SHADERS.FRAGMENT_SHADER);
        const wireframeVertexShader = this.webgpu.createShaderModule(window.SHADERS.WIREFRAME_VERTEX_SHADER);
        const wireframeFragmentShader = this.webgpu.createShaderModule(window.SHADERS.WIREFRAME_FRAGMENT_SHADER);

        // Create bind group layout
        const bindGroupLayout = this.webgpu.createBindGroupLayout([
            {
                binding: 0,
                visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
                buffer: { type: 'uniform' }
            }
        ]);

        // Create bind group
        this.bindGroup = this.webgpu.createBindGroup(bindGroupLayout, [
            {
                binding: 0,
                resource: { buffer: this.uniformBuffer }
            }
        ]);

        // Pixel pipeline (for rendering pixel points)
        this.pixelPipeline = this.webgpu.createRenderPipeline({
            layout: this.webgpu.device.createPipelineLayout({
                bindGroupLayouts: [bindGroupLayout]
            }),
            vertex: {
                module: vertexShader,
                entryPoint: 'main',
                buffers: [{
                    arrayStride: 7 * 4, // 3 position + 3 color + 1 intensity
                    attributes: [
                        { format: 'float32x3', offset: 0, shaderLocation: 0 }, // position
                        { format: 'float32x3', offset: 12, shaderLocation: 1 }, // color
                        { format: 'float32', offset: 24, shaderLocation: 2 } // intensity
                    ]
                }]
            },
            fragment: {
                module: fragmentShader,
                entryPoint: 'main',
                targets: [{
                    format: this.webgpu.format,
                    blend: {
                        color: {
                            srcFactor: 'src-alpha',
                            dstFactor: 'one-minus-src-alpha'
                        },
                        alpha: {
                            srcFactor: 'one',
                            dstFactor: 'one-minus-src-alpha'
                        }
                    }
                }]
            },
            primitive: {
                topology: 'point-list'
            }
            // Temporarily disable depth testing
            // depthStencil: {
            //     format: 'depth24plus',
            //     depthWriteEnabled: true,
            //     depthCompare: 'less'
            // }
        });

        // Wireframe pipeline (for grid lines)
        this.wireframePipeline = this.webgpu.createRenderPipeline({
            layout: this.webgpu.device.createPipelineLayout({
                bindGroupLayouts: [bindGroupLayout]
            }),
            vertex: {
                module: wireframeVertexShader,
                entryPoint: 'main',
                buffers: [{
                    arrayStride: 3 * 4, // 3 position floats
                    attributes: [
                        { format: 'float32x3', offset: 0, shaderLocation: 0 }
                    ]
                }]
            },
            fragment: {
                module: wireframeFragmentShader,
                entryPoint: 'main',
                targets: [{
                    format: this.webgpu.format,
                    blend: {
                        color: {
                            srcFactor: 'src-alpha',
                            dstFactor: 'one-minus-src-alpha'
                        },
                        alpha: {
                            srcFactor: 'one',
                            dstFactor: 'one-minus-src-alpha'
                        }
                    }
                }]
            },
            primitive: {
                topology: 'line-list'
            }
            // Temporarily disable depth testing for debugging
            // depthStencil: {
            //     format: 'depth24plus',
            //     depthWriteEnabled: false,
            //     depthCompare: 'less'
            // }
        });

        // Axis pipeline (colored axes)
        const axisVertexShader = this.webgpu.createShaderModule(window.SHADERS.AXIS_VERTEX_SHADER);
        const axisFragmentShader = this.webgpu.createShaderModule(window.SHADERS.AXIS_FRAGMENT_SHADER);

        this.axisPipeline = this.webgpu.createRenderPipeline({
            layout: this.webgpu.device.createPipelineLayout({
                bindGroupLayouts: [bindGroupLayout]
            }),
            vertex: {
                module: axisVertexShader,
                entryPoint: 'main',
                buffers: [{
                    arrayStride: 3 * 4, // 3 position floats
                    attributes: [
                        { format: 'float32x3', offset: 0, shaderLocation: 0 }
                    ]
                }]
            },
            fragment: {
                module: axisFragmentShader,
                entryPoint: 'main',
                targets: [{
                    format: this.webgpu.format,
                    blend: {
                        color: {
                            srcFactor: 'src-alpha',
                            dstFactor: 'one-minus-src-alpha'
                        },
                        alpha: {
                            srcFactor: 'one',
                            dstFactor: 'one-minus-src-alpha'
                        }
                    }
                }]
            },
            primitive: {
                topology: 'line-list'
            }
            // Temporarily disable depth testing for debugging
            // depthStencil: {
            //     format: 'depth24plus',
            //     depthWriteEnabled: false,
            //     depthCompare: 'less'
            // }
        });
    }

    createDepthTexture() {
        if (this.depthTexture) {
            this.depthTexture.destroy();
            this.depthTexture = null;
        }

        this.depthTexture = this.webgpu.createDepthTexture(
            this.canvas.width,
            this.canvas.height
        );
    }

    updatePixelData(vertexData) {
        console.log('updatePixelData called with', vertexData.length, 'floats');
        
        if (this.pixelVertexBuffer) {
            this.pixelVertexBuffer.destroy();
            this.pixelVertexBuffer = null;
        }

        if (vertexData.length > 0) {
            this.pixelVertexBuffer = this.webgpu.createBuffer(
                vertexData,
                GPUBufferUsage.VERTEX
            );
            this.pixelCount = vertexData.length / 7; // 7 floats per vertex
            console.log(`Created pixel buffer with ${this.pixelCount} vertices`);
        } else {
            this.pixelVertexBuffer = null;
            this.pixelCount = 0;
            console.log('No vertex data provided, cleared pixel buffer');
        }
    }

    updateWireframeData(vertexData) {
        if (this.wireframeVertexBuffer) {
            this.wireframeVertexBuffer.destroy();
            this.wireframeVertexBuffer = null;
        }

        if (vertexData.length > 0) {
            this.wireframeVertexBuffer = this.webgpu.createBuffer(
                vertexData,
                GPUBufferUsage.VERTEX
            );
        }
    }

    updateAxisData(vertexData) {
        if (this.axisVertexBuffer) {
            this.axisVertexBuffer.destroy();
            this.axisVertexBuffer = null;
        }

        if (vertexData.length > 0) {
            this.axisVertexBuffer = this.webgpu.createBuffer(
                vertexData,
                GPUBufferUsage.VERTEX
            );
        }
    }

    updateUniforms() {
        const aspect = this.canvas.width / this.canvas.height;
        const projectionMatrix = this.camera.getProjectionMatrix(aspect);
        const viewMatrix = this.camera.getViewMatrix();
        const mvpMatrix = Mat4.multiply(projectionMatrix, viewMatrix);

        const time = (Date.now() - this.startTime) / 1000.0;

        // Debug: Log matrices occasionally
        if (Math.floor(time) % 5 === 0 && time % 1 < 0.1) {
            console.log('Matrices debug:', {
                aspect,
                canvasSize: [this.canvas.width, this.canvas.height],
                cameraPos: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
                cameraTarget: [this.camera.target.x, this.camera.target.y, this.camera.target.z],
                cameraRadius: this.camera.radius,
                mvpMatrix: Array.from(mvpMatrix.elements).map(x => Math.round(x * 1000) / 1000) // rounded for readability
            });
        }

        // Pack matrices and other uniforms (column-major order)
        let offset = 0;

        // MVP matrix (16 floats)
        this.uniformData.set(mvpMatrix.elements, offset);
        offset += 16;

        // View matrix (16 floats)
        this.uniformData.set(viewMatrix.elements, offset);
        offset += 16;

        // Projection matrix (16 floats)
        this.uniformData.set(projectionMatrix.elements, offset);
        offset += 16;

        // Camera position (4 floats: x, y, z, w)
        this.uniformData[offset] = this.camera.position.x;
        this.uniformData[offset + 1] = this.camera.position.y;
        this.uniformData[offset + 2] = this.camera.position.z;
        this.uniformData[offset + 3] = 1.0; // w component
        offset += 4;
        
        // Time and pixelSize (4 floats total: time, pixelSize, padding, padding)
        this.uniformData[offset] = time;
        this.uniformData[offset + 1] = this.pixelSize;
        this.uniformData[offset + 2] = 0.0; // padding  
        this.uniformData[offset + 3] = 0.0; // padding
        offset += 4;


        // Update buffer
        this.webgpu.updateBuffer(this.uniformBuffer, this.uniformData);
    }

    render(currentTime = 0) {
        // First render frame log
        if (currentTime < 100) {
            console.log('🎨 FIRST RENDER FRAME at time:', currentTime);
            console.log('Canvas size:', this.canvas.width, 'x', this.canvas.height);
            console.log('WebGPU context:', !!this.webgpu.context);
            console.log('Buffers:', {
                wireframe: !!this.wireframeVertexBuffer,
                axis: !!this.axisVertexBuffer,
                pixels: !!this.pixelVertexBuffer
            });
        }
        
        // Update delta time
        const deltaTime = (currentTime - this.lastFrameTime) / 1000;
        this.lastFrameTime = currentTime;

        // Update camera
        this.camera.update(deltaTime);

        // Update uniforms
        this.updateUniforms();

        // Debug: Log rendering info occasionally
        if (Math.floor(currentTime / 1000) % 5 === 0 && currentTime % 1000 < 50) {
            console.log('Rendering:', {
                canvasSize: [this.canvas.width, this.canvas.height],
                wireframe: this.showWireframe,
                wireframeBuffer: !!this.wireframeVertexBuffer,
                axes: this.showAxes,
                axisBuffer: !!this.axisVertexBuffer,
                pixels: this.pixelCount,
                pixelBuffer: !!this.pixelVertexBuffer,
                cameraPos: this.camera.position,
                cameraTarget: this.camera.target
            });
        }

        try {
            // Create command encoder
            const encoder = this.webgpu.createCommandEncoder();

            // Get current texture and create view
            const currentTexture = this.webgpu.context.getCurrentTexture();
            const textureView = currentTexture.createView();

            // Use a bright color so we can see SOMETHING is rendering
            const clearColor = { r: 0.2, g: 0.3, b: 0.4, a: 1.0 }; // Blue-gray for visibility

            // Prepare render pass descriptor
            const colorAttachments = [{
                view: textureView,
                clearValue: clearColor,
                loadOp: 'clear',
                storeOp: 'store'
            }];

            // Temporarily disable depth testing for debugging
            let depthStencilAttachment = null;
            // if (this.depthTexture && !this.depthTexture.destroyed) {
            //     depthStencilAttachment = {
            //         view: this.depthTexture.createView(),
            //         depthClearValue: 1.0,
            //         depthLoadOp: 'clear',
            //         depthStoreOp: 'store'
            //     };
            // }

            // Begin render pass
            const renderPass = this.webgpu.beginRenderPass(encoder, colorAttachments, depthStencilAttachment);

            // Set bind group
            renderPass.setBindGroup(0, this.bindGroup);

            // Render wireframe grid
            if (this.showWireframe && this.wireframeVertexBuffer && !this.wireframeVertexBuffer.destroyed) {
                renderPass.setPipeline(this.wireframePipeline);
                renderPass.setVertexBuffer(0, this.wireframeVertexBuffer);
                const vertexCount = this.wireframeVertexBuffer.size / (3 * 4); // 3 floats per vertex
                renderPass.draw(vertexCount);
            }

            // Render axes
            if (this.showAxes && this.axisVertexBuffer && !this.axisVertexBuffer.destroyed) {
                renderPass.setPipeline(this.axisPipeline);
                renderPass.setVertexBuffer(0, this.axisVertexBuffer);
                const axisVertexCount = this.axisVertexBuffer.size / (3 * 4); // 3 floats per vertex
                renderPass.draw(axisVertexCount);
            }

            // Render pixels
            if (this.pixelCount > 0 && this.pixelVertexBuffer && !this.pixelVertexBuffer.destroyed) {
                renderPass.setPipeline(this.pixelPipeline);
                renderPass.setVertexBuffer(0, this.pixelVertexBuffer);
                renderPass.draw(this.pixelCount);
            }

            renderPass.end();

            // Submit commands
            this.webgpu.submitCommands(encoder.finish());
        } catch (error) {
            console.error('Render error:', error);
        }

        // Request next frame
        requestAnimationFrame((time) => this.render(time));
    }




    resize() {
        const container = this.canvas.parentElement;
        const rect = container.getBoundingClientRect();

        const width = Math.max(1, Math.floor(rect.width));
        const height = Math.max(1, Math.floor(rect.height));

        console.log('Canvas resize:', { 
            width, 
            height, 
            currentWidth: this.canvas.width, 
            currentHeight: this.canvas.height,
            containerRect: { width: rect.width, height: rect.height }
        });

        if (width !== this.canvas.width || height !== this.canvas.height) {
            this.webgpu.resizeCanvas(width, height);
            this.createDepthTexture();
            console.log('Canvas resized to:', width, 'x', height);
        }
    }

    setGridSize(size) {
        this.gridSize = size;
        this.camera.reset(size);
    }

    toggleWireframe() {
        this.showWireframe = !this.showWireframe;
    }

    toggleAxes() {
        this.showAxes = !this.showAxes;
    }

    resetCamera() {
        this.camera.reset(this.gridSize);
    }

    createInitialVisualization() {
        // Create some simple test data to verify rendering works
        console.log('Creating initial visualization...');

        // Use proper wireframe generation from image processor
        const wireframeData = this.generateBasicWireframe(this.gridSize);
        
        // RGB axes for the grid
        const axisData = this.generateBasicAxes(this.gridSize);

        console.log('Generated wireframe vertices:', wireframeData.length / 3);
        console.log('Generated axis vertices:', axisData.length / 3);

        console.log('Updating wireframe buffer...');
        this.updateWireframeData(wireframeData);
        console.log('Wireframe buffer created:', !!this.wireframeVertexBuffer);

        console.log('Updating axis buffer...');
        this.updateAxisData(axisData);
        console.log('Axis buffer created:', !!this.axisVertexBuffer);

        // Position camera to look at the grid center
        const center = this.gridSize / 2;
        this.camera.target.x = center;
        this.camera.target.y = center;
        this.camera.target.z = center;
        this.camera.radius = this.gridSize * 1.5;
        this.camera.theta = Math.PI / 4;
        this.camera.phi = Math.PI / 3;
        this.camera.updatePosition();
        console.log('Camera positioned at:', this.camera.position);
        console.log('Camera target:', this.camera.target);

        // Test the matrices
        const aspect = this.canvas.width / this.canvas.height;
        const viewMatrix = this.camera.getViewMatrix();
        const projectionMatrix = this.camera.getProjectionMatrix(aspect);
        const mvpMatrix = Mat4.multiply(projectionMatrix, viewMatrix);

        console.log('Canvas aspect:', aspect);
        console.log('View matrix (first 4 elements):', Array.from(viewMatrix.elements.slice(0, 4)));
        console.log('Projection matrix (first 4 elements):', Array.from(projectionMatrix.elements.slice(0, 4)));
        console.log('MVP matrix (first 4 elements):', Array.from(mvpMatrix.elements.slice(0, 4)));
    }

    generateBasicWireframe(gridSize) {
        const vertices = [];
        
        // Create a simple grid outline - just the main cube edges
        // Bottom square
        vertices.push(0, 0, 0, gridSize, 0, 0);
        vertices.push(gridSize, 0, 0, gridSize, 0, gridSize);
        vertices.push(gridSize, 0, gridSize, 0, 0, gridSize);
        vertices.push(0, 0, gridSize, 0, 0, 0);
        
        // Top square
        vertices.push(0, gridSize, 0, gridSize, gridSize, 0);
        vertices.push(gridSize, gridSize, 0, gridSize, gridSize, gridSize);
        vertices.push(gridSize, gridSize, gridSize, 0, gridSize, gridSize);
        vertices.push(0, gridSize, gridSize, 0, gridSize, 0);
        
        // Vertical edges connecting top and bottom
        vertices.push(0, 0, 0, 0, gridSize, 0);
        vertices.push(gridSize, 0, 0, gridSize, gridSize, 0);
        vertices.push(gridSize, 0, gridSize, gridSize, gridSize, gridSize);
        vertices.push(0, 0, gridSize, 0, gridSize, gridSize);
        
        // Add some internal grid lines for better reference
        const step = Math.max(1, Math.floor(gridSize / 4));
        for (let i = step; i < gridSize; i += step) {
            // X direction lines on bottom
            vertices.push(0, 0, i, gridSize, 0, i);
            vertices.push(i, 0, 0, i, 0, gridSize);
            
            // Y direction lines 
            vertices.push(0, i, 0, gridSize, i, 0);
            vertices.push(0, i, 0, 0, i, gridSize);
            
            // Z direction lines
            vertices.push(i, 0, 0, i, gridSize, 0);
            vertices.push(0, 0, i, 0, gridSize, i);
        }
        
        return new Float32Array(vertices);
    }

    generateBasicAxes(gridSize) {
        const vertices = [];
        const size = gridSize * 1.1;
        
        // X axis (Red)
        vertices.push(0, 0, 0, size, 0, 0);
        
        // Y axis (Green)  
        vertices.push(0, 0, 0, 0, size, 0);
        
        // Z axis (Blue)
        vertices.push(0, 0, 0, 0, 0, size);
        
        return new Float32Array(vertices);
    }

    cleanup() {
        // Destroy buffers
        if (this.pixelVertexBuffer) this.pixelVertexBuffer.destroy();
        if (this.wireframeVertexBuffer) this.wireframeVertexBuffer.destroy();
        if (this.axisVertexBuffer) this.axisVertexBuffer.destroy();
        if (this.uniformBuffer) this.uniformBuffer.destroy();
        if (this.depthTexture) this.depthTexture.destroy();
    }
}

// Export for use in other modules
window.Renderer = Renderer;