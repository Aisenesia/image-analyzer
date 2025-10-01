# WebGPU Image Analyzer - 3D RGB Visualization

A web application that visualizes image pixels in 3D space using WebGPU, mapping RGB values to X, Y, Z coordinates respectively.

## Features

### RGB Visualization
- **Red → X-axis**: Pixel red values map to horizontal position
- **Green → Y-axis**: Pixel green values map to vertical position  
- **Blue → Z-axis**: Pixel blue values map to depth position

### Two Visualization Modes
1. **Normalized Mode**: Pixels are placed based on their RGB values, with intensity determined by pixel density in each voxel
2. **Gaussian Mode**: Uses Gaussian-like distribution for more organic, cloud-like pixel placement

### Controls
- **Mouse**: Click and drag to rotate around the 3D scene
- **Scroll**: Zoom in and out
- **Arrow Keys**: Pan the camera position
- **WASD + QE**: Advanced camera movement
- **Reset Camera**: Return to default viewing angle