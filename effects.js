import * as THREE from 'three';

function createParticleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    
    // Soft core glow
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.2, 'rgba(255, 200, 50, 1)');
    grad.addColorStop(0.5, 'rgba(100, 0, 0, 0.5)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    
    const texture = new THREE.CanvasTexture(canvas);
    return texture;
}

const particleTexture = createParticleTexture();

export class Explosion {
    constructor(scene, position) {
        this.scene = scene;
        this.particles = [];
        this.count = 60;
        this.alive = true;
        this.age = 0;
        this.duration = 1.0;

        const geometry = new THREE.BufferGeometry();
        const positions = [];
        const colors = [];
        const sizes = [];

        // Base orange color
        const color = new THREE.Color(1.0, 0.5, 0.0);

        for (let i = 0; i < this.count; i++) {
            positions.push(position.x, position.y, position.z);

            // Explosion Sphere Velocity
            // Randomized spherical distribution
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos((Math.random() * 2) - 1);
            const speed = 20 + Math.random() * 40;
            
            const vx = speed * Math.sin(phi) * Math.cos(theta);
            const vy = speed * Math.sin(phi) * Math.sin(theta);
            const vz = speed * Math.cos(phi);

            this.particles.push({
                vx, vy, vz,
                life: 0.5 + Math.random() * 0.5 
            });

            colors.push(color.r, color.g, color.b);
            sizes.push(10 + Math.random() * 20);
        }

        // Add a central big flash
        positions.push(position.x, position.y, position.z);
        this.particles.push({ vx:0, vy:0, vz:0, life: 0.1, isFlash: true });
        colors.push(1, 1, 1);
        sizes.push(100);

        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));

        this.material = new THREE.PointsMaterial({
            size: 1,
            sizeAttenuation: true,
            vertexColors: true,
            map: particleTexture,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            transparent: true,
            opacity: 1
        });

        this.mesh = new THREE.Points(geometry, this.material);
        this.scene.add(this.mesh);
    }

    update(dt) {
        this.age += dt;
        if (this.age > this.duration) {
            this.alive = false;
            this.scene.remove(this.mesh);
            this.mesh.geometry.dispose();
            this.material.dispose();
            return;
        }

        const positions = this.mesh.geometry.attributes.position.array;
        const colors = this.mesh.geometry.attributes.color.array;
        const sizes = this.mesh.geometry.attributes.size.array;

        for (let i = 0; i < this.particles.length; i++) {
            const i3 = i * 3;
            const p = this.particles[i];

            if (p.isFlash) {
                sizes[i] += 300 * dt;
                if (this.age > p.life) sizes[i] = 0;
                continue;
            }

            // Move
            positions[i3] += p.vx * dt;
            positions[i3 + 1] += p.vy * dt;
            positions[i3 + 2] += p.vz * dt;

            // Drag & Gravity
            p.vx *= 0.9;
            p.vy *= 0.9;
            p.vz *= 0.9;
            p.vy += 5 * dt; // Smoke rises

            // Color transition: White/Yellow -> Orange -> Red -> Dark
            const lifeRatio = this.age / this.duration; // 0 to 1
            
            let r=1, g=1, b=1;
            
            if (lifeRatio < 0.2) {
                // White to Yellow
                g = 1;
                b = 1 - (lifeRatio / 0.2); 
            } else if (lifeRatio < 0.5) {
                // Yellow to Red
                g = 1 - ((lifeRatio - 0.2) / 0.3);
                b = 0;
            } else {
                // Red to Dark
                r = 1 - ((lifeRatio - 0.5) / 0.5);
                g = 0;
                b = 0;
            }

            colors[i3] = r;
            colors[i3+1] = g;
            colors[i3+2] = b;

            sizes[i] *= 0.95; // Shrink over time
        }

        this.mesh.geometry.attributes.position.needsUpdate = true;
        this.mesh.geometry.attributes.color.needsUpdate = true;
        this.mesh.geometry.attributes.size.needsUpdate = true;
    }
}