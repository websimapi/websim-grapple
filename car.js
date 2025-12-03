import * as THREE from 'three';

export class Car {
    constructor(scene) {
        this.scene = scene;
        this.mesh = new THREE.Group();
        
        // Physics state
        this.position = new THREE.Vector3(0, 1, 0);
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.speed = 30; // constant linear speed
        this.direction = new THREE.Vector3(0, 0, 1); // Facing Z
        this.isGrappling = false;
        this.grappleTarget = null;
        
        // Visuals
        this.createDetailedMesh();
        
        // Grapple Line
        const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        const lineMat = new THREE.LineBasicMaterial({ color: 0x00ffff, linewidth: 2 });
        this.grappleLine = new THREE.Line(lineGeo, lineMat);
        this.grappleLine.visible = false;
        this.scene.add(this.grappleLine);

        // Drift particles (Basic)
        this.smokeParticles = [];
    }

    createDetailedMesh() {
        // Car Dimensions
        const width = 1.8;
        const length = 4.2;
        const height = 0.8;

        // Materials
        const bodyMat = new THREE.MeshStandardMaterial({ 
            color: 0x111111, 
            metalness: 0.9, 
            roughness: 0.2,
        });
        
        const cabinMat = new THREE.MeshPhysicalMaterial({ 
            color: 0x000000,
            metalness: 1.0,
            roughness: 0.0,
            transmission: 0.2, // Looks like dark glass
            reflectivity: 1.0
        });

        const neonCyan = new THREE.MeshBasicMaterial({ color: 0x00ffff });
        const neonMagenta = new THREE.MeshBasicMaterial({ color: 0xff00ff });
        const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        const headLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

        // 1. Main Chassis
        const chassisGeo = new THREE.BoxGeometry(width, height, length);
        const chassis = new THREE.Mesh(chassisGeo, bodyMat);
        chassis.position.y = height / 2 + 0.3; // Lift off ground
        chassis.castShadow = true;
        this.mesh.add(chassis);

        // 2. Cabin / Cockpit
        const cabinGeo = new THREE.BoxGeometry(width * 0.7, height * 0.6, length * 0.4);
        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.set(0, height + 0.3 + (height * 0.3), -0.2);
        this.mesh.add(cabin);

        // 3. Side Pontoons / Fenders (Wider lower body)
        const fenderGeo = new THREE.BoxGeometry(width + 0.4, height * 0.6, length);
        const fender = new THREE.Mesh(fenderGeo, bodyMat);
        fender.position.set(0, 0.5, 0);
        this.mesh.add(fender);

        // 4. Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.4, 16);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughnes: 0.8 });
        
        const wheelPositions = [
            [-0.9, 0.4, 1.2], // FL
            [0.9, 0.4, 1.2],  // FR
            [-0.9, 0.4, -1.2], // RL
            [0.9, 0.4, -1.2]   // RR
        ];

        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(...pos);
            this.mesh.add(wheel);
        });

        // 5. Neon Strips
        const stripGeo = new THREE.BoxGeometry(0.1, 0.1, length * 0.9);
        
        const leftStrip = new THREE.Mesh(stripGeo, neonCyan);
        leftStrip.position.set(-width/2 - 0.2, 0.8, 0);
        this.mesh.add(leftStrip);

        const rightStrip = new THREE.Mesh(stripGeo, neonMagenta);
        rightStrip.position.set(width/2 + 0.2, 0.8, 0);
        this.mesh.add(rightStrip);

        // 6. Lights
        const headLightGeo = new THREE.BoxGeometry(0.4, 0.2, 0.1);
        const hlLeft = new THREE.Mesh(headLightGeo, headLightMat);
        hlLeft.position.set(-0.5, 0.7, length/2);
        this.mesh.add(hlLeft);

        const hlRight = new THREE.Mesh(headLightGeo, headLightMat);
        hlRight.position.set(0.5, 0.7, length/2);
        this.mesh.add(hlRight);

        const tailLightGeo = new THREE.BoxGeometry(0.3, 0.2, 0.1);
        const tlLeft = new THREE.Mesh(tailLightGeo, tailLightMat);
        tlLeft.position.set(-0.6, 0.8, -length/2);
        this.mesh.add(tlLeft);

        const tlRight = new THREE.Mesh(tailLightGeo, tailLightMat);
        tlRight.position.set(0.6, 0.8, -length/2);
        this.mesh.add(tlRight);

        // Spoiler
        const spoilerGeo = new THREE.BoxGeometry(width + 0.4, 0.1, 0.8);
        const spoiler = new THREE.Mesh(spoilerGeo, bodyMat);
        spoiler.position.set(0, 1.2, -length/2 + 0.2);
        this.mesh.add(spoiler);

        const spoilerPostGeo = new THREE.BoxGeometry(0.1, 0.4, 0.4);
        const spLeft = new THREE.Mesh(spoilerPostGeo, bodyMat);
        spLeft.position.set(-0.6, 1.0, -length/2 + 0.4);
        this.mesh.add(spLeft);
        
        const spRight = new THREE.Mesh(spoilerPostGeo, bodyMat);
        spRight.position.set(0.6, 1.0, -length/2 + 0.4);
        this.mesh.add(spRight);


        // Real Lights
        const light = new THREE.SpotLight(0xffffff, 20, 80, 0.6, 0.5, 1);
        light.position.set(0, 2, 0);
        light.target.position.set(0, 0, 15);
        this.mesh.add(light);
        this.mesh.add(light.target);

        // Engine Glow
        const engineLight = new THREE.PointLight(0x00ffff, 2, 5);
        engineLight.position.set(0, 0.5, -1.5);
        this.mesh.add(engineLight);

        this.scene.add(this.mesh);
    }

    createMesh() {
        // Deprecated simple mesh
    }

    update(dt, input, trackManager) {
        // Capture previous state to detect release
        const wasGrappling = this.isGrappling;

        // 1. Input / State Handling
        const grappleInfo = trackManager.getNearestPost(this.position);
        const canGrapple = grappleInfo.post && grappleInfo.distance < 25; // Range

        if (input.mouseDown && canGrapple) {
            if (!this.isGrappling) {
                // Start Grapple
                this.isGrappling = true;
                this.grappleTarget = grappleInfo.post;
                // Play sound trigger here if possible
            }
        } else {
            this.isGrappling = false;
            this.grappleTarget = null;
        }

        // Auto-straighten logic on release
        if (wasGrappling && !this.isGrappling) {
            this.autoStraighten();
        }

        // 2. Physics Movement
        if (this.isGrappling && this.grappleTarget) {
            // Circular Motion Logic
            const postPos = this.grappleTarget.position;
            const radiusVector = new THREE.Vector3().subVectors(this.position, postPos);
            const radius = radiusVector.length();
            
            // Calculate tangent direction (Perpendicular to radius)
            // Determine chirality (clockwise vs counter-clockwise)
            // Cross product of Radius and Up(0,1,0) gives tangent
            let tangent = new THREE.Vector3().crossVectors(radiusVector, new THREE.Vector3(0, 1, 0)).normalize();
            
            // Check if tangent aligns with current velocity, if not, flip it
            if (tangent.dot(this.direction) < 0) {
                tangent.negate();
            }

            // Move along tangent
            // Angular velocity w = v / r
            // Arc length = v * dt
            // Angle change = Arc / r
            const arcLength = this.speed * dt;
            const angleChange = arcLength / radius;
            
            // Rotate position around post
            // Cross product determines axis of rotation? No, just rotate around Y at Pivot
            // Determine direction of rotation based on which side of velocity the post is
            // Simple approach: Use rotateAround
            
            // Determine rotation direction (Left or Right relative to car)
            const toPost = new THREE.Vector3().subVectors(postPos, this.position);
            const crossY = new THREE.Vector3().crossVectors(this.direction, toPost).y;
            // Fix: Invert rotation direction logic. 
            // If crossY > 0 (Post is Left/Right?), we need specific rotation direction.
            // Validated: If Post is Right (Right Turn), crossY > 0. We need CW rotation (-1).
            const rotDir = crossY > 0 ? -1 : 1; 

            // Apply rotation to position
            const pos2D = new THREE.Vector2(this.position.x - postPos.x, this.position.z - postPos.z);
            pos2D.rotateAround(new THREE.Vector2(0,0), rotDir * angleChange);
            
            this.position.x = postPos.x + pos2D.x;
            this.position.z = postPos.z + pos2D.y;

            // Update direction to new tangent
            this.direction.copy(tangent).normalize();
            
            // Increase speed slightly during drift ("High Octane")
            this.speed = Math.min(this.speed + 10 * dt, 50);

            // Visuals
            this.grappleLine.visible = true;
            const positions = this.grappleLine.geometry.attributes.position.array;
            positions[0] = this.position.x;
            positions[1] = this.position.y;
            positions[2] = this.position.z;
            positions[3] = postPos.x;
            positions[4] = postPos.y;
            positions[5] = postPos.z;
            this.grappleLine.geometry.attributes.position.needsUpdate = true;

        } else {
            // Linear Motion
            this.grappleLine.visible = false;
            
            // Normalize speed back to base
            this.speed = THREE.MathUtils.lerp(this.speed, 35, dt * 2);

            const moveStep = this.direction.clone().multiplyScalar(this.speed * dt);
            this.position.add(moveStep);
        }

        // Apply Position
        this.mesh.position.copy(this.position);
        
        // Rotate Mesh to face direction
        // atan2(x, z) gives rotation around Y
        const angle = Math.atan2(this.direction.x, this.direction.z);
        this.mesh.rotation.y = angle;
    }

    autoStraighten() {
        const cardinals = [
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(0, 0, -1),
            new THREE.Vector3(1, 0, 0),
            new THREE.Vector3(-1, 0, 0)
        ];

        let maxDot = -Infinity;
        let bestDir = null;

        for (const dir of cardinals) {
            const dot = this.direction.dot(dir);
            if (dot > maxDot) {
                maxDot = dot;
                bestDir = dir;
            }
        }

        // If reasonably aligned (within ~25 degrees, dot > 0.9), snap to cardinal direction
        if (maxDot > 0.9 && bestDir) {
            this.direction.copy(bestDir);
        }
    }
}