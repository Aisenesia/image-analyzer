// Camera controller for 3D navigation

class Camera {
    constructor() {
        this.position = new Vec3(50, 50, 50);
        this.target = new Vec3(16, 16, 16); // Center of default 32x32x32 grid
        this.up = new Vec3(0, 1, 0);
        
        // Spherical coordinates for orbit camera
        this.radius = 80;
        this.theta = Math.PI / 4; // Horizontal angle
        this.phi = Math.PI / 4;   // Vertical angle
        
        // Mouse interaction
        this.isDragging = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        
        // Key states
        this.keys = {
            w: false, s: false,
            a: false, d: false,
            q: false, e: false
        };
        
        // Movement speed
        this.moveSpeed = 2.0;
        this.rotateSpeed = 0.005;
        this.zoomSpeed = 2.0;
        
        this.updatePosition();
    }

    updatePosition() {
        // Convert spherical coordinates to Cartesian
        this.position.x = this.target.x + this.radius * Math.sin(this.phi) * Math.cos(this.theta);
        this.position.y = this.target.y + this.radius * Math.cos(this.phi);
        this.position.z = this.target.z + this.radius * Math.sin(this.phi) * Math.sin(this.theta);
        
        // Debug: Log camera position occasionally
        if (Math.random() < 0.001) {
            console.log('Camera position:', this.position, 'Target:', this.target, 'Radius:', this.radius);
        }
    }

    getViewMatrix() {
        return Mat4.lookAt(this.position, this.target, this.up);
    }

    getProjectionMatrix(aspect, fov = 45) {
        return Mat4.perspective(
            MathUtils.degreesToRadians(fov),
            aspect,
            0.1,
            1000.0
        );
    }

    // Mouse event handlers
    onMouseDown(event) {
        this.isDragging = true;
        this.lastMouseX = event.clientX;
        this.lastMouseY = event.clientY;
    }

    onMouseMove(event) {
        if (!this.isDragging) return;

        const deltaX = event.clientX - this.lastMouseX;
        const deltaY = event.clientY - this.lastMouseY;

        // Update spherical coordinates
        this.theta -= deltaX * this.rotateSpeed;
        this.phi = MathUtils.clamp(
            this.phi + deltaY * this.rotateSpeed,
            0.1,
            Math.PI - 0.1
        );

        this.lastMouseX = event.clientX;
        this.lastMouseY = event.clientY;
        
        this.updatePosition();
    }

    onMouseUp() {
        this.isDragging = false;
    }

    onWheel(event) {
        const delta = event.deltaY > 0 ? 1 : -1;
        this.radius = MathUtils.clamp(
            this.radius + delta * this.zoomSpeed,
            5,
            200
        );
        this.updatePosition();
        event.preventDefault();
    }

    // Keyboard event handlers
    onKeyDown(event) {
        const key = event.key.toLowerCase();
        if (this.keys.hasOwnProperty(key)) {
            this.keys[key] = true;
            event.preventDefault();
        }
    }

    onKeyUp(event) {
        const key = event.key.toLowerCase();
        if (this.keys.hasOwnProperty(key)) {
            this.keys[key] = false;
            event.preventDefault();
        }
    }

    // Update camera based on keyboard input
    update(deltaTime) {
        let moved = false;
        
        // Calculate camera forward, right, and up vectors
        const forward = Vec3.normalize(Vec3.subtract(this.target, this.position));
        const right = Vec3.normalize(Vec3.cross(forward, this.up));
        const cameraUp = Vec3.cross(right, forward);
        
        const moveDistance = this.moveSpeed * deltaTime;
        
        // Move target based on key input
        if (this.keys.w) {
            this.target = Vec3.add(this.target, Vec3.multiply(forward, moveDistance));
            moved = true;
        }
        if (this.keys.s) {
            this.target = Vec3.subtract(this.target, Vec3.multiply(forward, moveDistance));
            moved = true;
        }
        if (this.keys.a) {
            this.target = Vec3.subtract(this.target, Vec3.multiply(right, moveDistance));
            moved = true;
        }
        if (this.keys.d) {
            this.target = Vec3.add(this.target, Vec3.multiply(right, moveDistance));
            moved = true;
        }
        if (this.keys.q) {
            this.target = Vec3.subtract(this.target, Vec3.multiply(cameraUp, moveDistance));
            moved = true;
        }
        if (this.keys.e) {
            this.target = Vec3.add(this.target, Vec3.multiply(cameraUp, moveDistance));
            moved = true;
        }
        
        if (moved) {
            this.updatePosition();
        }
    }

    // Reset camera to default position
    reset(gridSize = 32) {
        const center = gridSize / 2;
        this.target = new Vec3(center, center, center);
        this.radius = gridSize * 2;
        this.theta = Math.PI / 4;
        this.phi = Math.PI / 4;
        this.updatePosition();
    }

    // Set up event listeners
    setupControls(canvas) {
        // Mouse events
        canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        canvas.addEventListener('mouseup', () => this.onMouseUp());
        canvas.addEventListener('wheel', (e) => this.onWheel(e));
        
        // Prevent context menu on right click
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        
        // Handle mouse leave (stop dragging)
        canvas.addEventListener('mouseleave', () => this.onMouseUp());
        
        // Keyboard events
        window.addEventListener('keydown', (e) => this.onKeyDown(e));
        window.addEventListener('keyup', (e) => this.onKeyUp(e));
        
        // Arrow key navigation
        window.addEventListener('keydown', (e) => {
            const moveSpeed = 2;
            switch(e.key) {
                case 'ArrowUp':
                    this.target.z -= moveSpeed;
                    this.updatePosition();
                    e.preventDefault();
                    break;
                case 'ArrowDown':
                    this.target.z += moveSpeed;
                    this.updatePosition();
                    e.preventDefault();
                    break;
                case 'ArrowLeft':
                    this.target.x -= moveSpeed;
                    this.updatePosition();
                    e.preventDefault();
                    break;
                case 'ArrowRight':
                    this.target.x += moveSpeed;
                    this.updatePosition();
                    e.preventDefault();
                    break;
            }
        });
    }
}

// Export for use in other modules
window.Camera = Camera;