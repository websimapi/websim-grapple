import * as THREE from 'three';

const explosionVertexShader = `
uniform float uTime;
attribute float size;
attribute float life;
attribute vec3 color;
varying vec3 vColor;
varying float vLife;

void main() {
    vColor = color;
    vLife = life;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (800.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
}
`;

const explosionFragmentShader = `
varying vec3 vColor;
varying float vLife;

void main() {
    vec2 coord = gl_PointCoord - vec2(0.5);
    float dist = length(coord);
    if (dist > 0.5) discard;

    // Soft glow particle shape
    float strength = 1.0 - (dist * 2.0);
    strength = pow(strength, 1.5);

    // Additive glow for core
    vec3 finalColor = vColor;
    
    // Nuclear flash white-out at high life
    if (vLife > 0.7) {
        float flash = smoothstep(0.7, 1.0, vLife);
        finalColor = mix(finalColor, vec3(1.0, 1.0, 1.0), flash);
    }
    
    // Alpha fade logic
    float alpha = strength;
    
    // Fade out at end of life
    alpha *= smoothstep(0.0, 0.2, vLife);

    gl_FragColor = vec4(finalColor, alpha);
}
`;

export class Explosion {
    constructor(scene, position) {
        this.scene = scene;
        this.particles = [];
        this.count = 100; 
        this.alive = true;
        this.age = 0;
        this.duration = 2.0; // Slightly shorter duration for snappier feel

        const geometry = new THREE.BufferGeometry();
        const positions = [];
        const sizes = [];
        const lifes = [];
        const colors = [];
        
        // Initial Burst
        for (let i = 0; i < this.count; i++) {
            positions.push(position.x, position.y, position.z);
            
            // Physics init
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos((Math.random() * 2) - 1);
            
            // Varied speeds for volumetric expansion
            const speed = 10 + Math.random() * 40;
            
            const vx = speed * Math.sin(phi) * Math.cos(theta);
            const vy = speed * Math.sin(phi) * Math.sin(theta);
            const vz = speed * Math.cos(phi);

            // Life variations
            const life = 0.6 + Math.random() * 0.4;
            lifes.push(life);
            
            sizes.push(10 + Math.random() * 30);

            // Initial color (Bright Orange)
            colors.push(1.0, 0.6, 0.1); 

            this.particles.push({
                vx, vy, vz,
                gravity: 5, // Slower rise
                drag: 0.92, // More drag to contain it
                isSmoke: true
            });
        }

        // Shockwave Ring
        for(let i=0; i<30; i++) {
             positions.push(position.x, position.y + 1, position.z);
             const angle = (i / 30) * Math.PI * 2;
             const speed = 50;
             this.particles.push({
                 vx: Math.cos(angle) * speed,
                 vy: 0,
                 vz: Math.sin(angle) * speed,
                 gravity: 0,
                 drag: 0.92,
                 isShockwave: true
             });
             lifes.push(0.5); // Short lived
             sizes.push(20);
             colors.push(1.0, 1.0, 0.8);
        }

        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
        geometry.setAttribute('life', new THREE.Float32BufferAttribute(lifes, 1));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

        this.material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 }
            },
            vertexShader: explosionVertexShader,
            fragmentShader: explosionFragmentShader,
            transparent: true,
            depthWrite: false,
            // Normal blending allows for dark smoke against the sky
            blending: THREE.NormalBlending 
        });

        this.mesh = new THREE.Points(geometry, this.material);
        // Ensure bounds don't cull explosion early
        this.mesh.frustumCulled = false; 
        this.scene.add(this.mesh);
        
        // Intense Flash Light
        this.light = new THREE.PointLight(0xffaa00, 10, 50);
        this.light.position.copy(position);
        this.scene.add(this.light);
    }

    update(dt) {
        this.age += dt;
        this.material.uniforms.uTime.value = this.age;

        if (this.age > this.duration) {
            this.alive = false;
            this.scene.remove(this.mesh);
            this.scene.remove(this.light);
            this.mesh.geometry.dispose();
            this.material.dispose();
            return;
        }

        const positions = this.mesh.geometry.attributes.position.array;
        const lifes = this.mesh.geometry.attributes.life.array;
        const colors = this.mesh.geometry.attributes.color.array;
        const sizes = this.mesh.geometry.attributes.size.array;

        // Flash fade
        this.light.intensity = Math.max(0, 10 * (1 - this.age * 5));

        for (let i = 0; i < this.particles.length; i++) {
            const i3 = i * 3;
            const p = this.particles[i];
            
            // Life decay
            let decaySpeed = 1.0 / this.duration;
            if (p.isShockwave) decaySpeed = 2.0; // Shockwave fades fast
            
            lifes[i] -= decaySpeed * dt;
            if (lifes[i] < 0) lifes[i] = 0;
            
            const currentLife = lifes[i];

            // Movement
            positions[i3] += p.vx * dt;
            positions[i3+1] += p.vy * dt;
            positions[i3+2] += p.vz * dt;

            // Physics
            p.vx *= p.drag;
            p.vy *= p.drag;
            p.vz *= p.drag;
            p.vy += p.gravity * dt;

            // Color & Size Logic
            if (p.isShockwave) {
                sizes[i] += 40 * dt; // Expand rapid
                colors[i3] = 1.0; colors[i3+1] = 0.9; colors[i3+2] = 0.5; // Keep yellowish
            } else {
                // Fire/Smoke
                sizes[i] += 8 * dt; // Expand cloud

                if (currentLife > 0.5) {
                    // Fire phase: Yellow -> Red
                    // Map 0.5-1.0 to Red-Yellow
                    const t = THREE.MathUtils.mapLinear(currentLife, 0.5, 1.0, 0.0, 1.0);
                    colors[i3] = 1.0; 
                    colors[i3+1] = t; 
                    colors[i3+2] = 0.0;
                } else {
                    // Smoke phase: Red -> Dark Grey
                    // Map 0.0-0.5 to Grey-Red
                    const t = THREE.MathUtils.mapLinear(currentLife, 0.0, 0.5, 0.0, 1.0);
                    const greyVal = 0.1;
                    colors[i3] = greyVal + t * (1.0 - greyVal);
                    colors[i3+1] = greyVal + t * (0.0 - greyVal); // Red component goes to 0
                    colors[i3+2] = greyVal;
                }
            }
        }

        this.mesh.geometry.attributes.position.needsUpdate = true;
        this.mesh.geometry.attributes.life.needsUpdate = true;
        this.mesh.geometry.attributes.color.needsUpdate = true;
        this.mesh.geometry.attributes.size.needsUpdate = true;
    }
}