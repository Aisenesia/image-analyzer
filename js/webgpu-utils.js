// WebGPU utility functions and initialization

class WebGPUUtils {
    constructor() {
        this.device = null;
        this.context = null;
        this.canvas = null;
        this.adapter = null;
        this.format = null;
    }

    async initialize(canvas) {
        this.canvas = canvas;
        
        // Check WebGPU support
        if (!navigator.gpu) {
            throw new Error('WebGPU not supported on this browser.');
        }

        // Request adapter
        this.adapter = await navigator.gpu.requestAdapter({
            powerPreference: 'high-performance'
        });
        
        if (!this.adapter) {
            throw new Error('No appropriate GPUAdapter found.');
        }

        // Request device
        this.device = await this.adapter.requestDevice({
            requiredFeatures: [],
            requiredLimits: {}
        });

        // Get canvas context
        this.context = canvas.getContext('webgpu');
        this.format = navigator.gpu.getPreferredCanvasFormat();
        
        this.context.configure({
            device: this.device,
            format: this.format,
            alphaMode: 'premultiplied'
        });

        return true;
    }

    createBuffer(data, usage) {
        const buffer = this.device.createBuffer({
            size: data.byteLength,
            usage,
            mappedAtCreation: true
        });
        
        new (data.constructor)(buffer.getMappedRange()).set(data);
        buffer.unmap();
        
        return buffer;
    }

    createUniformBuffer(size) {
        return this.device.createBuffer({
            size,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });
    }

    createShaderModule(code) {
        return this.device.createShaderModule({ code });
    }

    createRenderPipeline(descriptor) {
        return this.device.createRenderPipeline(descriptor);
    }

    createBindGroup(layout, entries) {
        return this.device.createBindGroup({
            layout,
            entries
        });
    }

    createBindGroupLayout(entries) {
        return this.device.createBindGroupLayout({
            entries
        });
    }

    updateBuffer(buffer, data, offset = 0) {
        this.device.queue.writeBuffer(buffer, offset, data);
    }

    beginRenderPass(encoder, colorAttachments, depthStencilAttachment = null) {
        const descriptor = {
            colorAttachments,
            ...(depthStencilAttachment && { depthStencilAttachment })
        };
        
        return encoder.beginRenderPass(descriptor);
    }

    createDepthTexture(width, height) {
        return this.device.createTexture({
            size: [width, height],
            format: 'depth24plus',
            usage: GPUTextureUsage.RENDER_ATTACHMENT
        });
    }

    createCommandEncoder() {
        return this.device.createCommandEncoder();
    }

    submitCommands(commandBuffer) {
        this.device.queue.submit([commandBuffer]);
    }

    resizeCanvas(width, height) {
        this.canvas.width = width;
        this.canvas.height = height;
    }
}



// Shader source code
const VERTEX_SHADER = `
struct Uniforms {
    mvpMatrix: mat4x4<f32>,
    viewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec4<f32>,
    time: f32,
    pixelSize: f32,
    _padding: vec2<f32>,
}

struct VertexInput {
    @location(0) position: vec3<f32>,
    @location(1) color: vec3<f32>,
    @location(2) intensity: f32,
}

struct VertexOutput {
    @builtin(position) clipPosition: vec4<f32>,
    @builtin(pointsize) pointSize: f32,
    @location(0) color: vec3<f32>,
    @location(1) worldPosition: vec3<f32>,
    @location(2) intensity: f32,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

@vertex
fn main(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;
    
    let worldPosition = vec4<f32>(input.position, 1.0);
    output.clipPosition = uniforms.mvpMatrix * worldPosition;
    output.worldPosition = input.position;
    output.color = input.color;
    output.intensity = input.intensity;
    
    // Set point size based on distance from camera
    let distance = length(input.position - uniforms.cameraPosition.xyz);
    let distanceScale = 100.0 / max(distance, 1.0);
    output.pointSize = uniforms.pixelSize * distanceScale * 10.0;
    
    return output;
}
`;

const FRAGMENT_SHADER = `
struct VertexOutput {
    @builtin(position) clipPosition: vec4<f32>,
    @location(0) color: vec3<f32>,
    @location(1) worldPosition: vec3<f32>,
    @location(2) intensity: f32,
}

struct Uniforms {
    mvpMatrix: mat4x4<f32>,
    viewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec4<f32>,
    time: f32,
    pixelSize: f32,
    _padding: vec2<f32>,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

@fragment
fn main(input: VertexOutput) -> @location(0) vec4<f32> {
    let distance = length(input.worldPosition - uniforms.cameraPosition.xyz);
    let fade = 1.0 - smoothstep(100.0, 200.0, distance);
    
    // Apply intensity-based alpha with minimum visibility
    let alpha = max(0.5, input.intensity * fade);
    
    // Add some glow effect
    let glow = pow(input.intensity, 2.0) * 0.3;
    let finalColor = input.color + vec3<f32>(glow);
    
    return vec4<f32>(clamp(finalColor, vec3<f32>(0.0), vec3<f32>(1.0)), alpha);
}
`;

const WIREFRAME_VERTEX_SHADER = `
struct Uniforms {
    mvpMatrix: mat4x4<f32>,
    viewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec4<f32>,
    time: f32,
    pixelSize: f32,
    _padding: vec2<f32>,
}

struct VertexInput {
    @location(0) position: vec3<f32>,
}

struct VertexOutput {
    @builtin(position) clipPosition: vec4<f32>,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

@vertex
fn main(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;
    // Use MVP transformation
    output.clipPosition = uniforms.mvpMatrix * vec4<f32>(input.position, 1.0);
    return output;
}
`;

const WIREFRAME_FRAGMENT_SHADER = `
@fragment
fn main() -> @location(0) vec4<f32> {
    return vec4<f32>(0.8, 0.8, 0.8, 1.0); // Light gray for grid lines
}
`;

const AXIS_VERTEX_SHADER = `
struct Uniforms {
    mvpMatrix: mat4x4<f32>,
    viewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec4<f32>,
    time: f32,
    pixelSize: f32,
    _padding: vec2<f32>,
}

struct VertexInput {
    @location(0) position: vec3<f32>,
}

struct VertexOutput {
    @builtin(position) clipPosition: vec4<f32>,
    @location(0) worldPosition: vec3<f32>,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

@vertex
fn main(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;
    output.clipPosition = uniforms.mvpMatrix * vec4<f32>(input.position, 1.0);
    output.worldPosition = input.position;
    return output;
}
`;

const AXIS_FRAGMENT_SHADER = `
struct VertexOutput {
    @builtin(position) clipPosition: vec4<f32>,
    @location(0) worldPosition: vec3<f32>,
}

@fragment
fn main(input: VertexOutput) -> @location(0) vec4<f32> {
    let pos = input.worldPosition;
    
    // Color based on which axis this line is on
    if (pos.y < 1.0 && pos.z < 1.0) {
        // X axis - Red
        return vec4<f32>(1.0, 0.0, 0.0, 1.0);
    } else if (pos.x < 1.0 && pos.z < 1.0) {
        // Y axis - Green  
        return vec4<f32>(0.0, 1.0, 0.0, 1.0);
    } else if (pos.x < 1.0 && pos.y < 1.0) {
        // Z axis - Blue
        return vec4<f32>(0.0, 0.0, 1.0, 1.0);
    }
    
    // Default color
    return vec4<f32>(0.5, 0.5, 0.5, 1.0);
}
`;

// Export for use in other modules
window.WebGPUUtils = WebGPUUtils;
window.SHADERS = {
    VERTEX_SHADER,
    FRAGMENT_SHADER,
    WIREFRAME_VERTEX_SHADER,
    WIREFRAME_FRAGMENT_SHADER,
    AXIS_VERTEX_SHADER,
    AXIS_FRAGMENT_SHADER
};