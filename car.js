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
        this.createMesh();
        
        // Grapple Line
        const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        const lineMat = new THREE.LineBasicMaterial({ color: 0x00ffff, linewidth: 2 });
        this.grappleLine = new THREE.Line(lineGeo, lineMat);
        this.grappleLine.visible = false;
        this.scene.add(this.grappleLine);

        // Drift particles (Basic)
        this.smokeParticles = [];
    }

    createMesh() {
        const loader = new THREE.TextureLoader();
        const texture = loader.load('./car_topdown.png');
        
        const geo = new THREE.PlaneGeometry(3, 3);
        const mat = new THREE.MeshStandardMaterial({ 
            map: texture, 
            transparent: true,
            emissive: 0xffffff,
            emissiveIntensity: 0.2
        });
        
        const body = new THREE.Mesh(geo, mat);
        body.rotation.x = -Math.PI / 2;
        body.rotation.z = Math.PI; // Adjust texture orientation
        this.mesh.add(body);
        
        // Headlights
        const light = new THREE.SpotLight(0xffffff, 20, 60, 0.6, 0.5, 1);
        light.position.set(0, 1, 1);
        light.target.position.set(0, 0, 10);
        this.mesh.add(light);
        this.mesh.add(light.target);

        this.scene.add(this.mesh);
    }

    getCorners() {
        const w = 1.3; // Half width (slightly less than 1.5 to provide fair hitbox)
        const l = 1.3; // Half length
        
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(this.direction, up).normalize();
        
        const fwd = this.direction.clone().multiplyScalar(l);
        const rgt = right.multiplyScalar(w);
        
        return [
            this.position.clone().add(fwd).add(rgt),
            this.position.clone().add(fwd).sub(rgt),
            this.position.clone().sub(fwd).add(rgt),
            this.position.clone().sub(fwd).sub(rgt)
        ];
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