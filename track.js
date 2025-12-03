import * as THREE from 'three';
import { isPointOnOBB } from './utils.js';

export class TrackManager {
    constructor(scene) {
        this.scene = scene;
        this.segments = [];
        this.posts = [];
        this.width = 12; 

        // Texture Loading
        const loader = new THREE.TextureLoader();
        this.roadTexture = loader.load('./asphalt_tile.png');
        this.roadTexture.wrapS = THREE.RepeatWrapping;
        this.roadTexture.wrapT = THREE.RepeatWrapping;
        this.roadTexture.repeat.set(1, 4);

        this.roadMat = new THREE.MeshStandardMaterial({ 
            map: this.roadTexture,
            roughness: 0.2,
            metalness: 0.5,
            color: 0x888888
        });

        const postTexture = loader.load('./post_texture.png');
        this.postGeo = new THREE.CylinderGeometry(0.8, 0.8, 6, 16);
        this.postMat = new THREE.MeshStandardMaterial({ 
            map: postTexture,
            color: 0xffffff, 
            emissive: 0xff4400,
            emissiveIntensity: 1.5,
            metalness: 0.8,
            roughness: 0.2
        });

        // Initial generation state
        this.currentPos = new THREE.Vector3(0, 0, 0);
        this.currentDir = new THREE.Vector3(0, 0, 1); // Moving +Z
        this.segmentLength = 50;

        // Build initial straight
        this.addSegment('straight', 80);
        this.generateNextSegment();
        this.generateNextSegment();
        this.generateNextSegment();
    }

    addSegment(type, length = 50, turnDir = 1, angle = Math.PI / 2) {
        const seg = {
            type: type,
            start: this.currentPos.clone(),
            dir: this.currentDir.clone(),
            length: length,
            width: this.width,
            mesh: null,
            angle: 0 // Rotation of the mesh
        };

        // Visuals
        const geo = new THREE.PlaneGeometry(this.width, length);
        const mesh = new THREE.Mesh(geo, this.roadMat);
        mesh.rotation.x = -Math.PI / 2;

        // Position center of segment
        const centerOffset = this.currentDir.clone().multiplyScalar(length / 2);
        mesh.position.copy(this.currentPos).add(centerOffset);

        // Rotate mesh to align with direction
        // Default plane looks at +Z. Calculate angle from (0,0,1)
        const baseAngle = Math.atan2(this.currentDir.x, this.currentDir.z);
        mesh.rotation.z = -baseAngle; // Counter-rotate z because plane is x-rotated
        seg.angle = -baseAngle;

        this.scene.add(mesh);
        seg.mesh = mesh;
        this.segments.push(seg);

        // Update head
        this.currentPos.add(this.currentDir.clone().multiplyScalar(length));

        // If it's a turn, we need a post and to rotate direction for NEXT segment
        if (type === 'turn') {
            // Create a corner patch to fill the gap
            const cornerGeo = new THREE.PlaneGeometry(this.width, this.width);
            const cornerMesh = new THREE.Mesh(cornerGeo, this.roadMat);
            cornerMesh.rotation.x = -Math.PI / 2;
            cornerMesh.position.copy(this.currentPos);
            cornerMesh.position.y = 0.05; // Slightly raised to prevent z-fighting
            this.scene.add(cornerMesh);

            this.segments.push({
                type: 'corner',
                mesh: cornerMesh,
                start: this.currentPos.clone(),
                dir: this.currentDir.clone(),
                length: this.width,
                width: this.width,
                angle: seg.angle // Match alignment of incoming road
            });

            // Place post on the "inside" of the turn
            // Perpendicular vector
            const perp = new THREE.Vector3(-this.currentDir.z, 0, this.currentDir.x); // Right vector

            // If turnDir is 1 (Left), post is on Left (-perp). 
            // If turnDir is -1 (Right), post is on Right (+perp).
            // NOTE: Coordinates in 3D: +X is Right. +Z is Down.

            // Let's standardize: turnDir 1 = Turn Left (New dir is -X). Post is at (Corner - Radius).
            // Actually, simplified: Post is at the CORNER of the L shape.

            const postPos = this.currentPos.clone();
            // Offset post slightly so it's on the corner, not center of road end
            // Fix: Invert turnDir effect on offset to place post on the INSIDE of the turn
            // If turnDir=1 (Right Turn geometry), we want post on Right (Inside).
            // perp is Left vector. So we want -perp.
            const turnOffset = perp.clone().multiplyScalar(-turnDir * (this.width / 2 + 2)); 
            postPos.add(turnOffset);

            const post = new THREE.Mesh(this.postGeo, this.postMat);
            post.position.copy(postPos);
            post.position.y = 2;
            this.scene.add(post);

            this.posts.push({
                mesh: post,
                position: postPos,
                active: true
            });

            // Rotate direction for next segment
            const rotationAxis = new THREE.Vector3(0, 1, 0);
            // turnDir: 1 = Left, -1 = Right.
            // Angle: PI/2 for 90, PI for 180.
            this.currentDir.applyAxisAngle(rotationAxis, turnDir * angle); 
        }
    }

    generateNextSegment() {
        // Simple procedural logic
        const rand = Math.random();

        // 50% straight, 25% left, 25% right
        // Occasionally 180 turn

        if (rand < 0.4) {
             this.addSegment('straight', 60 + Math.random() * 40);
        } else {
            const turnDir = Math.random() > 0.5 ? 1 : -1; // 1 = Left, -1 = Right
            const isUturn = Math.random() > 0.8; // 20% chance of U-turn
            const angle = isUturn ? Math.PI : Math.PI / 2;

            // Add a short buffer before turn
            // this.addSegment('straight', 20);

            // The logic here is tricky. A "turn" in this logic is actually a junction point.
            // The segment added is the road LEADING to the turn.
            // Then we rotate.
            this.addSegment('turn', 30, turnDir, angle);
        }
    }

    isOnTrack(position) {
        // Check against all active segments
        // Optimization: Only check last 5 segments
        const checkCount = Math.min(this.segments.length, 6);
        const startIndex = this.segments.length - checkCount;

        for (let i = startIndex; i < this.segments.length; i++) {
            const seg = this.segments[i];
            if (isPointOnOBB(position, seg.mesh.position, seg.width, seg.length, seg.angle)) {
                return true;
            }
        }

        // If we are mid-grapple, we might be temporarily off "road" mesh but swinging through air.
        // We handle this by being lenient near posts in Game logic or making corners filled.
        // For arcade style, let's add invisible collision spheres at corners (posts).
        for(let p of this.posts) {
            // Being near a post is safe
            if (position.distanceTo(p.position) < this.width * 1.5) return true;
        }

        return false;
    }

    getNearestPost(position) {
        let nearest = null;
        let minDist = Infinity;

        // Optimization: Only check recent posts
        const checkCount = Math.min(this.posts.length, 4);
        const startIndex = this.posts.length - checkCount;

        for (let i = startIndex; i < this.posts.length; i++) {
            const post = this.posts[i];
            const dist = position.distanceTo(post.position);
            if (dist < minDist) {
                minDist = dist;
                nearest = post;
            }
        }
        return { post: nearest, distance: minDist };
    }
}