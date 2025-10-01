// Mathematical utility functions for 3D transformations

class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }

    static add(a, b) {
        return new Vec3(a.x + b.x, a.y + b.y, a.z + b.z);
    }

    static subtract(a, b) {
        return new Vec3(a.x - b.x, a.y - b.y, a.z - b.z);
    }

    static multiply(v, scalar) {
        return new Vec3(v.x * scalar, v.y * scalar, v.z * scalar);
    }

    static dot(a, b) {
        return a.x * b.x + a.y * b.y + a.z * b.z;
    }

    static cross(a, b) {
        return new Vec3(
            a.y * b.z - a.z * b.y,
            a.z * b.x - a.x * b.z,
            a.x * b.y - a.y * b.x
        );
    }

    static normalize(v) {
        const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
        if (len === 0) return new Vec3(0, 0, 0);
        return new Vec3(v.x / len, v.y / len, v.z / len);
    }

    static length(v) {
        return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    }

    static distance(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    toArray() {
        return [this.x, this.y, this.z];
    }
}

class Mat4 {
    constructor(elements) {
        // Column-major order (WebGPU/OpenGL style)
        this.elements = elements || new Float32Array([
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            0, 0, 0, 1
        ]);
    }

    static identity() {
        return new Mat4();
    }

    static perspective(fovy, aspect, near, far) {
        const f = 1.0 / Math.tan(fovy / 2);
        const nf = 1.0 / (near - far);

        // WebGPU/Vulkan style perspective matrix (column-major, Z range 0 to 1)
        return new Mat4(new Float32Array([
            // Column 0
            f / aspect, 0, 0, 0,
            // Column 1
            0, f, 0, 0,
            // Column 2
            0, 0, far * nf, -1,
            // Column 3
            0, 0, near * far * nf, 0
        ]));
    }

    static orthographic(left, right, bottom, top, near, far) {
        const lr = 1.0 / (left - right);
        const bt = 1.0 / (bottom - top);
        const nf = 1.0 / (near - far);

        // WebGPU uses column-major matrices
        return new Mat4(new Float32Array([
            // Column 0
            -2 * lr, 0, 0, 0,
            // Column 1
            0, -2 * bt, 0, 0,
            // Column 2
            0, 0, 2 * nf, 0,
            // Column 3
            (left + right) * lr, (top + bottom) * bt, (near + far) * nf, 1
        ]));
    }

    static lookAt(eye, center, up) {
        const f = Vec3.normalize(Vec3.subtract(center, eye));
        const s = Vec3.normalize(Vec3.cross(f, up));
        const u = Vec3.cross(s, f);

        // WebGPU uses column-major matrices
        // Each set of 4 values is a COLUMN, not a row
        return new Mat4(new Float32Array([
            // Column 0 (right vector)
            s.x, s.y, s.z, 0,
            // Column 1 (up vector)
            u.x, u.y, u.z, 0,
            // Column 2 (forward vector)
            -f.x, -f.y, -f.z, 0,
            // Column 3 (translation)
            -Vec3.dot(s, eye), -Vec3.dot(u, eye), Vec3.dot(f, eye), 1
        ]));
    }

    static translate(x, y, z) {
        return new Mat4(new Float32Array([
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            x, y, z, 1
        ]));
    }

    static rotateX(angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return new Mat4(new Float32Array([
            1, 0, 0, 0,
            0, c, s, 0,
            0, -s, c, 0,
            0, 0, 0, 1
        ]));
    }

    static rotateY(angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return new Mat4(new Float32Array([
            c, 0, -s, 0,
            0, 1, 0, 0,
            s, 0, c, 0,
            0, 0, 0, 1
        ]));
    }

    static rotateZ(angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return new Mat4(new Float32Array([
            c, s, 0, 0,
            -s, c, 0, 0,
            0, 0, 1, 0,
            0, 0, 0, 1
        ]));
    }

    static scale(x, y, z) {
        return new Mat4(new Float32Array([
            x, 0, 0, 0,
            0, y, 0, 0,
            0, 0, z, 0,
            0, 0, 0, 1
        ]));
    }

    static multiply(a, b) {
        const result = new Float32Array(16);
        const ae = a.elements;
        const be = b.elements;

        // For column-major matrices stored as: [col0, col1, col2, col3]
        // where each col is [x, y, z, w]
        // result[col][row] = sum over k of a[k][row] * b[col][k]
        
        for (let col = 0; col < 4; col++) {
            for (let row = 0; row < 4; row++) {
                let sum = 0;
                for (let k = 0; k < 4; k++) {
                    sum += ae[k * 4 + row] * be[col * 4 + k];
                }
                result[col * 4 + row] = sum;
            }
        }

        return new Mat4(result);
    }

    multiply(other) {
        return Mat4.multiply(this, other);
    }
}

// Utility functions
function degreesToRadians(degrees) {
    return degrees * Math.PI / 180;
}

function radiansToDegrees(radians) {
    return radians * 180 / Math.PI;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

// Gaussian function for pixel intensity calculation
function gaussian(x, sigma = 1.0) {
    return Math.exp(-(x * x) / (2 * sigma * sigma));
}

// Normalize RGB values to grid coordinates
function normalizeRGB(r, g, b, gridSize) {
    return {
        x: (r / 255) * gridSize,
        y: (g / 255) * gridSize,
        z: (b / 255) * gridSize
    };
}

// Calculate Gaussian-like intensity based on RGB values
function calculateGaussianIntensity(r, g, b, mode = 'normalized') {
    if (mode === 'normalized') {
        // Use the maximum RGB component as intensity
        return Math.max(r, g, b) / 255;
    } else if (mode === 'gaussian') {
        // Use Gaussian-like distribution based on color brightness
        const brightness = (r + g + b) / (3 * 255);
        return gaussian(1 - brightness, 0.3);
    }
    return 1.0;
}

// Export classes and functions
window.Vec3 = Vec3;
window.Mat4 = Mat4;
window.MathUtils = {
    degreesToRadians,
    radiansToDegrees,
    lerp,
    clamp,
    gaussian,
    normalizeRGB,
    calculateGaussianIntensity
};