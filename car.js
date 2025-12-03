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
        
        // Grapple State
        this.grappleState = 'IDLE'; // IDLE, FIRING, LATCHED, RETRACTING
        this.grappleTarget = null;
        this.grappleHookPos = new THREE.Vector3();

        // Visuals
        this.createMesh();
        this.createHookVisuals();
        
        // Drift particles (Basic)
        this.smokeParticles = [];
    }

    get isGrappling() {
        // For game.js logic (sound triggers etc)
        return this.grappleState === 'FIRING' || this.grappleState === 'LATCHED';
    }

    createHookVisuals() {
        // Hook Mesh Group
        this.hookGroup = new THREE.Group();
        const metalMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.8, roughness: 0.2 });

        // Shaft
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8), metalMat);
        shaft.rotation.x = Math.PI / 2;
        this.hookGroup.add(shaft);

        // Claws
        for(let i=0; i<3; i++) {
            const claw = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 8), metalMat);
            const angle = (i / 3) * Math.PI * 2;
            claw.position.set(Math.cos(angle) * 0.2, Math.sin(angle) * 0.2, 0.3);
            claw.lookAt(0,0,5); 
            claw.rotation.x -= 0.5; // Hook inward
            this.hookGroup.add(claw);
        }
        
        this.scene.add(this.hookGroup);
        this.hookGroup.visible = false;

        // Rope - Brown
        const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        const lineMat = new THREE.LineBasicMaterial({ color: 0x8B4513, linewidth: 3 });
        this.grappleLine = new THREE.Line(lineGeo, lineMat);
        this.grappleLine.visible = false;
        this.scene.add(this.grappleLine);

        // Wrapping Effect Mesh (Torus on post)
        const wrapGeo = new THREE.TorusGeometry(0.85, 0.15, 8, 16);
        const wrapMat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
        this.wrapMesh = new THREE.Mesh(wrapGeo, wrapMat);
        this.wrapMesh.rotation.x = Math.PI / 2;
        this.wrapMesh.visible = false;
        this.scene.add(this.wrapMesh);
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

    update(dt, input, trackManager) {
        // 1. Input / State Handling
        const grappleInfo = trackManager.getNearestPost(this.position);
        const canGrapple = grappleInfo.post && grappleInfo.distance < 35; // Increased range for feel

        if (input.mouseDown) {
            if (this.grappleState === 'IDLE' && canGrapple) {
                // START FIRING
                this.grappleState = 'FIRING';
                this.grappleTarget = grappleInfo.post;
                this.grappleHookPos.copy(this.position); // Start at car
                this.hookGroup.visible = true;
                this.grappleLine.visible = true;
            }
        } else {
            // RELEASE
            if (this.grappleState === 'LATCHED' || this.grappleState === 'FIRING') {
                this.grappleState = 'RETRACTING';
                this.autoStraighten();
                this.wrapMesh.visible = false; // Stop wrapping effect
            }
        }

        // 2. Physics & Animation Logic based on State
        const hookSpeed = 200; // Fast projectile

        if (this.grappleState === 'FIRING') {
            // Linear Move (Car)
            this.moveLinear(dt);

            // Animate Hook
            const target = this.grappleTarget.position.clone();
            target.y = 2; // Hit center of post
            const toTarget = new THREE.Vector3().subVectors(target, this.grappleHookPos);
            const dist = toTarget.length();

            if (dist < hookSpeed * dt) {
                // HIT
                this.grappleHookPos.copy(target);
                this.grappleState = 'LATCHED';
                
                // Trigger wrap effect
                this.wrapMesh.visible = true;
                this.wrapMesh.position.copy(target);
                this.wrapMesh.scale.set(0.1, 0.1, 0.1);
            } else {
                toTarget.normalize().multiplyScalar(hookSpeed * dt);
                this.grappleHookPos.add(toTarget);
            }
            // Hook faces target
            this.hookGroup.lookAt(target);

        } else if (this.grappleState === 'LATCHED') {
            // Circular Move (Car)
            this.moveCircular(dt, this.grappleTarget);
            
            // Lock Hook Position
            this.grappleHookPos.copy(this.grappleTarget.position);
            this.grappleHookPos.y = 2;
            
            // Animate Wrap (Spin and scale up)
            this.wrapMesh.rotateZ(dt * 15);
            this.wrapMesh.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 10);

            // Hook faces car to show tension
            this.hookGroup.lookAt(this.position);

        } else if (this.grappleState === 'RETRACTING') {
            // Linear Move (Car)
            this.moveLinear(dt);

            // Animate Hook returning
            const target = this.position.clone();
            target.y = 1;
            const toTarget = new THREE.Vector3().subVectors(target, this.grappleHookPos);
            const dist = toTarget.length();

            if (dist < hookSpeed * dt * 2) {
                // Returned
                this.grappleState = 'IDLE';
                this.hookGroup.visible = false;
                this.grappleLine.visible = false;
            } else {
                toTarget.normalize().multiplyScalar(hookSpeed * dt * 2);
                this.grappleHookPos.add(toTarget);
            }
            // Hook faces car
            this.hookGroup.lookAt(this.position);

        } else {
            // IDLE
            this.moveLinear(dt);
        }

        // 3. Update Visuals Common
        if (this.grappleState !== 'IDLE') {
            this.hookGroup.position.copy(this.grappleHookPos);
            
            // Update Line Geometry
            const pos = this.grappleLine.geometry.attributes.position.array;
            pos[0] = this.position.x; pos[1] = this.position.y; pos[2] = this.position.z;
            pos[3] = this.grappleHookPos.x; pos[4] = this.grappleHookPos.y; pos[5] = this.grappleHookPos.z;
            this.grappleLine.geometry.attributes.position.needsUpdate = true;
        }

        // Apply Position to Mesh
        this.mesh.position.copy(this.position);
        
        // Rotate Mesh to face direction
        const angle = Math.atan2(this.direction.x, this.direction.z);
        this.mesh.rotation.y = angle;
    }

    moveLinear(dt) {
        // Normalize speed back to base
        this.speed = THREE.MathUtils.lerp(this.speed, 35, dt * 2);

        const moveStep = this.direction.clone().multiplyScalar(this.speed * dt);
        this.position.add(moveStep);
    }

    moveCircular(dt, post) {
        const postPos = post.position;
        const radiusVector = new THREE.Vector3().subVectors(this.position, postPos);
        const radius = radiusVector.length();
        
        // Tangent & Chirality
        let tangent = new THREE.Vector3().crossVectors(radiusVector, new THREE.Vector3(0, 1, 0)).normalize();
        if (tangent.dot(this.direction) < 0) {
            tangent.negate();
        }

        // Circular Motion Logic
        const arcLength = this.speed * dt;
        const angleChange = arcLength / radius;
        
        // Determine rotation direction
        const toPost = new THREE.Vector3().subVectors(postPos, this.position);
        const crossY = new THREE.Vector3().crossVectors(this.direction, toPost).y;
        const rotDir = crossY > 0 ? -1 : 1; 

        // Apply rotation
        const pos2D = new THREE.Vector2(this.position.x - postPos.x, this.position.z - postPos.z);
        pos2D.rotateAround(new THREE.Vector2(0,0), rotDir * angleChange);
        
        this.position.x = postPos.x + pos2D.x;
        this.position.z = postPos.z + pos2D.y;

        // Update direction
        this.direction.copy(tangent).normalize();
        
        // Speed Boost
        this.speed = Math.min(this.speed + 10 * dt, 50);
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