
import { Container, MeshPlane, Point, Graphics } from 'pixi.js';
import { Utils } from './Utils';

export class MeshAvatar extends Container {
    constructor(texture) {
        super();
        this.texture = texture;

        // Grid resolution for the plane. Higher = smoother but more expensive.
        // 20x20 gives us 400 vertices to manipulate.
        this.verticesX = 20;
        this.verticesY = 20;

        // Create the mesh
        this.mesh = new MeshPlane({
            texture: this.texture,
            verticesX: this.verticesX,
            verticesY: this.verticesY
        });
        this.addChild(this.mesh);

        // Debug graphics to show keypoints
        this.debug = new Graphics();
        this.addChild(this.debug);
        this.debug.visible = false;

        // Store original vertex positions (normalized UVs or local coords)
        // SimplePlane initializes vertices based on texture size.
        // We'll capture the initial state as our "Rest Pose".
        this.initialVertices = [];
        const buffer = this.mesh.geometry.getAttribute('aPosition').buffer;
        for (let i = 0; i < buffer.data.length; i++) {
            this.initialVertices.push(buffer.data[i]);
        }

        // Define Control Points (Bones) in Texture Coordinate Space (0-1)
        // These approximate the position of joints in the 'unicorn_tpose.png'
        // We assume the image is a standard T-Pose centered.
        this.restPoseIndices = {
            nose: { x: 0.4985, y: 0.2965 },
            left_eye: { x: 0.4610, y: 0.2811 },
            right_eye: { x: 0.5346, y: 0.2778 },

            left_shoulder: { x: 0.4152, y: 0.4073 },
            right_shoulder: { x: 0.5862, y: 0.4035 },

            left_elbow: { x: 0.3109, y: 0.4174 },
            right_elbow: { x: 0.6959, y: 0.4155 },

            left_wrist: { x: 0.1603, y: 0.4155 },
            right_wrist: { x: 0.8396, y: 0.4165 },

            left_hip: { x: 0.4254, y: 0.6199 },
            right_hip: { x: 0.5692, y: 0.6204 },

            left_knee: { x: 0.4390, y: 0.7624 },
            right_knee: { x: 0.5589, y: 0.7629 },

            left_ankle: { x: 0.4346, y: 0.9217 },
            right_ankle: { x: 0.5677, y: 0.9217 },
        };

        // Pre-calculate weights for each vertex
        this.vertexWeights = [];
        this.calculateWeights();
    }

    calculateWeights() {
        const width = this.texture.width;
        const height = this.texture.height;

        // For each vertex in the mesh
        for (let i = 0; i < this.initialVertices.length; i += 2) {
            const vx = this.initialVertices[i];
            const vy = this.initialVertices[i + 1];

            // Normalize vertex position to 0-1
            const nx = vx / width;
            const ny = vy / height;

            const weights = [];
            let totalWeight = 0;

            // Calculate distance to each control point
            for (const [name, pos] of Object.entries(this.restPoseIndices)) {
                const dx = nx - pos.x;
                const dy = ny - pos.y;
                const distSq = dx * dx + dy * dy;

                // Weight = 1 / distance^2 (smoother, infinite at 0)
                // Add small epsilon to avoid division by zero
                const w = 1 / (distSq + 0.00001);

                weights.push({ name, value: w });
                totalWeight += w;
            }

            // Normalize weights so they sum to 1
            const normalizedWeights = weights.map(w => ({
                name: w.name,
                value: w.value / totalWeight
            }));

            this.vertexWeights.push(normalizedWeights);
        }
    }

    update(pose) {
        if (!pose || !pose.keypoints) return;

        // Linear Blend Skinning (Absolute)
        // We move vertices directly to match the screen-space keypoints.
        // RestPose (Texture Space) -> LivePose (Screen Space)

        const kp = {};
        pose.keypoints.forEach(k => kp[k.name] = k);
        this.lastPose = pose;

        // Calculate Scale Factor (Vertical) to scale Z-offset for perspective?
        // For 2D, we just use X/Y. 
        // We assume the Container is at (0,0) and Scale (1,1).
        this.position.set(0, 0);
        this.scale.set(1, 1);

        // Calculate Absolute Deltas for each Control Point
        const deltas = {};

        // We need a fallback for missing points.
        // Strategy: Use the "Parent" delta, or "Root" delta.
        // Simple fallback: Average of all found deltas (Global Shift).
        let globalDeltaX = 0;
        let globalDeltaY = 0;
        let foundCount = 0;

        for (const [name, restPos] of Object.entries(this.restPoseIndices)) {
            const livePart = kp[name];
            const restPixelX = restPos.x * this.texture.width;
            const restPixelY = restPos.y * this.texture.height;

            if (livePart && livePart.score > 0.3) {
                // Delta = Where to go - Where I started
                const dx = livePart.x - restPixelX;
                const dy = livePart.y - restPixelY;
                deltas[name] = { x: dx, y: dy };

                globalDeltaX += dx;
                globalDeltaY += dy;
                foundCount++;
            }
        }

        // Fallback for missing bones
        const fallbackDelta = foundCount > 0
            ? { x: globalDeltaX / foundCount, y: globalDeltaY / foundCount }
            : { x: 0, y: 0 };

        // Apply Deformations
        const buffer = this.mesh.geometry.getAttribute('aPosition').buffer;

        for (let i = 0; i < this.vertexWeights.length; i++) {
            const vertexIndex = i * 2;
            const originalX = this.initialVertices[vertexIndex];
            const originalY = this.initialVertices[vertexIndex + 1];

            let dx = 0;
            let dy = 0;

            const weights = this.vertexWeights[i];
            for (const w of weights) {
                const delta = deltas[w.name] || fallbackDelta; // Use specific or average
                dx += delta.x * w.value;
                dy += delta.y * w.value;
            }

            buffer.data[vertexIndex] = originalX + dx;
            buffer.data[vertexIndex + 1] = originalY + dy;
        }

        buffer.update();
    }

    getCollisionZones() {
        if (!this.lastPose || !this.lastPose.keypoints) return [];

        const zones = [];
        const kp = {};
        this.lastPose.keypoints.forEach(k => kp[k.name] = k);

        // Horn (Approximate above nose)
        if (kp.nose && kp.left_eye && kp.right_eye) {
            // Un-rotated offset? Or just use nose position which is robust
            zones.push({ x: kp.nose.x, y: kp.nose.y - 50, radius: 40 });
        }

        // Hands
        ['left_wrist', 'right_wrist'].forEach(name => {
            if (kp[name] && kp[name].score > 0.3) {
                zones.push({ x: kp[name].x, y: kp[name].y, radius: 35 });
            }
        });

        // Feet?
        ['left_ankle', 'right_ankle'].forEach(name => {
            if (kp[name] && kp[name].score > 0.3) {
                zones.push({ x: kp[name].x, y: kp[name].y, radius: 35 });
            }
        });

        return zones;
    }
}
